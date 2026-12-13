import type { RagaDefinition, SwaraCode } from '../types/raga'
import {
  midiToSwara,
  swaraToFrequency,
  type TimedPitchFrame,
} from './ragaClassifier'

export interface PitchObservation {
  frequency: number | null
  rms: number
  confidence: number
}

/**
 * Enhanced YIN fundamental frequency estimator with octave-error resistance
 * tuned for singing vocals, classical instruments, and mixed audio (72 Hz - 1150 Hz).
 */
export function detectPitchYIN(
  buffer: Float32Array,
  sampleRate: number,
  rmsThreshold = 0.012,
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
    if (cmndf[tau] < 0.18) {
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
    if (minVal < 0.3 && minTau !== -1) {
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
  private outputAnalyser: AnalyserNode | null = null
  private audioElNodeMap = new WeakMap<HTMLAudioElement, MediaElementAudioSourceNode>()
  private stream: MediaStream | null = null
  private sourceNode: MediaStreamAudioSourceNode | null = null
  private micFilterChain: AudioNode[] = []
  private rafId: number | null = null
  private buffer = new Float32Array(2048)
  private freqHistory: number[] = []
  private smoothedFreq: number | null = null

  private tanpuraNodes: { stop: () => void } | null = null
  private demoNodes: { stop: () => void } | null = null
  private ambientNodes: { stop: () => void; setVolume: (v: number) => void } | null = null
  private sequenceTimerIds: number[] = []

  // Sample-accurate AudioBuffer playback state (eliminates browser VBR OGG clock drift)
  private loadedBuffer: AudioBuffer | null = null
  private bufferSource: AudioBufferSourceNode | null = null
  private bufferPlaying = false
  private bufferStartCtxTime = 0
  private bufferOffsetSec = 0

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = new AudioCtx({ latencyHint: 'interactive' })
      this.outputAnalyser = this.ctx.createAnalyser()
      this.outputAnalyser.fftSize = 256
      this.outputAnalyser.smoothingTimeConstant = 0.78
      this.outputAnalyser.connect(this.ctx.destination)
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume()
    }
    return this.ctx
  }

  public getOutputAnalyser(): AnalyserNode | null {
    return this.analyser ?? this.outputAnalyser
  }

  public attachAudioElementVisualizer(el: HTMLAudioElement) {
    const ctx = this.ensureContext()
    let src = this.audioElNodeMap.get(el)
    if (!src) {
      src = ctx.createMediaElementSource(el)
      this.audioElNodeMap.set(el, src)
      src.connect(this.outputAnalyser!)
    }
  }

  public loadBufferForPlayback(buffer: AudioBuffer) {
    this.stopBuffer()
    this.loadedBuffer = buffer
    this.bufferOffsetSec = 0
  }

  public playBuffer(startAtSec?: number) {
    if (!this.loadedBuffer) return
    const ctx = this.ensureContext()
    const dur = this.loadedBuffer.duration
    const offset = Math.max(0, Math.min(dur - 0.01, startAtSec ?? this.bufferOffsetSec))

    this.tearDownBufferSource()

    const src = ctx.createBufferSource()
    src.buffer = this.loadedBuffer
    src.connect(this.outputAnalyser ?? ctx.destination)

    this.bufferSource = src
    this.bufferOffsetSec = offset
    this.bufferStartCtxTime = ctx.currentTime - offset
    this.bufferPlaying = true

    src.onended = () => {
      // Only fire natural end if this exact source is still active and finished normally
      if (this.bufferSource === src && this.bufferPlaying) {
        this.bufferPlaying = false
        this.bufferOffsetSec = 0
        this.bufferSource = null
      }
    }

    src.start(0, offset)
  }

  public pauseBuffer() {
    if (!this.bufferPlaying || !this.ctx || !this.loadedBuffer) return
    const elapsed = Math.max(0, Math.min(this.loadedBuffer.duration, this.ctx.currentTime - this.bufferStartCtxTime))
    this.bufferOffsetSec = elapsed
    this.bufferPlaying = false
    this.tearDownBufferSource()
  }

  public stopBuffer() {
    this.bufferPlaying = false
    this.bufferOffsetSec = 0
    this.tearDownBufferSource()
  }

  private tearDownBufferSource() {
    if (this.bufferSource) {
      const old = this.bufferSource
      this.bufferSource = null
      old.onended = null
      try {
        old.stop()
      } catch {
        // ignore
      }
      try {
        old.disconnect()
      } catch {
        // ignore
      }
    }
  }

  public getBufferPlaybackState(): { currentTime: number; duration: number; isPlaying: boolean } {
    const duration = this.loadedBuffer?.duration ?? 0
    if (!this.loadedBuffer || duration <= 0) {
      return { currentTime: 0, duration: 0, isPlaying: false }
    }
    if (this.bufferPlaying && this.ctx) {
      const t = Math.max(0, Math.min(duration, this.ctx.currentTime - this.bufferStartCtxTime))
      return { currentTime: t, duration, isPlaying: true }
    }
    return {
      currentTime: Math.max(0, Math.min(duration, this.bufferOffsetSec)),
      duration,
      isPlaying: false,
    }
  }

  public async analyzeAudioUrl(
    url: string,
    onProgress?: (pct: number) => void,
    onDecoded?: (buffer: AudioBuffer) => void,
  ): Promise<{ frames: TimedPitchFrame[]; durationSec: number; hopSec: number }> {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`Failed to load audio track (${res.status})`)
    const arrayBuffer = await res.arrayBuffer()
    return this.analyzeArrayBuffer(arrayBuffer, onProgress, onDecoded)
  }

  public async analyzeAudioFile(
    file: File,
    onProgress?: (pct: number) => void,
    onDecoded?: (buffer: AudioBuffer) => void,
  ): Promise<{ frames: TimedPitchFrame[]; durationSec: number; hopSec: number }> {
    const arrayBuffer = await file.arrayBuffer()
    return this.analyzeArrayBuffer(arrayBuffer, onProgress, onDecoded)
  }

  private async analyzeArrayBuffer(
    arrayBuffer: ArrayBuffer,
    onProgress?: (pct: number) => void,
    onDecoded?: (buffer: AudioBuffer) => void,
  ): Promise<{ frames: TimedPitchFrame[]; durationSec: number; hopSec: number }> {
    const ctx = this.ensureContext()
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer)
    onDecoded?.(audioBuffer)

    const sampleRate = audioBuffer.sampleRate
    const numChannels = audioBuffer.numberOfChannels
    const length = audioBuffer.length

    // Mix all channels to mono, apply 75Hz-1900Hz vocal/melody bandpass to suppress tabla thump & tape hiss, then peak-normalize
    const mono = new Float32Array(length)
    for (let ch = 0; ch < numChannels; ch++) {
      const chData = audioBuffer.getChannelData(ch)
      for (let i = 0; i < length; i++) {
        mono[i] += chData[i] / numChannels
      }
    }

    // 1-pole highpass (~75Hz) + 1-pole lowpass (~1900Hz) for clean F0 YIN extraction on dense/archival recordings
    const dt = 1 / sampleRate
    const rcHp = 1 / (2 * Math.PI * 75)
    const alphaHp = rcHp / (rcHp + dt)
    const rcLp = 1 / (2 * Math.PI * 1900)
    const alphaLp = dt / (rcLp + dt)
    const filtered = new Float32Array(length)
    let hpPrevIn = 0
    let hpPrevOut = 0
    let lpPrevOut = 0
    for (let i = 0; i < length; i++) {
      const x = mono[i]
      const hp = alphaHp * (hpPrevOut + x - hpPrevIn)
      hpPrevIn = x
      hpPrevOut = hp
      const lp = lpPrevOut + alphaLp * (hp - lpPrevOut)
      lpPrevOut = lp
      filtered[i] = lp
    }

    let maxPeak = 0
    for (let i = 0; i < length; i++) {
      const abs = Math.abs(filtered[i])
      if (abs > maxPeak) maxPeak = abs
    }
    if (maxPeak > 0.0001) {
      const gain = 0.85 / maxPeak
      for (let i = 0; i < length; i++) {
        filtered[i] *= gain
      }
    }

    const winSize = 2048
    // Adaptive hop so even long 5-min tracks stay snappy (~1400 windows max)
    const targetMaxSteps = 1400
    const defaultHopSec = 0.08
    const hopSec = Math.max(defaultHopSec, audioBuffer.duration / targetMaxSteps)
    const hopSize = Math.max(512, Math.floor(sampleRate * hopSec))

    const rawCandidates: Array<{ timeSec: number; midiFloat: number; frequency: number; confidence: number }> = []
    const totalSteps = Math.max(1, Math.floor((length - winSize) / hopSize))

    for (let step = 0; step < totalSteps; step++) {
      const offset = step * hopSize
      const slice = filtered.subarray(offset, offset + winSize)
      const obs = detectPitchYIN(slice, sampleRate, 0.01)
      if (obs.frequency && obs.confidence > 0.74) {
        const midiFloat = 69 + 12 * Math.log2(obs.frequency / 440)
        rawCandidates.push({
          timeSec: offset / sampleRate,
          midiFloat,
          frequency: obs.frequency,
          confidence: obs.confidence,
        })
      }
      if (step % 28 === 0) {
        onProgress?.(Math.min(99, Math.round((step / totalSteps) * 100)))
        await new Promise((r) => setTimeout(r, 0))
      }
    }

    // Estimate global microtonal tuning offset (handles non-A440Hz & older shellac recordings cleanly so Swaras don't split 50/50 across Komal/Shuddha)
    const centBins = new Float32Array(20) // 20 x 5-cent bins covering [-50, +50)
    for (const c of rawCandidates) {
      const dev = ((c.midiFloat - Math.round(c.midiFloat)) * 100 + 50) % 100
      const bin = Math.min(19, Math.max(0, Math.floor(dev / 5)))
      centBins[bin] += c.confidence
    }
    let bestBin = 10
    let bestWeight = -1
    for (let b = 0; b < 20; b++) {
      // Smooth over +/-1 adjacent 5-cent bin
      const w = centBins[(b + 19) % 20] * 0.5 + centBins[b] + centBins[(b + 1) % 20] * 0.5
      if (w > bestWeight) {
        bestWeight = w
        bestBin = b
      }
    }
    const tuningOffsetSemitones = ((bestBin * 5 + 2.5) - 50) / 100

    // Reject single-frame octave/noise spikes (>13 semitones from both immediate neighbors) & align to calibrated tuning
    const frames: TimedPitchFrame[] = []
    for (let i = 0; i < rawCandidates.length; i++) {
      const cur = rawCandidates[i]
      if (i > 0 && i < rawCandidates.length - 1) {
        const prev = rawCandidates[i - 1]
        const next = rawCandidates[i + 1]
        if (Math.abs(cur.midiFloat - prev.midiFloat) > 13 && Math.abs(cur.midiFloat - next.midiFloat) > 13) {
          continue
        }
      }
      frames.push({
        timeSec: cur.timeSec,
        midi: Math.round(cur.midiFloat - tuningOffsetSemitones),
        frequency: cur.frequency,
        confidence: cur.confidence,
      })
    }

    onProgress?.(100)
    return { frames, durationSec: audioBuffer.duration, hopSec }
  }

  public async startMicListening(onObservation: (obs: PitchObservation) => void): Promise<void> {
    this.stopListening()
    const ctx = this.ensureContext()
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
    this.sourceNode = ctx.createMediaStreamSource(stream)

    // External audio conditioning: strip rumble/hum (<75 Hz), soften room hiss (>2200 Hz), boost quiet external speakers
    const hp = ctx.createBiquadFilter()
    hp.type = 'highpass'
    hp.frequency.value = 75
    hp.Q.value = 0.7

    const lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.value = 2200
    lp.Q.value = 0.7

    const micComp = ctx.createDynamicsCompressor()
    micComp.threshold.value = -26
    micComp.knee.value = 12
    micComp.ratio.value = 6
    micComp.attack.value = 0.002
    micComp.release.value = 0.12

    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0

    this.sourceNode.connect(hp)
    hp.connect(lp)
    lp.connect(micComp)
    micComp.connect(this.analyser)
    this.micFilterChain = [hp, lp, micComp]
    this.buffer = new Float32Array(2048)
    this.freqHistory = []
    this.smoothedFreq = null

    this.runLoop(onObservation, 0.0065)
  }

  /**
   * Rich Classical Raga Background Performance:
   * Combines Tanpura drone + soft Tabla rhythmic pulse + Bansuri/Sitar lead melody
   * routing the lead cleanly into AnalyserNode for live Swara & Raga detection.
   */
  public startDemoRagaListener(
    raga: RagaDefinition,
    tonicSemitone: number,
    onObservation: (obs: PitchObservation) => void,
  ): void {
    this.stopListening()
    const ctx = this.ensureContext()
    const now = ctx.currentTime

    this.analyser = ctx.createAnalyser()
    this.analyser.fftSize = 2048
    this.analyser.smoothingTimeConstant = 0
    this.buffer = new Float32Array(2048)

    const masterOut = ctx.createGain()
    masterOut.gain.value = 0.34
    masterOut.connect(ctx.destination)

    // 1. Background Tanpura Drone (Sa - Pa - Sa)
    const droneGain = ctx.createGain()
    droneGain.gain.value = 0.16
    const droneFilter = ctx.createBiquadFilter()
    droneFilter.type = 'lowpass'
    droneFilter.frequency.value = 950
    droneFilter.connect(droneGain)
    droneGain.connect(masterOut)

    const droneOscs = [
      swaraToFrequency('P', tonicSemitone, -1),
      swaraToFrequency('S', tonicSemitone, 0),
      swaraToFrequency('S', tonicSemitone, -1),
    ].map((f) => {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f, now)
      o.connect(droneFilter)
      o.start(now)
      return o
    })

    // 2. Expressive Bansuri + Sitar Lead (fed into Analyser + Speakers)
    const leadOsc1 = ctx.createOscillator()
    const leadOsc2 = ctx.createOscillator()
    leadOsc1.type = 'sine'
    leadOsc2.type = 'triangle'

    const vib = ctx.createOscillator()
    const vibGain = ctx.createGain()
    vib.frequency.value = 5.2
    vibGain.gain.value = 10
    vib.connect(vibGain)
    vibGain.connect(leadOsc1.detune)

    const g1 = ctx.createGain()
    const g2 = ctx.createGain()
    g1.gain.value = 0.72
    g2.gain.value = 0.25

    const leadFilter = ctx.createBiquadFilter()
    leadFilter.type = 'lowpass'
    leadFilter.frequency.value = 2600

    const leadAmp = ctx.createGain()
    leadAmp.gain.value = 0

    leadOsc1.connect(g1)
    leadOsc2.connect(g2)
    g1.connect(leadFilter)
    g2.connect(leadFilter)
    leadFilter.connect(leadAmp)
    leadAmp.connect(this.analyser)
    leadAmp.connect(masterOut)

    leadOsc1.start(now)
    leadOsc2.start(now)
    vib.start(now)

    const phrase: SwaraCode[] = [...raga.pakad, ...raga.aaroh, ...raga.avroh]
    let idx = 0
    let timerId: number | null = null
    let cancelled = false

    const triggerTablaTap = (isSam: boolean) => {
      const t = ctx.currentTime
      const tOsc = ctx.createOscillator()
      const tGain = ctx.createGain()
      tOsc.type = 'sine'
      tOsc.frequency.setValueAtTime(isSam ? 145 : 220, t)
      tOsc.frequency.exponentialRampToValueAtTime(isSam ? 68 : 110, t + 0.08)
      tGain.gain.setValueAtTime(isSam ? 0.18 : 0.09, t)
      tGain.gain.exponentialRampToValueAtTime(0.001, t + 0.16)
      tOsc.connect(tGain)
      tGain.connect(masterOut)
      tOsc.start(t)
      tOsc.stop(t + 0.18)
    }

    const playNext = () => {
      if (cancelled) return
      const swara = phrase[idx % phrase.length]
      const isUpperSa =
        swara === 'S' &&
        idx > 2 &&
        (phrase[(idx - 1) % phrase.length] === 'N' ||
          phrase[(idx - 1) % phrase.length] === 'D' ||
          phrase[(idx - 1) % phrase.length] === 'n')
      const freq = swaraToFrequency(swara, tonicSemitone, isUpperSa ? 1 : 0)
      const t = ctx.currentTime

      leadOsc1.frequency.setTargetAtTime(freq, t, 0.04)
      leadOsc2.frequency.setTargetAtTime(freq * 2, t, 0.04)

      leadAmp.gain.cancelScheduledValues(t)
      leadAmp.gain.setValueAtTime(0.06, t)
      leadAmp.gain.linearRampToValueAtTime(0.46, t + 0.06)
      leadAmp.gain.setValueAtTime(0.38, t + 0.36)
      leadAmp.gain.linearRampToValueAtTime(0.08, t + 0.46)

      if (idx % 2 === 0) {
        triggerTablaTap(idx % 4 === 0)
      }

      idx++
      timerId = window.setTimeout(playNext, 470)
    }

    playNext()

    this.demoNodes = {
      stop: () => {
        cancelled = true
        if (timerId !== null) clearTimeout(timerId)
        try {
          droneOscs.forEach((o) => o.stop())
          leadOsc1.stop()
          leadOsc2.stop()
          vib.stop()
          masterOut.disconnect()
        } catch {
          // ignore
        }
      },
    }

    this.runLoop(onObservation)
  }

  private runLoop(onObservation: (obs: PitchObservation) => void, rmsThreshold = 0.009) {
    const tick = () => {
      if (!this.analyser || !this.ctx) return
      this.analyser.getFloatTimeDomainData(this.buffer)
      const obs = detectPitchYIN(this.buffer, this.ctx.sampleRate, rmsThreshold)
      if (obs.frequency && obs.confidence > 0.62) {
        let candidate = obs.frequency
        if (this.smoothedFreq) {
          const ratio = candidate / this.smoothedFreq
          if (Math.abs(ratio - 2.0) < 0.08) candidate /= 2
          else if (Math.abs(ratio - 0.5) < 0.04) candidate *= 2
        }
        this.freqHistory.push(candidate)
        if (this.freqHistory.length > 3) this.freqHistory.shift()
        const sorted = [...this.freqHistory].sort((a, b) => a - b)
        const median = sorted[Math.floor(sorted.length / 2)]
        this.smoothedFreq = this.smoothedFreq ? this.smoothedFreq * 0.25 + median * 0.75 : median
        onObservation({
          frequency: this.smoothedFreq,
          rms: obs.rms,
          confidence: obs.confidence,
        })
      } else {
        this.freqHistory = []
        this.smoothedFreq = null
        onObservation(obs)
      }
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
    for (const node of this.micFilterChain) {
      try {
        node.disconnect()
      } catch {
        // ignore
      }
    }
    this.micFilterChain = []
    this.freqHistory = []
    this.smoothedFreq = null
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
    amp.connect(this.outputAnalyser ?? ctx.destination)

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
    master.connect(this.outputAnalyser ?? ctx.destination)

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

  /**
   * Persistent Ambient Classical Music Background Theme:
   * Soft Tanpura drone + slow meditative Santoor/Bansuri phrases in the chosen Raga.
   */
  public toggleAmbientTheme(active: boolean, raga: RagaDefinition, tonicSemitone: number, volume = 0.22) {
    if (this.ambientNodes) {
      this.ambientNodes.stop()
      this.ambientNodes = null
    }
    if (!active) return

    const ctx = this.ensureContext()
    const now = ctx.currentTime

    const master = ctx.createGain()
    master.gain.setValueAtTime(0.0001, now)
    master.gain.linearRampToValueAtTime(volume, now + 0.8)
    master.connect(this.outputAnalyser ?? ctx.destination)

    // Warm Tanpura bed
    const bedFilter = ctx.createBiquadFilter()
    bedFilter.type = 'lowpass'
    bedFilter.frequency.value = 780
    const bedGain = ctx.createGain()
    bedGain.gain.value = 0.22
    bedFilter.connect(bedGain)
    bedGain.connect(master)

    const droneOscs = [
      swaraToFrequency('P', tonicSemitone, -1),
      swaraToFrequency('S', tonicSemitone, 0),
      swaraToFrequency('S', tonicSemitone, -1),
    ].map((f) => {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.setValueAtTime(f, now)
      o.connect(bedFilter)
      o.start(now)
      return o
    })

    // Gentle plucked Santoor / Harp meditative motifs from Raga's Aaroh & Pakad
    const motifPool: SwaraCode[] = [...raga.pakad, ...raga.aaroh]
    let stepIdx = 0
    let cancelled = false
    let timerId: number | null = null

    const pluckAmbientNote = () => {
      if (cancelled) return
      const code = motifPool[stepIdx % motifPool.length]
      stepIdx++
      const t = ctx.currentTime
      const f = swaraToFrequency(code, tonicSemitone, stepIdx % 5 === 0 ? 1 : 0)

      const o = ctx.createOscillator()
      const o2 = ctx.createOscillator()
      o.type = 'triangle'
      o2.type = 'sine'
      o.frequency.setValueAtTime(f, t)
      o2.frequency.setValueAtTime(f * 2, t)

      const lp = ctx.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.setValueAtTime(2400, t)
      lp.frequency.exponentialRampToValueAtTime(520, t + 1.4)

      const env = ctx.createGain()
      env.gain.setValueAtTime(0.0001, t)
      env.gain.linearRampToValueAtTime(0.28, t + 0.04)
      env.gain.exponentialRampToValueAtTime(0.0006, t + 1.9)

      o.connect(lp)
      o2.connect(lp)
      lp.connect(env)
      env.connect(master)

      o.start(t)
      o2.start(t)
      o.stop(t + 2.0)
      o2.stop(t + 2.0)

      timerId = window.setTimeout(pluckAmbientNote, 1150)
    }

    timerId = window.setTimeout(pluckAmbientNote, 250)

    this.ambientNodes = {
      setVolume: (v: number) => {
        master.gain.setTargetAtTime(Math.max(0.01, Math.min(0.8, v)), ctx.currentTime, 0.08)
      },
      stop: () => {
        cancelled = true
        if (timerId !== null) clearTimeout(timerId)
        const t = ctx.currentTime
        master.gain.cancelScheduledValues(t)
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t)
        master.gain.exponentialRampToValueAtTime(0.0001, t + 0.4)
        droneOscs.forEach((o) => {
          try {
            o.stop(t + 0.45)
          } catch {
            // ignore
          }
        })
      },
    }
  }

  public setAmbientThemeVolume(v: number) {
    this.ambientNodes?.setVolume(v)
  }
}

export const swaraAudio = new SwaraAudioEngine()
export { midiToSwara }
