export interface SpectralProfile {
  /** 12-semitone normalized melodic chroma (C=0..B=11) from HPSS harmonic peaks */
  pcMel: number[]
  /** 12-semitone normalized persistent drone profile (C=0..B=11) from 35th percentile 95-380Hz */
  pcDrone: number[]
  /** Detected global microtonal tuning deviation in cents relative to A4=440Hz */
  tuneCents: number
  /** Detected tuning deviation in semitones */
  tuneSemis: number
}

/**
 * In-place Radix-2 Cooley-Tukey FFT (pure TypeScript, zero dependencies).
 */
export function fftRadix2(re: Float32Array, im: Float32Array): void {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1
    for (; j & bit; bit >>= 1) {
      j ^= bit
    }
    j ^= bit
    if (i < j) {
      let t = re[i]
      re[i] = re[j]
      re[j] = t
      t = im[i]
      im[i] = im[j]
      im[j] = t
    }
  }

  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len
    const wLenRe = Math.cos(ang)
    const wLenIm = Math.sin(ang)
    const half = len >> 1
    for (let i = 0; i < n; i += len) {
      let wRe = 1
      let wIm = 0
      for (let j = 0; j < half; j++) {
        const uRe = re[i + j]
        const uIm = im[i + j]
        const vRe = re[i + j + half] * wRe - im[i + j + half] * wIm
        const vIm = re[i + j + half] * wIm + im[i + j + half] * wRe
        re[i + j] = uRe + vRe
        im[i + j] = uIm + vIm
        re[i + j + half] = uRe - vRe
        im[i + j + half] = uIm - vIm
        const nextRe = wRe * wLenRe - wIm * wLenIm
        wIm = wRe * wLenIm + wIm * wLenRe
        wRe = nextRe
      }
    }
  }
}

function quickMedian(arr: Float32Array, len: number): number {
  const copy = arr.subarray(0, len).slice()
  copy.sort()
  return copy[len >> 1]
}

/**
 * Fast linear decimation to ~16 kHz so HPSS + 4096-pt FFT executes in <400ms in-browser
 * while achieving 3.9 Hz frequency resolution (~25 cents at 110 Hz, ~6 cents at 440 Hz).
 */
function decimateToTargetRate(mono: Float32Array, srcRate: number, targetRate = 16000): { samples: Float32Array; sampleRate: number } {
  if (srcRate <= targetRate + 1000) {
    return { samples: mono, sampleRate: srcRate }
  }
  const stride = Math.max(2, Math.round(srcRate / targetRate))
  const outLen = Math.floor(mono.length / stride)
  const out = new Float32Array(outLen)
  for (let i = 0; i < outLen; i++) {
    let sum = 0
    const base = i * stride
    for (let k = 0; k < stride; k++) {
      sum += mono[base + k]
    }
    out[i] = sum / stride
  }
  return { samples: out, sampleRate: srcRate / stride }
}

/**
 * Computes Harmonic-Percussive Separated (HPSS) melodic pitch-class profile and
 * persistent Tanpura/Chikari drone tonic profile from a mono audio buffer.
 */
export function extractSpectralProfile(mono: Float32Array, sampleRate: number): SpectralProfile {
  const { samples, sampleRate: sr } = decimateToTargetRate(mono, sampleRate, 16000)
  // Analyze up to 180 seconds evenly across the recording so spoken intros don't dominate
  const nfft = 4096
  if (samples.length < nfft) {
    const uniform = new Array<number>(12).fill(1 / 12)
    return { pcMel: uniform, pcDrone: uniform, tuneCents: 0, tuneSemis: 0 }
  }

  const maxFrames = 180
  const hop = Math.max(1024, Math.floor((samples.length - nfft) / maxFrames))
  const numFrames = Math.min(maxFrames, Math.max(1, Math.floor((samples.length - nfft) / hop)))

  const hann = new Float32Array(nfft)
  for (let i = 0; i < nfft; i++) {
    hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (nfft - 1)))
  }

  const minBin = Math.max(1, Math.floor((80 * nfft) / sr))
  const maxBin = Math.min(nfft / 2 - 1, Math.ceil((1450 * nfft) / sr))
  const numBins = maxBin - minBin + 1

  const spec = new Float32Array(numFrames * numBins)
  const re = new Float32Array(nfft)
  const im = new Float32Array(nfft)

  for (let f = 0; f < numFrames; f++) {
    const start = f * hop
    for (let i = 0; i < nfft; i++) {
      re[i] = (samples[start + i] || 0) * hann[i]
      im[i] = 0
    }
    fftRadix2(re, im)
    const rowOff = f * numBins
    for (let b = 0; b < numBins; b++) {
      const k = minBin + b
      spec[rowOff + b] = Math.hypot(re[k], im[k])
    }
  }

  // Harmonic-Percussive Separation (HPSS) via soft Wiener median mask
  const harm = new Float32Array(numFrames * numBins)
  const winBuf = new Float32Array(9)
  for (let f = 0; f < numFrames; f++) {
    for (let b = 0; b < numBins; b++) {
      let cH = 0
      for (let df = -3; df <= 3; df++) {
        const fi = f + df
        if (fi >= 0 && fi < numFrames) winBuf[cH++] = spec[fi * numBins + b]
      }
      const hMed = quickMedian(winBuf, cH)

      let cP = 0
      for (let db = -3; db <= 3; db++) {
        const bi = b + db
        if (bi >= 0 && bi < numBins) winBuf[cP++] = spec[f * numBins + bi]
      }
      const pMed = quickMedian(winBuf, cP)

      const h2 = hMed * hMed
      const p2 = pMed * pMed
      harm[f * numBins + b] = spec[f * numBins + b] * (h2 / (h2 + p2 + 1e-12))
    }
  }

  // Persistent drone (35th percentile across time) vs active melodic peaks (85th percentile minus drone)
  const droneSpec = new Float32Array(numBins)
  const melSpec = new Float32Array(numBins)
  const col = new Float32Array(numFrames)
  for (let b = 0; b < numBins; b++) {
    for (let f = 0; f < numFrames; f++) {
      col[f] = harm[f * numBins + b]
    }
    col.sort()
    const p35 = col[Math.floor(numFrames * 0.35)]
    const p85 = col[Math.floor(numFrames * 0.85)]
    droneSpec[b] = p35
    melSpec[b] = Math.max(0, p85 - p35 * 0.5)
  }

  // 120-bin (10-cent) local-peak pitch folding, strongly favoring fundamental range (100-650 Hz)
  const binsMel = new Float32Array(120)
  const binsDrone = new Float32Array(120)
  for (let b = 0; b < numBins; b++) {
    const freq = ((minBin + b) * sr) / nfft
    if (freq < 90 || freq > 1400) continue
    const vM = melSpec[b]
    const vD = droneSpec[b]
    const isPeakM = b > 0 && b < numBins - 1 && vM >= melSpec[b - 1] && vM >= melSpec[b + 1]
    const isPeakD = b > 0 && b < numBins - 1 && vD >= droneSpec[b - 1] && vD >= droneSpec[b + 1]
    const midi = 69 + 12 * Math.log2(freq / 440)
    const pc10 = ((Math.round((midi % 12) * 10) % 120) + 120) % 120

    const wM = freq <= 650 ? 1.0 : 0.35
    const wD = freq >= 95 && freq <= 380 ? 1.85 : 0.3
    binsMel[pc10] += vM * wM * (isPeakM ? 1.8 : 0.4)
    binsDrone[pc10] += vD * wD * (isPeakD ? 2.0 : 0.4)
  }

  // Estimate global microtonal tuning offset cleanly in [-50, +50] cents
  const sub = new Float32Array(10)
  for (let i = 0; i < 120; i++) {
    sub[i % 10] += binsMel[i] + binsDrone[i]
  }
  let bestSub = 0
  for (let i = 1; i < 10; i++) {
    if (sub[i] > sub[bestSub]) bestSub = i
  }
  const subOffset = bestSub <= 5 ? bestSub : bestSub - 10
  const tuneSemis = subOffset / 10
  const tuneCents = subOffset * 10

  const pcMel = new Array<number>(12).fill(0)
  const pcDrone = new Array<number>(12).fill(0)
  let sumM = 0
  let sumD = 0
  const taps: ReadonlyArray<readonly [number, number]> = [
    [-2, 0.2],
    [-1, 0.65],
    [0, 1.0],
    [1, 0.65],
    [2, 0.2],
  ]
  for (let s = 0; s < 12; s++) {
    const center = (s * 10 + subOffset + 120) % 120
    for (const [d, wt] of taps) {
      const idx = (center + d + 120) % 120
      pcMel[s] += binsMel[idx] * wt
      pcDrone[s] += binsDrone[idx] * wt
    }
    sumM += pcMel[s]
    sumD += pcDrone[s]
  }

  for (let s = 0; s < 12; s++) {
    pcMel[s] /= sumM || 1
    pcDrone[s] /= sumD || 1
  }

  return { pcMel, pcDrone, tuneCents, tuneSemis }
}

/**
 * Real-time Harmonic Summation pitch estimator from an AnalyserNode FFT spectrum.
 * Recovers missing fundamentals on mobile phone speakers (which lack <220 Hz bass)
 * by combining fundamental + 2nd + 3rd overtone energy for live Mic & System Audio.
 */
export function detectLiveSpectralPitch(
  freqDb: Float32Array,
  sampleRate: number,
  fftSize: number,
): { frequency: number | null; confidence: number } {
  const binHz = sampleRate / fftSize
  const maxIdx = freqDb.length - 1

  const magAt = (hz: number): number => {
    const exact = hz / binHz
    const i0 = Math.floor(exact)
    if (i0 < 1 || i0 >= maxIdx) return 0
    const frac = exact - i0
    const db = freqDb[i0] * (1 - frac) + freqDb[i0 + 1] * frac
    if (db < -78) return 0
    return Math.pow(10, (db + 80) / 20)
  }

  let bestMidi = -1
  let bestScore = 0
  let sumScore = 0
  let count = 0

  // Scan MIDI 45 (A2, 110 Hz) to MIDI 83 (B5, 987 Hz) in 0.25-semitone steps
  for (let m4 = 180; m4 <= 332; m4++) {
    const midi = m4 / 4
    const f0 = 440 * Math.pow(2, (midi - 69) / 12)
    const h1 = magAt(f0)
    const h2 = magAt(f0 * 2)
    const h3 = magAt(f0 * 3)
    const h4 = magAt(f0 * 4)
    // Harmonic score supports phone speakers where h2 & h3 carry pitch even when h1 is attenuated
    const score = h1 * 0.85 + h2 * 0.62 + h3 * 0.38 + h4 * 0.18 + Math.sqrt(Math.max(0, h2 * h3)) * 0.45
    sumScore += score
    count++
    if (score > bestScore) {
      bestScore = score
      bestMidi = midi
    }
  }

  const avg = sumScore / Math.max(1, count)
  const peakRatio = avg > 1e-6 ? bestScore / avg : 0
  if (bestMidi < 0 || peakRatio < 3.4 || bestScore < 4.0) {
    return { frequency: null, confidence: 0 }
  }

  const frequency = 440 * Math.pow(2, (bestMidi - 69) / 12)
  const confidence = Math.max(0.62, Math.min(0.95, (peakRatio - 2.2) / 6.5))
  return { frequency, confidence }
}
