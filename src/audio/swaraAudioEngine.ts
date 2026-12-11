import type { RagaDefinition, SwaraCode } from '../types/raga'
import { frequencyToNearestMidi, midiToSwara, swaraToFrequency } from './ragaClassifier'

export interface PitchObservation {
  frequency: number | null
  rms: number
  confidence: number
}

export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  rmsThreshold = 0.014,
): PitchObservation {
  const n = buffer.length
  let sumSq = 0
  for (let i = 0; i < n; i++) {
    sumSq += buffer[i] * buffer[i]
  }
  const rms = Math.sqrt(sumSq / n)
  if (rms < rmsThreshold) {
    return { frequency: null, rms, confidence: 0 }
  }

  const halfN = Math.floor(n / 2)
  const minLag = Math.max(2, Math.floor(sampleRate / 1150))
  const maxLag = Math.min(halfN - 2, Math.floor(sampleRate / 72))

  const diff = new Float32Array(maxLag + 1)
  for (let tau = minLag; tau <= maxLag; tau++) {
    let sum = 0
    for (let i = 0; i < halfN; i++) {
      const d = buffer[i] - buffer[i + tau]
      sum += d * d
    }
    diff[tau] = sum
  }

  const cmndf = new Float32Array(maxLag + 1)
  cmndf[0] = 1
  let runningSum = 0
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau]
    cmndf[tau] = runningSum > 0 ? (diff[tau] * tau) / runningSum : 1
  }

  let tauEst = -1
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (cmndf[tau] < 0.17) {
      while (tau + 1 <= maxLag && cmndf[tau + 1] < cmndf[tau]) {
        tau++
      }
      tauEst = tau
      break
    }
  }

  if (tauEst === -1) {
    let minVal = 1
    let minTau = -1
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (cmndf[tau] < minVal) {
        minVal = cmndf[tau]
        minTau = tau
      }
    }
    if (minVal < 0.28 && minTau !== -1) {
      tauEst = minTau
    }
  }

  if (tauEst === -1) {
    return { frequency: null, rms, confidence: 0 }
  }

  let betterTau = tauEst
  if (tauEst > minLag && tauEst < maxLag) {
    const s0 = cmndf[tauEst - 1]
    const s1 = cmndf[tauEst]
    const s2 = cmndf[tauEst + 1]
    const denom = 2 * (2 * s1 - s2 - s0)
    if (Math.abs(denom) > 1e-6) {
      betterTau = tauEst + (s2 - s0) / denom
    }
  }

  const frequency = sampleRate / betterTau
  const confidence = Math.max(0, Math.min(1, 1 - cmndf[tauEst]))

  if (!Number.isFinite(frequency) || frequency < 70 || frequency > 1180) {
    return { frequency: null, rms, confidence: 0 }
  }

  return { frequency, rms, confidence }
}

export class SwaraAudioEngine {
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private stream: MediaStream | null = null
  private sourceNode: MediaStreamAudioSourceNode | null = null
  private rafId: number | null = null
  private buffer = new Float32Array(2048)

  private tanpuraNodes: { stop: () => void } | null = null
  private demoNodes: { stop: () => void } | null = null
  private sequenceTimerIds: number[] = []

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AudioCtx({ latencyHint: 'interactive' })
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  public async analyzeAudioFile(
    file: File,
    onProgress?: (pct: number) => void,
  ): Promise<{ midiEvents: Array<{ midi: number; weight: number }>; durationSec: number }> {
    const ctx = this.ensureContext()
    const arrayBuffer = await file.arrayBuffer()
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer)
    const channelData = audioBuffer.getChannelData(0)
    const sampleRate = audioBuffer.sampleRate

    // Analyze up to first 90 seconds in ~90ms hops
    const maxSamples = Math.min(channelData.length, Math.floor(sampleRate * 90))
    const winSize = 2048
    const hopSize = Math.floor(sampleRate * 0.09)
    const events: Array<{ midi: number; weight: number }> = []

    const totalSteps = Math.max(1, Math.floor((maxSamples - winSize) / hopSize))
    for (let step = 0; step < totalSteps; step++) {
      const offset = step * hopSize
      const slice = channelData.subarray(offset, offset + winSize)
      const obs = detectPitchYIN(slice, sampleRate, 0.01)
      if (obs.frequency && obs.confidence > 0.72) {
        const { midi } = frequencyToNearestMidi(obs.frequency)
        events.push({ midi, weight: obs.confidence })
      }
      if (step % 24 === 0) {
        onProgress?.(Math.round((step / totalSteps) * 100))
        // Yield briefly to keep UI responsive
        await new Promise((r) => setTimeout(r, 0))
      }
    }
    onProgress?.(100)
    return { midiEvents: events, durationSec: audioBuffer.duration }
  }

  public async startMicListening(
    onObservation: (obs: PitchObservation) => void,
  ): Promise<void> {
    this.stopListening()
    const ctx = this.ensureContext()
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true },
    })

    this.stream = stream
    this.sourceNode = ctx.createMediaStreamSource(stream)
    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0
    this.sourceNode.connect(this.analyser)
    this.buffer = new Float32Array(2048)

    this.runLoop(onObservation)
  }

  public startDemoRagaListener(
    raga: RagaDefinition,
    tonicSemitone: number,
    onObservation: (obs: PitchObservation) => void,
  ): void {
    this.stopListening()
    const ctx = this.ensureContext()

    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0
    this.buffer = new Float32Array(2048)

    // Warm Bansuri/Flute phrase generator singing the Raga's Pakad + Aaroh + Avroh
    const phrase: SwaraCode[] = [
      ...raga.pakad,
      ...raga.aaroh,
      ...raga.avroh,
    ]

    const osc = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    osc.type = 'sine'
    osc2.type = 'triangle'

    const g1 = ctx.createGain()
    const g2 = ctx.createGain()
    g1.gain.value = 0.72
    g2.gain.value = 0.22

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 2100

    const amp = ctx.createGain()
    amp.gain.value = 0

    const out = ctx.createGain()
    out.gain.value = 0.25

    osc.connect(g1)
    osc2.connect(g2)
    g1.connect(filter)
    g2.connect(filter)
    filter.connect(amp)
    amp.connect(this.analyser)
    amp.connect(out)
    out.connect(ctx.destination)

    osc.start()
    osc2.start()

    let idx = 0
    let timerId: number | null = null
    let cancelled = false

    const playNext = () => {
      if (cancelled) return
      const swara = phrase[idx % phrase.length]
      // Upper octave Sa on last note of Aaroh / start of Avroh
      const isUpperSa =
        swara === 'S' &&
        idx > 2 &&
        (phrase[(idx - 1) % phrase.length] === 'N' ||
          phrase[(idx - 1) % phrase.length] === 'D' ||
          phrase[(idx - 1) % phrase.length] === 'n')
      const freq = swaraToFrequency(swara, tonicSemitone, isUpperSa ? 1 : 0)
      const now = ctx.currentTime

      osc.frequency.setTargetAtTime(freq, now, 0.035)
      osc2.frequency.setTargetAtTime(freq * 2, now, 0.035)

      amp.gain.cancelScheduledValues(now)
      amp.gain.setValueAtTime(0.05, now)
      amp.gain.linearRampToValueAtTime(0.45, now + 0.06)
      amp.gain.setValueAtTime(0.38, now + 0.34)
      amp.gain.linearRampToValueAtTime(0.08, now + 0.44)

      idx++
      timerId = window.setTimeout(playNext, 450)
    }

    playNext()

    this.demoNodes = {
      stop: () => {
        cancelled = true
        if (timerId !== null) clearTimeout(timerId)
        try {
          osc.stop()
          osc2.stop()
          amp.disconnect()
          out.disconnect()
        } catch {
          // ignore
        }
      },
    }

    this.runLoop(onObservation)
  }

  private runLoop(onObservation: (obs: PitchObservation) => void) {
    const tick = () => {
      if (!this.analyser || !this.ctx) return
      this.analyser.getFloatTimeDomainData(this.buffer)
      const obs = detectPitchYIN(this.buffer, this.ctx.sampleRate, 0.012)
      onObservation(obs)
      this.rafId = requestAnimationFrame(tick)
    }
    this.rafId = requestAnimationFrame(tick)
  }

  public stopListening() {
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
  }

  // Play single Swara (Bansuri / Sitar hybrid pluck-tone)
  public playSwara(code: SwaraCode, tonicSemitone: number, octaveOffset = 0, durSec = 0.55) {
    const ctx = this.ensureContext()
    const now = ctx.currentTime
    const freq = swaraToFrequency(code, tonicSemitone, octaveOffset)

    const osc1 = ctx.createOscillator()
    const osc2 = ctx.createOscillator()
    osc1.type = 'triangle'
    osc2.type = 'sine'
    osc1.frequency.setValueAtTime(freq, now)
    osc2.frequency.setValueAtTime(freq * 2, now)

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(Math.min(5000, freq * 5), now)
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 2.1), now + durSec * 0.7)

    const g1 = ctx.createGain()
    const g2 = ctx.createGain()
    g1.gain.value = 0.65
    g2.gain.value = 0.18

    const amp = ctx.createGain()
    amp.gain.setValueAtTime(0.0001, now)
    amp.gain.linearRampToValueAtTime(0.28, now + 0.025)
    amp.gain.exponentialRampToValueAtTime(0.0008, now + durSec)

    osc1.connect(g1)
    osc2.connect(g2)
    g1.connect(filter)
    g2.connect(filter)
    filter.connect(amp)
    amp.connect(ctx.destination)

    osc1.start(now)
    osc2.start(now)
    osc1.stop(now + durSec + 0.03)
    osc2.stop(now + durSec + 0.03)
  }

  public stopSequence() {
    this.sequenceTimerIds.forEach((id) => clearTimeout(id))
    this.sequenceTimerIds = []
  }

  public playSwaraSequence(
    codes: SwaraCode[],
    tonicSemitone: number,
    isDescending = false,
    onStep?: (index: number | null) => void,
  ) {
    this.stopSequence()
    codes.forEach((code, idx) => {
      const id = window.setTimeout(() => {
        onStep?.(idx)
        const isUpperSa =
          code === 'S' &&
          ((!isDescending && idx === codes.length - 1) || (isDescending && idx === 0))
        this.playSwara(code, tonicSemitone, isUpperSa ? 1 : 0, 0.5)
      }, idx * 410)
      this.sequenceTimerIds.push(id)
    })

    const endId = window.setTimeout(() => {
      onStep?.(null)
    }, codes.length * 410 + 120)
    this.sequenceTimerIds.push(endId)
  }

  public toggleTanpura(active: boolean, tonicSemitone: number) {
    if (this.tanpuraNodes) {
      this.tanpuraNodes.stop()
      this.tanpuraNodes = null
    }
    if (!active) return

    const ctx = this.ensureContext()
    const now = ctx.currentTime
    // Sa (lower), Pa, Sa (mid)
    const freqs = [
      swaraToFrequency('P', tonicSemitone, -1),
      swaraToFrequency('S', tonicSemitone, 0),
      swaraToFrequency('S', tonicSemitone, 0) * 1.002,
      swaraToFrequency('S', tonicSemitone, -1),
    ]

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.0001, now)
    master.gain.linearRampToValueAtTime(0.09, now + 0.6)

    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 1150

    filter.connect(master)
    master.connect(ctx.destination)

    const oscs = freqs.map((f) => {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.connect(filter)
      o.start(now)
      return o
    })

    this.tanpuraNodes = {
      stop: () => {
        const t = ctx.currentTime
        master.gain.cancelScheduledValues(t)
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t)
        master.gain.exponentialRampToValueAtTime(0.0001, t + 0.3)
        oscs.forEach((o) => {
          try {
            o.stop(t + 0.35)
          } catch {
            // ignore
          }
        })
      },
    }
  }
}

export const swaraAudio = new SwaraAudioEngine()
export { midiToSwara }
