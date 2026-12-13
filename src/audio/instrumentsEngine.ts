import { CacheStorage, DrumMachine, Soundfont, SplendidGrandPiano, type NoteHandle } from 'smplr'
import type { DrumPiece, InstrumentId } from '../types/studio'
import { midiToFrequency } from './noteUtils'

export type SampleLoadState = 'idle' | 'loading' | 'ready' | 'fallback'

interface SmplrMelodicInstance {
  start: (note: { note: number; velocity?: number; detune?: number; loop?: boolean; ampRelease?: number }) => NoteHandle
  stop?: () => void
  load?: Promise<unknown>
}

interface SmplrDrumInstance {
  start: (note: { note: string; velocity?: number }) => NoteHandle
  load?: Promise<unknown>
}

const DRUM_SAMPLE_MAP: Record<DrumPiece, string> = {
  kick: 'kick',
  snare: 'snare-m',
  'hihat-closed': 'hhclosed',
  'hihat-open': 'hhopen',
  'tom-high': 'tom-h',
  'tom-mid': 'tom-m',
  'tom-floor': 'tom-l',
  crash: 'crash',
  ride: 'ride',
}

interface VoiceHandle {
  stop: (releaseTime?: number) => void
  setFrequency?: (freq: number, glideSec?: number) => void
  setExpression?: (level: number) => void
  midi: number
  instrument: InstrumentId
}

export class InstrumentsEngine {
  private ctx: AudioContext | null = null
  private masterGain: GainNode | null = null
  private dryGain: GainNode | null = null
  private wetGain: GainNode | null = null
  private convolver: ConvolverNode | null = null
  private compressor: DynamicsCompressorNode | null = null
  private outputAnalyser: AnalyserNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private samplerBus: GainNode | null = null

  private melodicSamplers = new Map<InstrumentId, SmplrMelodicInstance>()
  private drumSampler: SmplrDrumInstance | null = null
  private sampleStatus = new Map<InstrumentId, SampleLoadState>()
  private statusListeners = new Set<(instrument: InstrumentId, state: SampleLoadState) => void>()
  private cacheStorage: CacheStorage | null = null

  private activeVoices = new Map<string, VoiceHandle>()
  private sustainedNotes = new Set<string>()
  private droneVoices = new Map<number, VoiceHandle>()

  private masterVolume = 0.82
  private reverbMix = 0.28
  private sustainPedal = false
  private harmoniumCoupler = true
  private bellowsPressure = 0.9

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AudioCtx({ latencyHint: 'interactive' })

      this.compressor = this.ctx.createDynamicsCompressor()
      this.compressor.threshold.value = -14
      this.compressor.knee.value = 18
      this.compressor.ratio.value = 4
      this.compressor.attack.value = 0.004
      this.compressor.release.value = 0.16

      this.masterGain = this.ctx.createGain()
      this.masterGain.gain.value = this.masterVolume

      this.dryGain = this.ctx.createGain()
      this.dryGain.gain.value = 1 - this.reverbMix * 0.4

      this.wetGain = this.ctx.createGain()
      this.wetGain.gain.value = this.reverbMix

      this.convolver = this.ctx.createConvolver()
      this.convolver.buffer = this.createConcertHallIR(this.ctx, 2.35, 2.7)

      this.outputAnalyser = this.ctx.createAnalyser()
      this.outputAnalyser.fftSize = 256
      this.outputAnalyser.smoothingTimeConstant = 0.78

      this.dryGain.connect(this.compressor)
      this.wetGain.connect(this.convolver)
      this.convolver.connect(this.compressor)
      this.compressor.connect(this.masterGain)
      this.masterGain.connect(this.outputAnalyser)
      this.outputAnalyser.connect(this.ctx.destination)

      this.noiseBuffer = this.createNoiseBuffer(this.ctx, 2.0)

      this.samplerBus = this.ctx.createGain()
      this.samplerBus.gain.value = 1.0
      this.connectToMaster(this.samplerBus, 0.24)
      try {
        this.cacheStorage = CacheStorage('swara-real-samples-v1')
      } catch {
        this.cacheStorage = null
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  public getSampleStatus(instrument: InstrumentId): SampleLoadState {
    return this.sampleStatus.get(instrument) ?? 'idle'
  }

  public subscribeSampleStatus(cb: (instrument: InstrumentId, state: SampleLoadState) => void): () => void {
    this.statusListeners.add(cb)
    return () => {
      this.statusListeners.delete(cb)
    }
  }

  private setSampleStatus(instrument: InstrumentId, state: SampleLoadState) {
    this.sampleStatus.set(instrument, state)
    for (const cb of this.statusListeners) {
      cb(instrument, state)
    }
  }

  public preloadInstrument(instrument: InstrumentId): void {
    const existing = this.sampleStatus.get(instrument)
    if (existing === 'loading' || existing === 'ready') return
    const ctx = this.ensureContext()
    const destination = this.samplerBus ?? ctx.destination
    const storage = this.cacheStorage ?? undefined
    this.setSampleStatus(instrument, 'loading')

    try {
      if (instrument === 'drums') {
        const kit = DrumMachine(ctx, {
          instrument: 'LM-2',
          destination,
          volume: 118,
          ...(storage ? { storage } : {}),
        })
        this.drumSampler = kit as unknown as SmplrDrumInstance
        void kit.load
          .then(() => this.setSampleStatus('drums', 'ready'))
          .catch(() => {
            this.drumSampler = null
            this.setSampleStatus('drums', 'fallback')
          })
        return
      }

      if (instrument === 'piano') {
        const piano = SplendidGrandPiano(ctx, {
          destination,
          volume: 114,
          decayTime: 0.42,
          ...(storage ? { storage } : {}),
        })
        this.melodicSamplers.set('piano', piano as unknown as SmplrMelodicInstance)
        void piano.load
          .then(() => this.setSampleStatus('piano', 'ready'))
          .catch(() => {
            this.melodicSamplers.delete('piano')
            this.setSampleStatus('piano', 'fallback')
          })
        return
      }

      const sfMap: Record<Exclude<InstrumentId, 'piano' | 'drums'>, { name: string; loop: boolean; vol: number }> = {
        violin: { name: 'violin', loop: true, vol: 112 },
        harp: { name: 'orchestral_harp', loop: false, vol: 114 },
        guitar: { name: 'acoustic_guitar_nylon', loop: false, vol: 116 },
        flute: { name: 'flute', loop: true, vol: 114 },
        saxophone: { name: 'alto_sax', loop: true, vol: 110 },
        harmonium: { name: 'reed_organ', loop: true, vol: 108 },
      }
      const cfg = sfMap[instrument]
      const sf = Soundfont(ctx, {
        instrument: cfg.name,
        kit: 'MusyngKite',
        loadLoopData: cfg.loop,
        destination,
        volume: cfg.vol,
        ...(storage ? { storage } : {}),
      })
      this.melodicSamplers.set(instrument, sf as unknown as SmplrMelodicInstance)
      void sf.load
        .then(() => this.setSampleStatus(instrument, 'ready'))
        .catch(() => {
          this.melodicSamplers.delete(instrument)
          this.setSampleStatus(instrument, 'fallback')
        })
    } catch {
      this.setSampleStatus(instrument, 'fallback')
    }
  }

  private createSampledVoice(
    instrument: Exclude<InstrumentId, 'drums'>,
    midi: number,
    velocity: number,
    isDrone = false,
  ): VoiceHandle | null {
    if (this.sampleStatus.get(instrument) !== 'ready') return null
    const sampler = this.melodicSamplers.get(instrument)
    if (!sampler) return null

    const clampedMidi = Math.max(24, Math.min(108, Math.round(midi)))
    const velMidi = Math.max(18, Math.min(127, Math.round(velocity * 118)))
    const handles: NoteHandle[] = []

    const sustained = instrument === 'violin' || instrument === 'flute' || instrument === 'saxophone' || instrument === 'harmonium'
    const release =
      instrument === 'piano'
        ? 0.45
        : instrument === 'harp'
          ? 0.95
          : instrument === 'guitar'
            ? 0.42
            : instrument === 'harmonium'
              ? 0.16
              : 0.24

    try {
      const main = sampler.start({
        note: clampedMidi,
        velocity: velMidi,
        loop: sustained || isDrone,
        ampRelease: release,
      })
      handles.push(main)

      // Authentic Harmonium double-reed shimmer + Octave Coupler
      if (instrument === 'harmonium') {
        const chorus = sampler.start({
          note: clampedMidi,
          velocity: Math.max(12, Math.round(velMidi * 0.52)),
          detune: 5.5,
          loop: true,
          ampRelease: release,
        })
        handles.push(chorus)
        if (this.harmoniumCoupler && !isDrone && clampedMidi <= 90) {
          const oct = sampler.start({
            note: clampedMidi + 12,
            velocity: Math.max(12, Math.round(velMidi * 0.42)),
            detune: -3,
            loop: true,
            ampRelease: release,
          })
          handles.push(oct)
        }
      }
    } catch {
      return null
    }

    const baseFreq = midiToFrequency(clampedMidi)
    const stop = () => {
      for (const h of handles) {
        try {
          h.stop()
        } catch {
          // ignore
        }
      }
    }
    const setFrequency = (newFreq: number, glideSec = 0.04) => {
      if (newFreq <= 0 || baseFreq <= 0) return
      const semis = 12 * Math.log2(newFreq / baseFreq)
      const clampedSemis = Math.max(-7, Math.min(7, semis))
      for (const h of handles) {
        try {
          h.glideTo(clampedSemis, glideSec)
        } catch {
          // ignore
        }
      }
    }
    const setExpression = (level: number) => {
      const db = Math.max(-24, Math.min(6, 20 * Math.log10(Math.max(0.08, level))))
      for (const h of handles) {
        try {
          h.fadeTo(db, 0.06)
        } catch {
          // ignore
        }
      }
    }

    return { stop, setFrequency, setExpression, midi: clampedMidi, instrument }
  }

  public getOutputAnalyser(): AnalyserNode | null {
    return this.outputAnalyser
  }

  public setMasterVolume(val: number) {
    this.masterVolume = Math.max(0, Math.min(1, val))
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.02)
    }
  }

  public setReverbMix(val: number) {
    this.reverbMix = Math.max(0, Math.min(0.85, val))
    if (this.wetGain && this.dryGain && this.ctx) {
      this.wetGain.gain.setTargetAtTime(this.reverbMix, this.ctx.currentTime, 0.03)
      this.dryGain.gain.setTargetAtTime(1 - this.reverbMix * 0.38, this.ctx.currentTime, 0.03)
    }
  }

  public setSustainPedal(down: boolean) {
    this.sustainPedal = down
    if (!down) {
      for (const key of Array.from(this.sustainedNotes)) {
        const voice = this.activeVoices.get(key)
        if (voice) {
          voice.stop()
          this.activeVoices.delete(key)
        }
        this.sustainedNotes.delete(key)
      }
    }
  }

  public setHarmoniumCoupler(enabled: boolean) {
    this.harmoniumCoupler = enabled
  }

  public setBellowsPressure(pressure: number) {
    this.bellowsPressure = Math.max(0.15, Math.min(1.2, pressure))
    for (const voice of this.activeVoices.values()) {
      if (voice.instrument === 'harmonium' && voice.setExpression) {
        voice.setExpression(this.bellowsPressure)
      }
    }
    for (const drone of this.droneVoices.values()) {
      drone.setExpression?.(this.bellowsPressure * 0.45)
    }
  }

  public toggleHarmoniumDrone(midi: number, active: boolean) {
    if (!active) {
      const existing = this.droneVoices.get(midi)
      if (existing) {
        existing.stop(0.25)
        this.droneVoices.delete(midi)
      }
      return
    }
    if (this.droneVoices.has(midi)) return
    this.ensureContext()
    this.preloadInstrument('harmonium')
    const voice =
      this.createSampledVoice('harmonium', midi, 0.36 * this.bellowsPressure, true) ??
      this.createHarmoniumVoice(midiToFrequency(midi), midi, 0.36, true)
    this.droneVoices.set(midi, voice)
  }

  private createNoiseBuffer(ctx: AudioContext, seconds: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * seconds)
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1
    }
    return buffer
  }

  private createConcertHallIR(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * duration)
    const impulse = ctx.createBuffer(2, length, ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch)
      let lp = 0
      for (let i = 0; i < length; i++) {
        const t = i / length
        const env = Math.pow(1 - t, decay)
        const white = (Math.random() * 2 - 1) * env
        lp = lp * 0.72 + white * 0.28
        data[i] = lp * (i < ctx.sampleRate * 0.012 ? 0.2 : 1)
      }
    }
    return impulse
  }

  private connectToMaster(node: AudioNode, wetSend = 0.35) {
    if (!this.dryGain || !this.wetGain || !this.ctx) return
    node.connect(this.dryGain)
    const send = this.ctx.createGain()
    send.gain.value = wetSend
    node.connect(send)
    send.connect(this.wetGain)
  }

  private voiceKey(instrument: InstrumentId, voiceId: string): string {
    return `${instrument}:${voiceId}`
  }

  public noteOn(instrument: InstrumentId, midi: number, velocity = 0.82, customVoiceId?: string): string {
    this.ensureContext()
    if (instrument === 'drums') {
      const drumPieces: DrumPiece[] = [
        'kick',
        'snare',
        'hihat-closed',
        'hihat-open',
        'tom-high',
        'tom-mid',
        'tom-floor',
        'crash',
        'ride',
      ]
      const piece = drumPieces[((midi % drumPieces.length) + drumPieces.length) % drumPieces.length]
      this.triggerDrum(piece, velocity)
      return `drums:${midi}`
    }

    const vId = customVoiceId ?? String(midi)
    const key = this.voiceKey(instrument, vId)
    this.sustainedNotes.delete(key)

    const existing = this.activeVoices.get(key)
    if (existing) {
      existing.stop(0.04)
      this.activeVoices.delete(key)
    }

    const freq = midiToFrequency(Math.max(24, Math.min(108, midi)))
    this.preloadInstrument(instrument)

    const effectiveVelocity = instrument === 'harmonium' ? velocity * this.bellowsPressure : velocity
    let voice: VoiceHandle | null = this.createSampledVoice(instrument, midi, effectiveVelocity, false)

    if (!voice) {
      switch (instrument) {
        case 'piano':
          voice = this.createPianoVoice(freq, midi, velocity)
          break
        case 'violin':
          voice = this.createViolinVoice(freq, midi, velocity)
          break
        case 'harp':
          voice = this.createHarpVoice(freq, midi, velocity)
          break
        case 'guitar':
          voice = this.createGuitarVoice(freq, midi, velocity)
          break
        case 'flute':
          voice = this.createFluteVoice(freq, midi, velocity)
          break
        case 'saxophone':
          voice = this.createSaxophoneVoice(freq, midi, velocity)
          break
        case 'harmonium':
          voice = this.createHarmoniumVoice(freq, midi, effectiveVelocity, false)
          break
        default:
          voice = this.createPianoVoice(freq, midi, velocity)
      }
    }

    this.activeVoices.set(key, voice)
    if (instrument === 'harp' || instrument === 'guitar') {
      const decayMs = instrument === 'harp' ? 3200 : 2500
      window.setTimeout(() => {
        if (this.activeVoices.get(key) === voice && !this.sustainedNotes.has(key)) {
          this.activeVoices.delete(key)
        }
      }, decayMs)
    }
    return key
  }

  public updateContinuousVoice(
    instrument: InstrumentId,
    voiceId: string,
    frequency: number,
    midi: number,
    expression = 0.8,
  ) {
    const key = this.voiceKey(instrument, voiceId)
    const existing = this.activeVoices.get(key)
    if (!existing) {
      this.noteOn(instrument, midi, expression, voiceId)
      return
    }
    existing.midi = midi
    existing.setFrequency?.(frequency, 0.045)
    existing.setExpression?.(expression)
  }

  public noteOff(instrument: InstrumentId, midiOrVoiceId: number | string) {
    const key = this.voiceKey(instrument, String(midiOrVoiceId))
    const voice = this.activeVoices.get(key)
    if (!voice) return

    if (this.sustainPedal && (instrument === 'piano' || instrument === 'harp')) {
      this.sustainedNotes.add(key)
      return
    }

    voice.stop()
    this.activeVoices.delete(key)
  }

  public stopAllVoices() {
    for (const voice of this.activeVoices.values()) {
      voice.stop(0.05)
    }
    this.activeVoices.clear()
    this.sustainedNotes.clear()
  }

  private createPianoVoice(freq: number, midi: number, velocity: number): VoiceHandle {
    const ctx = this.ctx!
    const now = ctx.currentTime
    const out = ctx.createGain()
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'

    const brightness = Math.min(9500, freq * (4.5 + velocity * 5.5))
    filter.frequency.setValueAtTime(brightness, now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(420, freq * 2.2), now + 0.55)
    filter.Q.value = 0.9

    const partials: Array<{ mult: number; detune: number; type: OscillatorType; gain: number }> = [
      { mult: 1, detune: -1.4, type: 'triangle', gain: 0.44 },
      { mult: 1, detune: 1.4, type: 'triangle', gain: 0.42 },
      { mult: 2, detune: 0.5, type: 'sine', gain: 0.22 },
      { mult: 3, detune: -0.6, type: 'sine', gain: 0.11 },
      { mult: 4, detune: 0, type: 'sine', gain: 0.05 },
    ]

    const oscs: OscillatorNode[] = []
    partials.forEach((p) => {
      const osc = ctx.createOscillator()
      const g = ctx.createGain()
      osc.type = p.type
      osc.frequency.setValueAtTime(freq * p.mult, now)
      osc.detune.setValueAtTime(p.detune, now)
      g.gain.value = p.gain
      osc.connect(g)
      g.connect(filter)
      osc.start(now)
      oscs.push(osc)
    })

    const hammerOsc = ctx.createOscillator()
    const hammerGain = ctx.createGain()
    hammerOsc.type = 'sine'
    hammerOsc.frequency.setValueAtTime(Math.min(480, freq * 1.5), now)
    hammerOsc.frequency.exponentialRampToValueAtTime(90, now + 0.032)
    hammerGain.gain.setValueAtTime(0.18 * velocity, now)
    hammerGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035)
    hammerOsc.connect(hammerGain)
    hammerGain.connect(out)
    hammerOsc.start(now)
    hammerOsc.stop(now + 0.04)

    const registerDecay = Math.max(1.2, 4.6 - (midi - 36) * 0.055)
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime(0.55 * velocity, now + 0.006)
    out.gain.exponentialRampToValueAtTime(0.18 * velocity, now + 0.35)
    out.gain.exponentialRampToValueAtTime(0.0008, now + registerDecay)

    filter.connect(out)
    this.connectToMaster(out, 0.38)

    let stopped = false
    const stop = (releaseSec = 0.24) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t)
      out.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec)
      oscs.forEach((o) => {
        try {
          o.stop(t + releaseSec + 0.02)
        } catch {
          // ignore
        }
      })
    }

    return { stop, midi, instrument: 'piano' }
  }

  private createViolinVoice(freq: number, midi: number, velocity: number): VoiceHandle {
    const ctx = this.ctx!
    const now = ctx.currentTime

    // Rich solo/chamber bowed string: core sawtooth + subtle detuned second + warm lower-harmonic body
    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const oscWarm = ctx.createOscillator()
    osc1.type = 'sawtooth'
    osc2.type = 'sawtooth'
    oscWarm.type = 'triangle'
    osc1.frequency.setValueAtTime(freq, now)
    osc2.frequency.setValueAtTime(freq, now)
    oscWarm.frequency.setValueAtTime(freq, now)
    osc2.detune.setValueAtTime(4.2, now)

    const osc1Gain = ctx.createGain()
    const osc2Gain = ctx.createGain()
    const oscWarmGain = ctx.createGain()
    osc1Gain.gain.value = 0.44
    osc2Gain.gain.value = 0.24
    oscWarmGain.gain.value = 0.28

    // Subtle bow-hair rosin texture on attack
    const bowNoise = ctx.createBufferSource()
    bowNoise.buffer = this.noiseBuffer
    const bowFilter = ctx.createBiquadFilter()
    bowFilter.type = 'bandpass'
    bowFilter.frequency.value = Math.min(3400, freq * 2.8)
    bowFilter.Q.value = 2.4
    const bowGain = ctx.createGain()
    bowGain.gain.setValueAtTime(0.042 * velocity, now)
    bowGain.gain.exponentialRampToValueAtTime(0.009 * velocity, now + 0.16)

    // Acoustic Violin Helmholtz + Corpus + Bridge formant EQ
    const helmholtz = ctx.createBiquadFilter()
    helmholtz.type = 'peaking'
    helmholtz.frequency.value = 285
    helmholtz.Q.value = 2.6
    helmholtz.gain.value = 6.0

    const corpus = ctx.createBiquadFilter()
    corpus.type = 'peaking'
    corpus.frequency.value = 490
    corpus.Q.value = 2.0
    corpus.gain.value = 3.5

    const nasalDip = ctx.createBiquadFilter()
    nasalDip.type = 'peaking'
    nasalDip.frequency.value = 1150
    nasalDip.Q.value = 1.6
    nasalDip.gain.value = -5.2

    const bridge = ctx.createBiquadFilter()
    bridge.type = 'peaking'
    bridge.frequency.value = 2500
    bridge.Q.value = 1.8
    bridge.gain.value = 3.8

    const warmth = ctx.createBiquadFilter()
    warmth.type = 'lowpass'
    warmth.frequency.value = 3800
    warmth.Q.value = 0.7

    const vibLfo = ctx.createOscillator()
    const vibDepth = ctx.createGain()
    vibLfo.frequency.value = 5.4
    vibDepth.gain.setValueAtTime(0.5, now)
    vibDepth.gain.linearRampToValueAtTime(15, now + 0.34)
    vibLfo.connect(vibDepth)
    vibDepth.connect(osc1.detune)
    vibDepth.connect(osc2.detune)
    vibDepth.connect(oscWarm.detune)

    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime(0.36 * velocity, now + 0.085)

    osc1.connect(osc1Gain)
    osc2.connect(osc2Gain)
    oscWarm.connect(oscWarmGain)
    osc1Gain.connect(helmholtz)
    osc2Gain.connect(helmholtz)
    oscWarmGain.connect(helmholtz)
    bowNoise.connect(bowFilter)
    bowFilter.connect(bowGain)
    bowGain.connect(helmholtz)

    helmholtz.connect(corpus)
    corpus.connect(nasalDip)
    nasalDip.connect(bridge)
    bridge.connect(warmth)
    warmth.connect(out)
    this.connectToMaster(out, 0.48)

    osc1.start(now)
    osc2.start(now)
    oscWarm.start(now)
    bowNoise.start(now)
    vibLfo.start(now)

    let stopped = false
    const stop = (releaseSec = 0.24) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t)
      out.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec)
      ;[osc1, osc2, oscWarm, vibLfo].forEach((n) => {
        try {
          n.stop(t + releaseSec + 0.03)
        } catch {
          // ignore
        }
      })
      try {
        bowNoise.stop(t + releaseSec + 0.03)
      } catch {
        // ignore
      }
    }

    const setFrequency = (newFreq: number, glideSec = 0.04) => {
      const t = ctx.currentTime
      osc1.frequency.setTargetAtTime(newFreq, t, glideSec)
      osc2.frequency.setTargetAtTime(newFreq, t, glideSec)
      oscWarm.frequency.setTargetAtTime(newFreq, t, glideSec)
    }

    const setExpression = (level: number) => {
      const t = ctx.currentTime
      out.gain.setTargetAtTime(Math.max(0.04, 0.38 * level), t, 0.04)
      warmth.frequency.setTargetAtTime(2200 + level * 2400, t, 0.05)
    }

    return { stop, setFrequency, setExpression, midi, instrument: 'violin' }
  }

  private createHarpVoice(freq: number, midi: number, velocity: number): VoiceHandle {
    const ctx = this.ctx!
    const now = ctx.currentTime

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.min(7200, freq * 6.5), now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(380, freq * 1.4), now + 1.35)
    filter.Q.value = 1.1

    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const osc3 = ctx.createOscillator()
    osc1.type = 'triangle'
    osc2.type = 'sine'
    osc3.type = 'sine'

    osc1.frequency.setValueAtTime(freq, now)
    osc2.frequency.setValueAtTime(freq * 2, now)
    osc3.frequency.setValueAtTime(freq * 3, now)

    const g1 = ctx.createGain()
    const g2 = ctx.createGain()
    const g3 = ctx.createGain()
    g1.gain.value = 0.56
    g2.gain.setValueAtTime(0.24, now)
    g2.gain.exponentialRampToValueAtTime(0.02, now + 0.9)
    g3.gain.setValueAtTime(0.11, now)
    g3.gain.exponentialRampToValueAtTime(0.004, now + 0.45)

    const out = ctx.createGain()
    const ringTime = Math.max(1.8, 3.6 - (midi - 48) * 0.04)
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime(0.48 * velocity, now + 0.008)
    out.gain.exponentialRampToValueAtTime(0.14 * velocity, now + 0.45)
    out.gain.exponentialRampToValueAtTime(0.0006, now + ringTime)

    osc1.connect(g1)
    osc2.connect(g2)
    osc3.connect(g3)
    g1.connect(filter)
    g2.connect(filter)
    g3.connect(filter)
    filter.connect(out)
    this.connectToMaster(out, 0.58)

    osc1.start(now)
    osc2.start(now)
    osc3.start(now)
    osc1.stop(now + ringTime + 0.05)
    osc2.stop(now + ringTime + 0.05)
    osc3.stop(now + ringTime + 0.05)

    let stopped = false
    const stop = (releaseSec = 0.25) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t)
      out.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec)
      ;[osc1, osc2, osc3].forEach((o) => {
        try {
          o.stop(t + releaseSec + 0.02)
        } catch {
          // ignore
        }
      })
    }

    return { stop, midi, instrument: 'harp' }
  }

  private createGuitarVoice(freq: number, midi: number, velocity: number): VoiceHandle {
    const ctx = this.ctx!
    const now = ctx.currentTime

    const oscSaw = ctx.createOscillator()
    const oscTri = ctx.createOscillator()
    oscSaw.type = 'sawtooth'
    oscTri.type = 'triangle'
    oscSaw.frequency.setValueAtTime(freq, now)
    oscTri.frequency.setValueAtTime(freq, now)
    oscSaw.detune.setValueAtTime(1.8, now)

    const mixSaw = ctx.createGain()
    const mixTri = ctx.createGain()
    mixSaw.gain.setValueAtTime(0.45, now)
    mixSaw.gain.exponentialRampToValueAtTime(0.08, now + 0.65)
    mixTri.gain.value = 0.48

    const pick = ctx.createBufferSource()
    pick.buffer = this.noiseBuffer
    const pickFilter = ctx.createBiquadFilter()
    pickFilter.type = 'bandpass'
    pickFilter.frequency.value = Math.min(4200, freq * 5.2)
    pickFilter.Q.value = 1.6
    const pickGain = ctx.createGain()
    pickGain.gain.setValueAtTime(0.24 * velocity, now)
    pickGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.024)

    const stringLP = ctx.createBiquadFilter()
    stringLP.type = 'lowpass'
    stringLP.frequency.setValueAtTime(Math.min(6400, freq * 8.5), now)
    stringLP.frequency.exponentialRampToValueAtTime(Math.max(360, freq * 1.9), now + 0.52)
    stringLP.Q.value = 1.2

    const bodyRes = ctx.createBiquadFilter()
    bodyRes.type = 'peaking'
    bodyRes.frequency.value = 112
    bodyRes.Q.value = 2.4
    bodyRes.gain.value = 5.0

    const topPlate = ctx.createBiquadFilter()
    topPlate.type = 'peaking'
    topPlate.frequency.value = 225
    topPlate.Q.value = 2.0
    topPlate.gain.value = 3.2

    const out = ctx.createGain()
    const ringSec = Math.max(1.4, 2.7 - (midi - 40) * 0.03)
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime(0.5 * velocity, now + 0.005)
    out.gain.exponentialRampToValueAtTime(0.15 * velocity, now + 0.32)
    out.gain.exponentialRampToValueAtTime(0.0006, now + ringSec)

    oscSaw.connect(mixSaw)
    oscTri.connect(mixTri)
    mixSaw.connect(stringLP)
    mixTri.connect(stringLP)

    pick.connect(pickFilter)
    pickFilter.connect(pickGain)
    pickGain.connect(bodyRes)

    stringLP.connect(bodyRes)
    bodyRes.connect(topPlate)
    topPlate.connect(out)
    this.connectToMaster(out, 0.34)

    oscSaw.start(now)
    oscTri.start(now)
    pick.start(now)
    oscSaw.stop(now + ringSec + 0.04)
    oscTri.stop(now + ringSec + 0.04)
    pick.stop(now + 0.04)

    let stopped = false
    const stop = (releaseSec = 0.16) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t)
      out.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec)
      try {
        oscSaw.stop(t + releaseSec + 0.02)
        oscTri.stop(t + releaseSec + 0.02)
      } catch {
        // ignore
      }
    }

    return { stop, midi, instrument: 'guitar' }
  }

  private createFluteVoice(freq: number, midi: number, velocity: number): VoiceHandle {
    const ctx = this.ctx!
    const now = ctx.currentTime

    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    const osc3 = ctx.createOscillator()
    osc1.type = 'sine'
    osc2.type = 'sine'
    osc3.type = 'sine'
    osc1.frequency.setValueAtTime(freq, now)
    osc2.frequency.setValueAtTime(freq * 2, now)
    osc3.frequency.setValueAtTime(freq * 3, now)

    const g1 = ctx.createGain()
    const g2 = ctx.createGain()
    const g3 = ctx.createGain()
    g1.gain.value = 0.68
    g2.gain.value = 0.16
    g3.gain.value = 0.05

    const breath = ctx.createBufferSource()
    breath.buffer = this.noiseBuffer
    breath.loop = true
    const breathFilter = ctx.createBiquadFilter()
    breathFilter.type = 'bandpass'
    breathFilter.frequency.setValueAtTime(Math.min(4800, freq * 2.1), now)
    breathFilter.Q.value = 2.6

    const breathGain = ctx.createGain()
    breathGain.gain.setValueAtTime(0.14 * velocity, now)
    breathGain.gain.exponentialRampToValueAtTime(0.028 * velocity, now + 0.09)

    const vibLfo = ctx.createOscillator()
    const vibDepth = ctx.createGain()
    vibLfo.frequency.value = 5.1
    vibDepth.gain.setValueAtTime(1, now)
    vibDepth.gain.linearRampToValueAtTime(11, now + 0.28)
    vibLfo.connect(vibDepth)
    vibDepth.connect(osc1.detune)
    vibDepth.connect(osc2.detune)

    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime(0.42 * velocity, now + 0.055)

    osc1.connect(g1)
    osc2.connect(g2)
    osc3.connect(g3)
    g1.connect(out)
    g2.connect(out)
    g3.connect(out)
    breath.connect(breathFilter)
    breathFilter.connect(breathGain)
    breathGain.connect(out)

    this.connectToMaster(out, 0.46)

    osc1.start(now)
    osc2.start(now)
    osc3.start(now)
    breath.start(now)
    vibLfo.start(now)

    let stopped = false
    const stop = (releaseSec = 0.16) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t)
      out.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec)
      ;[osc1, osc2, osc3, breath, vibLfo].forEach((n) => {
        try {
          n.stop(t + releaseSec + 0.03)
        } catch {
          // ignore
        }
      })
    }

    const setFrequency = (newFreq: number, glideSec = 0.04) => {
      const t = ctx.currentTime
      osc1.frequency.setTargetAtTime(newFreq, t, glideSec)
      osc2.frequency.setTargetAtTime(newFreq * 2, t, glideSec)
      osc3.frequency.setTargetAtTime(newFreq * 3, t, glideSec)
      breathFilter.frequency.setTargetAtTime(Math.min(4800, newFreq * 2.1), t, glideSec)
    }

    const setExpression = (level: number) => {
      const t = ctx.currentTime
      out.gain.setTargetAtTime(Math.max(0.04, 0.42 * level), t, 0.04)
      breathGain.gain.setTargetAtTime(0.025 * level, t, 0.04)
    }

    return { stop, setFrequency, setExpression, midi, instrument: 'flute' }
  }

  private createSaxophoneVoice(freq: number, midi: number, velocity: number): VoiceHandle {
    const ctx = this.ctx!
    const now = ctx.currentTime

    const osc = ctx.createOscillator()
    const subOsc = ctx.createOscillator()
    osc.type = 'sawtooth'
    subOsc.type = 'triangle'
    osc.frequency.setValueAtTime(freq, now)
    subOsc.frequency.setValueAtTime(freq, now)

    const oscMix = ctx.createGain()
    const subMix = ctx.createGain()
    oscMix.gain.value = 0.65
    subMix.gain.value = 0.35

    const shaper = ctx.createWaveShaper()
    const curve = new Float32Array(256)
    for (let i = 0; i < 256; i++) {
      const x = (i * 2) / 256 - 1
      curve[i] = Math.tanh(x * 2.35)
    }
    shaper.curve = curve

    const formant = ctx.createBiquadFilter()
    formant.type = 'peaking'
    formant.frequency.value = 1180
    formant.Q.value = 1.7
    formant.gain.value = 5.5

    const bloomLP = ctx.createBiquadFilter()
    bloomLP.type = 'lowpass'
    bloomLP.frequency.setValueAtTime(Math.max(500, freq * 1.6), now)
    bloomLP.frequency.exponentialRampToValueAtTime(Math.min(3800, freq * 5.2), now + 0.07)
    bloomLP.Q.value = 2.0

    const vibLfo = ctx.createOscillator()
    const vibDepth = ctx.createGain()
    vibLfo.frequency.value = 5.0
    vibDepth.gain.setValueAtTime(0.8, now)
    vibDepth.gain.linearRampToValueAtTime(16, now + 0.32)
    vibLfo.connect(vibDepth)
    vibDepth.connect(osc.detune)
    vibDepth.connect(subOsc.detune)

    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime(0.32 * velocity, now + 0.048)

    osc.connect(oscMix)
    subOsc.connect(subMix)
    oscMix.connect(shaper)
    subMix.connect(shaper)
    shaper.connect(formant)
    formant.connect(bloomLP)
    bloomLP.connect(out)
    this.connectToMaster(out, 0.4)

    osc.start(now)
    subOsc.start(now)
    vibLfo.start(now)

    let stopped = false
    const stop = (releaseSec = 0.16) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t)
      out.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec)
      ;[osc, subOsc, vibLfo].forEach((n) => {
        try {
          n.stop(t + releaseSec + 0.03)
        } catch {
          // ignore
        }
      })
    }

    const setFrequency = (newFreq: number, glideSec = 0.04) => {
      const t = ctx.currentTime
      osc.frequency.setTargetAtTime(newFreq, t, glideSec)
      subOsc.frequency.setTargetAtTime(newFreq, t, glideSec)
    }

    const setExpression = (level: number) => {
      const t = ctx.currentTime
      out.gain.setTargetAtTime(Math.max(0.04, 0.33 * level), t, 0.04)
      bloomLP.frequency.setTargetAtTime(900 + level * 2600, t, 0.05)
    }

    return { stop, setFrequency, setExpression, midi, instrument: 'saxophone' }
  }

  private createHarmoniumVoice(freq: number, midi: number, velocity: number, isDrone: boolean): VoiceHandle {
    const ctx = this.ctx!
    const now = ctx.currentTime

    const oscMain = ctx.createOscillator()
    const oscDetune = ctx.createOscillator()
    const oscOctave = ctx.createOscillator()
    oscMain.type = 'sawtooth'
    oscDetune.type = 'sawtooth'
    oscOctave.type = 'square'

    oscMain.frequency.setValueAtTime(freq, now)
    oscDetune.frequency.setValueAtTime(freq, now)
    oscDetune.detune.setValueAtTime(5.5, now)
    oscOctave.frequency.setValueAtTime(freq * 2, now)
    oscOctave.detune.setValueAtTime(-3.5, now)

    const gMain = ctx.createGain()
    const gDetune = ctx.createGain()
    const gOct = ctx.createGain()
    gMain.gain.value = 0.42
    gDetune.gain.value = 0.36
    gOct.gain.value = this.harmoniumCoupler && !isDrone ? 0.16 : 0.0

    const reedFormant = ctx.createBiquadFilter()
    reedFormant.type = 'peaking'
    reedFormant.frequency.value = 820
    reedFormant.Q.value = 1.6
    reedFormant.gain.value = 5.0

    const woodLP = ctx.createBiquadFilter()
    woodLP.type = 'lowpass'
    woodLP.frequency.value = isDrone ? 1450 : 2550
    woodLP.Q.value = 0.9

    const out = ctx.createGain()
    out.gain.setValueAtTime(0.0001, now)
    out.gain.linearRampToValueAtTime((isDrone ? 0.18 : 0.28) * velocity, now + (isDrone ? 0.35 : 0.06))

    oscMain.connect(gMain)
    oscDetune.connect(gDetune)
    oscOctave.connect(gOct)
    gMain.connect(reedFormant)
    gDetune.connect(reedFormant)
    gOct.connect(reedFormant)

    reedFormant.connect(woodLP)
    woodLP.connect(out)
    this.connectToMaster(out, 0.32)

    oscMain.start(now)
    oscDetune.start(now)
    oscOctave.start(now)

    let stopped = false
    const stop = (releaseSec = 0.18) => {
      if (stopped) return
      stopped = true
      const t = ctx.currentTime
      out.gain.cancelScheduledValues(t)
      out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t)
      out.gain.exponentialRampToValueAtTime(0.0001, t + releaseSec)
      ;[oscMain, oscDetune, oscOctave].forEach((n) => {
        try {
          n.stop(t + releaseSec + 0.03)
        } catch {
          // ignore
        }
      })
    }

    const setFrequency = (newFreq: number, glideSec = 0.035) => {
      const t = ctx.currentTime
      oscMain.frequency.setTargetAtTime(newFreq, t, glideSec)
      oscDetune.frequency.setTargetAtTime(newFreq, t, glideSec)
      oscOctave.frequency.setTargetAtTime(newFreq * 2, t, glideSec)
    }

    const setExpression = (level: number) => {
      const t = ctx.currentTime
      out.gain.setTargetAtTime(Math.max(0.03, (isDrone ? 0.18 : 0.28) * level), t, 0.05)
    }

    return { stop, setFrequency, setExpression, midi, instrument: 'harmonium' }
  }

  public triggerDrum(piece: DrumPiece, velocity = 0.9) {
    const ctx = this.ensureContext()
    this.preloadInstrument('drums')
    if (this.sampleStatus.get('drums') === 'ready' && this.drumSampler) {
      try {
        this.drumSampler.start({
          note: DRUM_SAMPLE_MAP[piece],
          velocity: Math.max(20, Math.min(127, Math.round(velocity * 122))),
        })
        return
      } catch {
        // fall through to acoustic synth fallback
      }
    }
    const now = ctx.currentTime

    switch (piece) {
      case 'kick': {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(148, now)
        osc.frequency.exponentialRampToValueAtTime(44, now + 0.075)
        osc.frequency.exponentialRampToValueAtTime(34, now + 0.36)

        gain.gain.setValueAtTime(0.95 * velocity, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.42)

        const click = ctx.createBufferSource()
        click.buffer = this.noiseBuffer
        const clickLP = ctx.createBiquadFilter()
        clickLP.type = 'bandpass'
        clickLP.frequency.value = 1800
        const clickGain = ctx.createGain()
        clickGain.gain.setValueAtTime(0.28 * velocity, now)
        clickGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018)

        osc.connect(gain)
        click.connect(clickLP)
        clickLP.connect(clickGain)
        this.connectToMaster(gain, 0.14)
        this.connectToMaster(clickGain, 0.14)
        osc.start(now)
        osc.stop(now + 0.44)
        click.start(now)
        click.stop(now + 0.025)
        break
      }

      case 'snare': {
        const shell = ctx.createOscillator()
        const shellGain = ctx.createGain()
        shell.type = 'triangle'
        shell.frequency.setValueAtTime(205, now)
        shell.frequency.exponentialRampToValueAtTime(125, now + 0.09)
        shellGain.gain.setValueAtTime(0.55 * velocity, now)
        shellGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)
        shell.connect(shellGain)
        this.connectToMaster(shellGain, 0.25)
        shell.start(now)
        shell.stop(now + 0.17)

        const wires = ctx.createBufferSource()
        wires.buffer = this.noiseBuffer
        const hp = ctx.createBiquadFilter()
        hp.type = 'highpass'
        hp.frequency.value = 1350
        const wiresGain = ctx.createGain()
        wiresGain.gain.setValueAtTime(0.65 * velocity, now)
        wiresGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22)
        wires.connect(hp)
        hp.connect(wiresGain)
        this.connectToMaster(wiresGain, 0.32)
        wires.start(now)
        wires.stop(now + 0.24)
        break
      }

      case 'hihat-closed':
      case 'hihat-open': {
        const isOpen = piece === 'hihat-open'
        const decay = isOpen ? 0.42 : 0.055
        const ratios = [205, 304, 369, 523, 540, 800]
        const hp = ctx.createBiquadFilter()
        hp.type = 'highpass'
        hp.frequency.value = 6800
        const gain = ctx.createGain()
        gain.gain.setValueAtTime(0.32 * velocity, now)
        gain.gain.exponentialRampToValueAtTime(0.0008, now + decay)

        ratios.forEach((f) => {
          const osc = ctx.createOscillator()
          osc.type = 'square'
          osc.frequency.value = f
          osc.connect(hp)
          osc.start(now)
          osc.stop(now + decay + 0.02)
        })

        const air = ctx.createBufferSource()
        air.buffer = this.noiseBuffer
        air.connect(hp)
        air.start(now)
        air.stop(now + decay + 0.02)

        hp.connect(gain)
        this.connectToMaster(gain, 0.22)
        break
      }

      case 'tom-high':
      case 'tom-mid':
      case 'tom-floor': {
        const startFreq = piece === 'tom-high' ? 238 : piece === 'tom-mid' ? 168 : 112
        const endFreq = piece === 'tom-high' ? 148 : piece === 'tom-mid' ? 105 : 64
        const decay = piece === 'tom-floor' ? 0.48 : 0.32

        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(startFreq, now)
        osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.12)
        gain.gain.setValueAtTime(0.72 * velocity, now)
        gain.gain.exponentialRampToValueAtTime(0.001, now + decay)
        osc.connect(gain)
        this.connectToMaster(gain, 0.28)
        osc.start(now)
        osc.stop(now + decay + 0.03)
        break
      }

      case 'crash':
      case 'ride': {
        const isCrash = piece === 'crash'
        const decay = isCrash ? 1.55 : 0.85
        const partials = isCrash ? [320, 487, 692, 945, 1280] : [580, 865, 1340, 2120]

        const filter = ctx.createBiquadFilter()
        filter.type = 'highpass'
        filter.frequency.value = isCrash ? 3400 : 2800

        const gain = ctx.createGain()
        gain.gain.setValueAtTime((isCrash ? 0.38 : 0.3) * velocity, now)
        gain.gain.exponentialRampToValueAtTime(0.0008, now + decay)

        partials.forEach((f) => {
          const osc = ctx.createOscillator()
          osc.type = isCrash ? 'square' : 'triangle'
          osc.frequency.value = f
          osc.connect(filter)
          osc.start(now)
          osc.stop(now + decay + 0.04)
        })

        const shimmer = ctx.createBufferSource()
        shimmer.buffer = this.noiseBuffer
        shimmer.connect(filter)
        shimmer.start(now)
        shimmer.stop(now + decay + 0.04)

        filter.connect(gain)
        this.connectToMaster(gain, 0.42)
        break
      }
    }
  }
}

export const instrumentsEngine = new InstrumentsEngine()
