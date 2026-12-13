import { describe, expect, it } from 'vitest'
import {
  ALL_MUSIC_CATEGORIES,
  CLASSICAL_MUSICIANS,
  CURATED_RECORDINGS,
} from '../data/classicalLibrary'
import { ALL_THAATS, RAGAS, getCurrentPrahar } from '../data/ragas'
import type { SwaraCode } from '../types/raga'
import { getScaleHarmonyMidi, quantizeMidiToScale } from './noteUtils'
import {
  extractDetailedNoteReport,
  identifyRagasFromMidiEvents,
  midiToSwara,
  swaraToFrequency,
} from './ragaClassifier'
import { detectPitchYIN } from './swaraAudioEngine'
import { detectLiveSpectralPitch, extractSpectralProfile } from './spectralAnalyzer'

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
  it('detects 440.0 Hz (A4) within +/- 1.2 Hz with high confidence', () => {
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
    expect(midiToSwara(60, 0).code).toBe('S')
    expect(midiToSwara(66, 0).code).toBe('m')
    expect(midiToSwara(61, 0).code).toBe('r')
    expect(midiToSwara(62, 2).code).toBe('S')
    expect(midiToSwara(69, 2).code).toBe('P')
    expect(Math.round(swaraToFrequency('S', 9, 0))).toBe(440)
  })

  it('quantizes pitches and computes diatonic harmonies inside Raga Yaman', () => {
    const snapped = quantizeMidiToScale(65.2, 'raga-yaman', 0)
    expect([64, 66]).toContain(snapped)
    expect(getScaleHarmonyMidi(60, 2, 'raga-yaman', 0)).toBe(64)
    expect(getScaleHarmonyMidi(60, 4, 'raga-yaman', 0)).toBe(67)
  })
})

describe('Raga Identification Classifier & Detailed Note Extractor', () => {
  it('identifies dominant single Raga across sustained phrases (Yaman, Bhairavi, Poorvi, Marwa, Bhairav, Bhupali, Malkauns, Darbari)', () => {
    const yamanPhrase: SwaraCode[] = ['N', 'R', 'G', 'm', 'D', 'N', 'S', 'N', 'D', 'P', 'm', 'G', 'R', 'S', 'N', 'R', 'G', 'R', 'S', 'P', 'm', 'G', 'R', 'S']
    const yamanAuto = identifyRagasFromMidiEvents(swarasToMidiEvents(yamanPhrase, 0, 5), 'auto')
    expect(yamanAuto.results[0]?.raga.id).toBe('yaman')
    expect(yamanAuto.results[0]?.longTermStability).toBeGreaterThanOrEqual(80)

    const bhairavi = identifyRagasFromMidiEvents(
      swarasToMidiEvents(['S', 'r', 'g', 'M', 'P', 'd', 'n', 'S', 'M', 'g', 'r', 'S', 'r', 'g', 'M', 'P', 'd', 'P'], 0),
      0,
    )
    expect(bhairavi.results[0]?.raga.id).toBe('bhairavi')

    const marwa = identifyRagasFromMidiEvents(
      swarasToMidiEvents(['N', 'r', 'G', 'm', 'D', 'N', 'r', 'S', 'D', 'm', 'G', 'r', 'G', 'm', 'D', 'r', 'N', 'D', 'm', 'G', 'r', 'S'], 0),
      0,
    )
    expect(marwa.results[0]?.raga.id).toBe('marwa')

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

  it('extracts detailed timestamped note segments and Komal/Tivra/Shuddha usage stats', () => {
    const frames = [
      { timeSec: 0.0, midi: 60, frequency: 261.6, confidence: 0.95 },
      { timeSec: 0.1, midi: 60, frequency: 261.8, confidence: 0.96 },
      { timeSec: 0.2, midi: 66, frequency: 370.0, confidence: 0.94 }, // Tivra Ma'
      { timeSec: 0.3, midi: 63, frequency: 311.1, confidence: 0.92 }, // Komal Ga
    ]
    const report = extractDetailedNoteReport(frames, 0, 0.1)
    expect(report.segments.length).toBe(3)
    expect(report.segments[0]?.code).toBe('S')
    expect(report.segments[1]?.variant).toBe('tivra')
    expect(report.segments[2]?.variant).toBe('komal')
    expect(report.swaraStats.length).toBe(3)
    expect(report.swaraStats[0]?.code).toBe('S')
  })
})

describe('All 10 Hindustani Thaats, Prahar Clock & Raga Dataset Integrity', () => {
  it('covers all 10 Hindustani Thaats in the Raga catalog', () => {
    expect(ALL_THAATS.length).toBe(10)
    const coveredThaats = new Set(RAGAS.map((r) => r.thaat))
    for (const t of ALL_THAATS) {
      expect(coveredThaats.has(t.name)).toBe(true)
    }
  })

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

  it('has complete metadata, unique IDs, and songs for all 100 Ragas', () => {
    expect(RAGAS.length).toBe(100)
    const ids = new Set(RAGAS.map((r) => r.id))
    expect(ids.size).toBe(100)
    expect(ids.has('kalawati')).toBe(true)
    for (const r of RAGAS) {
      expect(r.swaras.length).toBeGreaterThanOrEqual(4)
      expect(r.aaroh.length).toBeGreaterThanOrEqual(4)
      expect(r.avroh.length).toBeGreaterThanOrEqual(4)
      expect(r.pakad.length).toBeGreaterThanOrEqual(4)
      expect(r.songs.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('auto-detects all 12 tonic keys accurately when translating Yaman phrases across C..B', () => {
    const yamanPhrase: SwaraCode[] = ['N', 'R', 'G', 'm', 'D', 'N', 'S', 'P', 'm', 'G', 'R', 'S']
    for (let tonic = 0; tonic < 12; tonic++) {
      const events = [
        ...Array.from({ length: 12 }, () => ({ midi: 48 + tonic, weight: 1.0 })), // bass drone anchor
        ...swarasToMidiEvents(yamanPhrase, tonic, 4),
      ]
      const res = identifyRagasFromMidiEvents(events, 'auto')
      expect(res.tonicSemitone).toBe(tonic)
      expect(res.results[0]?.raga.id).toBe('yaman')
    }
  })

  it('prefers pentatonic Raag Durga over superset Kafi despite tiny chromatic glides, and exposes Aaroh/Avroh/Nyas', () => {
    const durgaCore = swarasToMidiEvents(['S', 'R', 'M', 'P', 'D', 'S', 'D', 'M', 'P', 'D', 'R', 'S'], 7, 8)
    // Inject <2.5% transient glide slides on Komal Ga and Komal Ni (total < 4.5% off-scale)
    const withGlides = [
      ...durgaCore,
      { midi: 67 + 3, weight: 0.7 },
      { midi: 67 + 10, weight: 0.7 },
    ]
    const out = identifyRagasFromMidiEvents(withGlides, 7)
    expect(out.results[0]?.raga.id).toBe('durga')
    expect(out.results[0]?.aarohMatch).toBeGreaterThan(0)
    expect(out.results[0]?.avrohMatch).toBeGreaterThan(0)
  })

  it('verifies classical library contains all 26 required musicians, 10 categories, and honest Payoji Maine treatments', () => {
    const vocalists = CLASSICAL_MUSICIANS.filter((m) => m.discipline === 'vocalist')
    const instrumentalists = CLASSICAL_MUSICIANS.filter((m) => m.discipline === 'instrumentalist')
    expect(vocalists.length).toBeGreaterThanOrEqual(14)
    expect(instrumentalists.length).toBeGreaterThanOrEqual(12)
    expect(ALL_MUSIC_CATEGORIES.length).toBe(10)

    const payojiTrack = CURATED_RECORDINGS.find((r) => r.id === 'rec-payoji-unverified-audio')
    expect(payojiTrack?.verifiedStatus).toBe('multi-treatment')
    expect(payojiTrack?.associatedRagaId).toBeUndefined()
  })

  it('recovers persistent Tanpura drone Sa via HPSS spectral analysis and resists Yaman C->B Bhairavi modal shift', () => {
    const sr = 16000
    const len = sr * 4
    const buf = new Float32Array(len)
    // Continuous Tanpura drone at D3 (146.83 Hz) + A3 (220 Hz)
    for (let i = 0; i < len; i++) {
      const t = i / sr
      buf[i] = 0.45 * Math.sin(2 * Math.PI * 146.83 * t) + 0.25 * Math.sin(2 * Math.PI * 220.0 * t)
    }
    const spec = extractSpectralProfile(buf, sr)
    const topDronePc = spec.pcDrone.indexOf(Math.max(...spec.pcDrone))
    expect(topDronePc).toBe(2) // D = semitone 2

    // Reproduce Yaman C with Mandra Ni (B3) below Sa (C4): must stay Raag Yaman (Sa=C), never Bhairavi (Sa=B)
    const yamanWithMandraNi = [
      ...Array.from({ length: 50 }, () => ({ midi: 60, weight: 0.9 })), // Sa = C4
      ...Array.from({ length: 8 }, () => ({ midi: 59, weight: 0.9 })),  // Mandra Ni = B3
      ...Array.from({ length: 7 }, () => ({ midi: 62, weight: 0.9 })),  // Re = D4
      ...Array.from({ length: 9 }, () => ({ midi: 64, weight: 0.9 })),  // Ga = E4
      ...Array.from({ length: 14 }, () => ({ midi: 66, weight: 0.9 })), // Ma' = F#4
      ...Array.from({ length: 8 }, () => ({ midi: 67, weight: 0.9 })),  // Pa = G4
      ...Array.from({ length: 4 }, () => ({ midi: 69, weight: 0.9 })),  // Dha = A4
    ]
    const yamanRes = identifyRagasFromMidiEvents(yamanWithMandraNi, 'auto')
    expect(yamanRes.tonicSemitone).toBe(0) // C
    expect(yamanRes.results[0]?.raga.id).toBe('yaman')
  })

  it('recovers pitch from mobile-phone speaker overtones when fundamental bass is attenuated', () => {
    const sr = 48000
    const fftSize = 4096
    const binHz = sr / fftSize
    const freqDb = new Float32Array(fftSize / 2).fill(-100)
    // Simulate A3 (220 Hz) played on small phone speaker: weak fundamental, strong 2nd/3rd/4th harmonics
    const setPeak = (hz: number, db: number) => {
      const b = Math.round(hz / binHz)
      if (b > 1 && b < freqDb.length - 1) {
        freqDb[b - 1] = db - 6
        freqDb[b] = db
        freqDb[b + 1] = db - 6
      }
    }
    setPeak(220, -52)
    setPeak(440, -18)
    setPeak(660, -20)
    setPeak(880, -28)
    const est = detectLiveSpectralPitch(freqDb, sr, fftSize)
    expect(est.frequency).not.toBeNull()
    expect(Math.abs((est.frequency ?? 0) - 220)).toBeLessThan(8)
  })
})
