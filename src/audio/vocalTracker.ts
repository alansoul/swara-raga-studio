import type { VocalTelemetry, VocalTrackerSettings } from '../types/studio'
import { frequencyToMidiFloat, midiToFrequency, midiToNoteName, quantizeMidiToScale } from './noteUtils'
import { detectPitchYIN } from './swaraAudioEngine'
import { detectLiveSpectralPitch } from './spectralAnalyzer'

const DEMO_PHRASE_NOTES = [
  { midi: 60, durMs: 500 },
  { midi: 62, durMs: 460 },
  { midi: 64, durMs: 520 },
  { midi: 66, durMs: 520 },
  { midi: 67, durMs: 740 },
  { midi: 66, durMs: 450 },
  { midi: 64, durMs: 460 },
  { midi: 62, durMs: 500 },
  { midi: 60, durMs: 820 },
  { midi: 67, durMs: 480 },
  { midi: 71, durMs: 520 },
  { midi: 72, durMs: 780 },
]

export class VocalTrackerController {
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private stream: MediaStream | null = null
  private sourceNode: AudioNode | null = null
  private audioElNodeMap = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>()
  private buffer = new Float32Array(4096)
  private freqDbBuffer = new Float32Array(2048)
  private rafId: number | null = null
  private isDemo = false
  private demoTimer: number | null = null
  private demoNodes: { stop: () => void } | null = null

  private freqHistory: number[] = []
  private smoothedFreq: number | null = null
  private prevRms = 0
  private lastOnsetAt = 0
  private lastValidPitchAt = 0
  private lastTelemetrySinging: {
    smoothedFrequency: number
    midiFloat: number
    quantizedMidi: number
    noteName: string
    cents: number
  } | null = null
  private wasSinging = false
  private contourHistory: Array<{ time: number; midi: number | null; rms: number }> = []

  public async startMic(
    audioCtx: AudioContext,
    getSettings: () => VocalTrackerSettings,
    onTelemetry: (t: VocalTelemetry) => void,
  ): Promise<void> {
    this.stop()
    this.ctx = audioCtx
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: true,
        channelCount: 1,
        latency: 0.01,
      } as MediaTrackConstraints,
    })

    this.stream = stream
    this.isDemo = false
    const micSrc = this.ctx.createMediaStreamSource(stream)
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 95
    const midPresence = this.ctx.createBiquadFilter()
    midPresence.type = 'peaking'
    midPresence.frequency.value = 680
    midPresence.Q.value = 0.85
    midPresence.gain.value = 3.5
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2500
    const comp = this.ctx.createDynamicsCompressor()
    comp.threshold.value = -32
    comp.ratio.value = 7
    comp.attack.value = 0.002

    this.sourceNode = comp
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 4096
    this.analyser.smoothingTimeConstant = 0.18
    micSrc.connect(hp)
    hp.connect(midPresence)
    midPresence.connect(lp)
    lp.connect(comp)
    comp.connect(this.analyser)

    this.buffer = new Float32Array(this.analyser.fftSize)
    this.freqDbBuffer = new Float32Array(this.analyser.frequencyBinCount)
    this.startLoop(getSettings, onTelemetry, true)
  }

  /**
   * Direct digital System / Browser Tab Audio Capture (YouTube Music, Spotify, local players)
   * so armed studio instruments track and harmonize with YouTube live with zero room noise.
   */
  public async startSystemAudio(
    audioCtx: AudioContext,
    getSettings: () => VocalTrackerSettings,
    onTelemetry: (t: VocalTelemetry) => void,
    onStreamEnded?: () => void,
  ): Promise<void> {
    this.stop()
    this.ctx = audioCtx
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      throw new Error('System / Tab Audio capture requires Chrome or Edge on desktop.')
    }

    const displayStream = await navigator.mediaDevices.getDisplayMedia({
      video: true,
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      } as MediaTrackConstraints,
    })

    const audioTracks = displayStream.getAudioTracks()
    displayStream.getVideoTracks().forEach((vt) => vt.stop())
    if (audioTracks.length === 0) {
      throw new Error('No audio track shared. Select a browser tab (e.g. YouTube) and tick "Share tab audio".')
    }

    const audioStream = new MediaStream(audioTracks)
    audioTracks[0].onended = () => {
      this.stop()
      onStreamEnded?.()
    }

    this.stream = audioStream
    this.isDemo = false
    const src = this.ctx.createMediaStreamSource(audioStream)
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 80
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2400

    this.sourceNode = lp
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 4096
    this.analyser.smoothingTimeConstant = 0.2
    src.connect(hp)
    hp.connect(lp)
    lp.connect(this.analyser)

    this.buffer = new Float32Array(this.analyser.fftSize)
    this.freqDbBuffer = new Float32Array(this.analyser.frequencyBinCount)
    this.startLoop(getSettings, onTelemetry, true)
  }

  /**
   * Track an <audio> element directly (uploaded song or track) so armed instruments
   * auto-detect its notes & Raga and play along in real time.
   */
  public async startAudioElement(
    audioCtx: AudioContext,
    audioEl: HTMLAudioElement,
    getSettings: () => VocalTrackerSettings,
    onTelemetry: (t: VocalTelemetry) => void,
  ): Promise<void> {
    this.stop()
    this.ctx = audioCtx
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }

    let mediaNode = this.audioElNodeMap.get(audioEl)
    if (!mediaNode) {
      mediaNode = this.ctx.createMediaElementSource(audioEl)
      this.audioElNodeMap.set(audioEl, mediaNode)
    }

    this.isDemo = false
    this.sourceNode = mediaNode
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0.0

    // Route song cleanly through 75Hz-2200Hz voice-bandpass filter into pitch analyser, while playing full mix to speakers
    const hp = this.ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 75
    const lp = this.ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2200

    const monitor = this.ctx.createGain()
    monitor.gain.value = 0.72
    mediaNode.connect(hp)
    hp.connect(lp)
    lp.connect(this.analyser)
    mediaNode.connect(monitor)
    monitor.connect(this.ctx.destination)

    this.analyser.fftSize = 4096
    this.analyser.smoothingTimeConstant = 0.18
    this.buffer = new Float32Array(this.analyser.fftSize)
    this.freqDbBuffer = new Float32Array(this.analyser.frequencyBinCount)
    this.startLoop(getSettings, onTelemetry, true)
  }

  public async startDemoVocal(
    audioCtx: AudioContext,
    getSettings: () => VocalTrackerSettings,
    onTelemetry: (t: VocalTelemetry) => void,
  ): Promise<void> {
    this.stop()
    this.ctx = audioCtx
    if (this.ctx.state === 'suspended') {
      await this.ctx.resume()
    }

    this.isDemo = true
    this.analyser = this.ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0.0
    this.buffer = new Float32Array(this.analyser.fftSize)

    const osc = this.ctx.createOscillator()
    osc.type = 'sawtooth'

    const vib = this.ctx.createOscillator()
    const vibGain = this.ctx.createGain()
    vib.frequency.value = 5.4
    vibGain.gain.value = 11
    vib.connect(vibGain)
    vibGain.connect(osc.detune)

    const f1 = this.ctx.createBiquadFilter()
    f1.type = 'bandpass'
    f1.frequency.value = 720
    f1.Q.value = 4.5

    const f2 = this.ctx.createBiquadFilter()
    f2.type = 'bandpass'
    f2.frequency.value = 1220
    f2.Q.value = 5.5

    const vocalGain = this.ctx.createGain()
    vocalGain.gain.value = 0.0

    const monitorGain = this.ctx.createGain()
    monitorGain.gain.value = 0.22

    osc.connect(f1)
    osc.connect(f2)
    f1.connect(vocalGain)
    f2.connect(vocalGain)
    vocalGain.connect(this.analyser)
    vocalGain.connect(monitorGain)
    monitorGain.connect(this.ctx.destination)

    osc.start()
    vib.start()

    let idx = 0
    let cancelled = false
    const scheduleNext = () => {
      if (cancelled || !this.ctx) return
      const note = DEMO_PHRASE_NOTES[idx % DEMO_PHRASE_NOTES.length]
      idx++
      const now = this.ctx.currentTime
      const targetFreq = midiToFrequency(note.midi)
      osc.frequency.setTargetAtTime(targetFreq, now, 0.045)
      vocalGain.gain.cancelScheduledValues(now)
      vocalGain.gain.setValueAtTime(0.06, now)
      vocalGain.gain.linearRampToValueAtTime(0.32, now + 0.08)
      vocalGain.gain.setValueAtTime(0.28, now + note.durMs / 1000 - 0.09)
      vocalGain.gain.linearRampToValueAtTime(0.04, now + note.durMs / 1000)

      this.demoTimer = window.setTimeout(scheduleNext, note.durMs)
    }
    scheduleNext()

    this.demoNodes = {
      stop: () => {
        cancelled = true
        if (this.demoTimer !== null) {
          clearTimeout(this.demoTimer)
          this.demoTimer = null
        }
        try {
          osc.stop()
          vib.stop()
          osc.disconnect()
          vocalGain.disconnect()
          monitorGain.disconnect()
        } catch {
          // ignore
        }
      },
    }

    this.startLoop(getSettings, onTelemetry)
  }

  private startLoop(
    getSettings: () => VocalTrackerSettings,
    onTelemetry: (t: VocalTelemetry) => void,
    enableSpectralFallback = false,
  ) {
    const tick = () => {
      if (!this.analyser || !this.ctx) return
      if (this.buffer.length !== this.analyser.fftSize) {
        this.buffer = new Float32Array(this.analyser.fftSize)
      }
      this.analyser.getFloatTimeDomainData(this.buffer)
      const settings = getSettings()
      let res = detectPitchYIN(this.buffer, this.ctx.sampleRate, settings.sensitivity)

      if (enableSpectralFallback && (!res.frequency || res.confidence < 0.65) && res.rms >= settings.sensitivity) {
        if (this.freqDbBuffer.length !== this.analyser.frequencyBinCount) {
          this.freqDbBuffer = new Float32Array(this.analyser.frequencyBinCount)
        }
        this.analyser.getFloatFrequencyData(this.freqDbBuffer)
        const spec = detectLiveSpectralPitch(this.freqDbBuffer, this.ctx.sampleRate, this.analyser.fftSize)
        if (spec.frequency && spec.confidence >= 0.64) {
          res = { frequency: spec.frequency, rms: res.rms, confidence: spec.confidence }
        }
      }

      const now = performance.now()
      let smoothedFreq: number | null = null
      let midiFloat: number | null = null
      let quantizedMidi: number | null = null
      let cents = 0
      let noteName = '—'
      let isSinging = false
      let onsetDetected = false

      if (res.frequency && res.confidence > 0.62) {
        isSinging = true
        this.lastValidPitchAt = now

        // Octave-error guard: reject isolated single-frame 2x/0.5x jumps relative to running pitch
        let candidateFreq = res.frequency
        if (this.smoothedFreq) {
          const ratio = candidateFreq / this.smoothedFreq
          if (Math.abs(ratio - 2.0) < 0.08) {
            candidateFreq = candidateFreq / 2
          } else if (Math.abs(ratio - 0.5) < 0.04) {
            candidateFreq = candidateFreq * 2
          }
        }

        this.freqHistory.push(candidateFreq)
        if (this.freqHistory.length > 3) this.freqHistory.shift()

        const sorted = [...this.freqHistory].sort((a, b) => a - b)
        const median = sorted[Math.floor(sorted.length / 2)]

        this.smoothedFreq = this.smoothedFreq ? this.smoothedFreq * 0.22 + median * 0.78 : median
        smoothedFreq = this.smoothedFreq
        midiFloat = frequencyToMidiFloat(smoothedFreq)
        const nearestMidi = Math.round(midiFloat)
        cents = Math.round((midiFloat - nearestMidi) * 100)
        quantizedMidi = settings.autoQuantize
          ? quantizeMidiToScale(midiFloat, settings.scale, settings.rootNote, settings.customIntervals)
          : nearestMidi
        noteName = midiToNoteName(quantizedMidi)

        this.lastTelemetrySinging = {
          smoothedFrequency: smoothedFreq,
          midiFloat,
          quantizedMidi,
          noteName,
          cents,
        }

        const rmsJump = res.rms > this.prevRms * 1.32 && res.rms > settings.sensitivity * 1.4
        const freshPhrase = !this.wasSinging
        if ((rmsJump || freshPhrase) && now - this.lastOnsetAt > 75) {
          onsetDetected = true
          this.lastOnsetAt = now
        }
      } else if (this.lastTelemetrySinging && now - this.lastValidPitchAt < 165) {
        // Hold brief consonant / breath dips cleanly for 165ms so sustained instruments play smooth legato
        isSinging = true
        smoothedFreq = this.lastTelemetrySinging.smoothedFrequency
        midiFloat = this.lastTelemetrySinging.midiFloat
        quantizedMidi = this.lastTelemetrySinging.quantizedMidi
        noteName = this.lastTelemetrySinging.noteName
        cents = this.lastTelemetrySinging.cents
      } else {
        this.freqHistory = []
        this.smoothedFreq = null
        this.lastTelemetrySinging = null
      }

      this.wasSinging = isSinging
      this.prevRms = res.rms

      this.contourHistory.push({ time: now, midi: midiFloat, rms: res.rms })
      if (this.contourHistory.length > 96) this.contourHistory.shift()

      onTelemetry({
        active: true,
        isDemo: this.isDemo,
        isSinging,
        rawFrequency: res.frequency,
        smoothedFrequency: smoothedFreq,
        midi: midiFloat,
        quantizedMidi,
        noteName,
        cents,
        rms: res.rms,
        confidence: res.confidence,
        onsetDetected,
        history: this.contourHistory,
      })

      this.rafId = requestAnimationFrame(tick)
    }

    this.rafId = requestAnimationFrame(tick)
  }

  public stop() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId)
      this.rafId = null
    }
    if (this.demoNodes) {
      this.demoNodes.stop()
      this.demoNodes = null
    }
    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect()
      } catch {
        // ignore
      }
      this.sourceNode = null
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop())
      this.stream = null
    }
    this.analyser = null
    this.isDemo = false
    this.freqHistory = []
    this.smoothedFreq = null
    this.wasSinging = false
    this.contourHistory = []
  }
}

export const vocalTracker = new VocalTrackerController()
