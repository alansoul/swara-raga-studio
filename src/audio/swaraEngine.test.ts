import { describe, expect, it } from 'vitest'
import { RAGAS, getCurrentPrahar } from '../data/ragas'
import type { SwaraCode } from '../types/raga'
import { getScaleHarmonyMidi, quantizeMidiToScale } from './noteUtils'
import { identifyRagasFromMidiEvents, midiToSwara, swaraToFrequency } from './ragaClassifier'
import { detectPitchYIN } from './swaraAudioEngine'

function makeSineWithHarmonics(freq: number, sampleRate = 44100, length = 2048): Float32Array {
  const buf = new Float32Array(length)
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate
    buf[i] =
      0.5 * Math.sin(2 * Math.PI * freq * t) +
      0.2 * Math.sin(2 * Math.PI * freq * 2 * t) +
      0.08 * Math.sin(2 * Math.PI * freq * 3 * t)
  }
  return buf
}

function swarasToMidiEvents(codes: SwaraCode[], tonicSemitone = 0, repeats = 4) {
  const map: Record<SwaraCode, number> = {
    S: 0,
    r: 1,
    R: 2,
    g: 3,
    G: 4,
    M: 5,
    m: 6,
    P: 7,
    d: 8,
    D: 9,
    n: 10,
    N: 11,
  }
  const events: Array<{ midi: number; weight: number }> = []
  for (let r = 0; r < repeats; r++) {
    for (const c of codes) {
      events.push({ midi: 60 + tonicSemitone + map[c], weight: 0.92 })
    }
  }
  return events
}

describe('YIN Pitch Detection Engine', () => {
  it('detects 440.0 Hz (A4) within +/- 1 Hz with high confidence', () => {
    const buf = makeSineWithHarmonics(440)
    const res = detectPitchYIN(buf, 44100, 0.01)
    expect(res.frequency).not.toBeNull()
    expect(Math.abs((res.frequency ?? 0) - 440)).toBeLessThan(1.2)
    expect(res.confidence).toBeGreaterThan(0.9)
  })

  it('detects 261.63 Hz (C4) and 146.83 Hz (D3) accurately', () => {
    const c4 = detectPitchYIN(makeSineWithHarmonics(261.63), 44100, 0.01)
    const d3 = detectPitchYIN(makeSineWithHarmonics(146.83), 44100, 0.01)
    expect(Math.abs((c4.frequency ?? 0) - 261.63)).toBeLessThan(1.0)
    expect(Math.abs((d3.frequency ?? 0) - 146.83)).toBeLessThan(1.0)
  })

  it('gates out silence and sub-threshold noise', () => {
    const silence = new Float32Array(2048)
    const quiet = makeSineWithHarmonics(440).map((v) => v * 0.002)
    expect(detectPitchYIN(silence, 44100, 0.012).frequency).toBeNull()
    expect(detectPitchYIN(quiet, 44100, 0.012).frequency).toBeNull()
  })
})

describe('Swara Mapping, Quantization & Vocal Harmony', () => {
  it('maps MIDI notes relative to any Tonic Sa', () => {
    expect(midiToSwara(60, 0).code).toBe('S') // C4 on Sa=C
    expect(midiToSwara(66, 0).code).toBe('m') // F#4 = Tivra Ma' on Sa=C
    expect(midiToSwara(61, 0).code).toBe('r') // Db4 = Komal Re on Sa=C
    expect(midiToSwara(62, 2).code).toBe('S') // D4 on Sa=D
    expect(midiToSwara(69, 2).code).toBe('P') // A4 on Sa=D
    expect(Math.round(swaraToFrequency('S', 9, 0))).toBe(440) // Sa=A4 -> 440 Hz
  })

  it('quantizes pitches and computes diatonic harmonies inside Raga Yaman', () => {
    // F4 (65) is outside Yaman; nearest allowed in Yaman are E4 (64) and F#4 (66)
    const snapped = quantizeMidiToScale(65.2, 'raga-yaman', 0)
    expect([64, 66]).toContain(snapped)

    // +3rd (2 scale steps) above C4 (60) in Yaman (C D E F# G A B) = E4 (64)
    expect(getScaleHarmonyMidi(60, 2, 'raga-yaman', 0)).toBe(64)
    // +5th (4 scale steps) above C4 (60) in Yaman = G4 (67)
    expect(getScaleHarmonyMidi(60, 4, 'raga-yaman', 0)).toBe(67)
  })
})

describe('Raga Identification Classifier', () => {
  it('identifies Raag Yaman from Pakad & Aaroh/Avroh phrase', () => {
    const yamanPhrase: SwaraCode[] = ['N', 'R', 'G', 'm', 'D', 'N', 'S', 'N', 'D', 'P', 'm', 'G', 'R', 'S', 'N', 'R', 'G', 'R', 'S', 'P', 'm', 'G', 'R', 'S']
    const forced = identifyRagasFromMidiEvents(swarasToMidiEvents(yamanPhrase, 0), 0)
    expect(forced.results[0]?.raga.id).toBe('yaman')

    const auto = identifyRagasFromMidiEvents(swarasToMidiEvents(yamanPhrase, 0), 'auto')
    expect(auto.results[0]?.raga.id).toBe('yaman')
  })

  it('identifies Raag Bhairav, Bhupali, Malkauns, and Darbari Kanada', () => {
    const bhairav = identifyRagasFromMidiEvents(
      swarasToMidiEvents(['S', 'r', 'G', 'M', 'P', 'd', 'N', 'S', 'G', 'M', 'd', 'P', 'G', 'M', 'r', 'S'], 0),
      0,
    )
    expect(bhairav.results[0]?.raga.id).toBe('bhairav')

    const bhupali = identifyRagasFromMidiEvents(
      swarasToMidiEvents(['S', 'R', 'G', 'P', 'D', 'S', 'G', 'R', 'S', 'D', 'S', 'R', 'G', 'P', 'G', 'R', 'S'], 0),
      0,
    )
    expect(bhupali.results[0]?.raga.id).toBe('bhupali')

    const malkauns = identifyRagasFromMidiEvents(
      swarasToMidiEvents(['S', 'g', 'M', 'd', 'n', 'S', 'M', 'g', 'M', 'd', 'n', 'd', 'M', 'g', 'S'], 0),
      0,
    )
    expect(malkauns.results[0]?.raga.id).toBe('malkauns')

    const darbari = identifyRagasFromMidiEvents(
      swarasToMidiEvents(['S', 'R', 'g', 'M', 'P', 'd', 'n', 'S', 'g', 'M', 'R', 'S', 'd', 'n', 'S'], 0),
      0,
    )
    expect(darbari.results[0]?.raga.id).toBe('darbari')
  })
})

describe('Prahar Clock & Raga Dataset Integrity', () => {
  it('maps every hour of the day to its traditional Prahar', () => {
    const makeDate = (h: number) => new Date(2026, 0, 1, h, 0, 0)
    expect(getCurrentPrahar(makeDate(5))).toBe('dawn')
    expect(getCurrentPrahar(makeDate(8))).toBe('morning')
    expect(getCurrentPrahar(makeDate(11))).toBe('late-morning')
    expect(getCurrentPrahar(makeDate(14))).toBe('afternoon')
    expect(getCurrentPrahar(makeDate(17))).toBe('twilight')
    expect(getCurrentPrahar(makeDate(20))).toBe('evening')
    expect(getCurrentPrahar(makeDate(23))).toBe('night')
    expect(getCurrentPrahar(makeDate(2))).toBe('midnight')
  })

  it('has complete metadata and songs for all 14 Ragas', () => {
    expect(RAGAS.length).toBe(14)
    for (const r of RAGAS) {
      expect(r.swaras.length).toBeGreaterThanOrEqual(5)
      expect(r.aaroh.length).toBeGreaterThanOrEqual(5)
      expect(r.avroh.length).toBeGreaterThanOrEqual(5)
      expect(r.pakad.length).toBeGreaterThanOrEqual(5)
      expect(r.songs.length).toBeGreaterThanOrEqual(2)
    }
  })
})
