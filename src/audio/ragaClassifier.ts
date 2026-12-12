import { CORE_RAGAS, RAGAS, SWARA_CODE_TO_SEMITONE, SWARA_TABLE } from '../data/ragas'
import type {
  NoteSegment,
  RagaDefinition,
  RagaMatchResult,
  SwaraCode,
  SwaraUsageStat,
} from '../types/raga'
import { midiToNoteName } from './noteUtils'

export function frequencyToNearestMidi(freq: number): { midi: number; cents: number } {
  const midiFloat = 69 + 12 * Math.log2(freq / 440)
  const midi = Math.round(midiFloat)
  const cents = Math.round((midiFloat - midi) * 100)
  return { midi, cents }
}

export function midiToSwara(midi: number, tonicSemitone: number): { semitone: number; code: SwaraCode } {
  const semitone = (((midi % 12) - tonicSemitone) % 12 + 12) % 12
  return {
    semitone,
    code: SWARA_TABLE[semitone].code,
  }
}

export function swaraToFrequency(code: SwaraCode, tonicSemitone: number, octaveOffset = 0): number {
  const semi = SWARA_CODE_TO_SEMITONE[code]
  const midi = 60 + tonicSemitone + semi + octaveOffset * 12
  return 440 * Math.pow(2, (midi - 69) / 12)
}

function scoreRagaForHistogram(
  raga: RagaDefinition,
  histogram: number[],
  sequence: SwaraCode[],
  longTermStability = 100,
): RagaMatchResult {
  const allowedSet = new Set(raga.swaras)

  let inScaleWeight = 0
  let offScaleWeight = 0
  const presentSwaras: SwaraCode[] = []
  const unexpectedSwaras: SwaraCode[] = []

  for (let s = 0; s < 12; s++) {
    const w = histogram[s] || 0
    if (w < 0.018) continue
    const code = SWARA_TABLE[s].code
    if (allowedSet.has(s)) {
      inScaleWeight += w
      presentSwaras.push(code)
    } else {
      offScaleWeight += w
      unexpectedSwaras.push(code)
    }
  }

  // 1. Scale fit (48 pts max, penalizing varjit/forbidden swaras)
  const scaleScore = Math.max(0, inScaleWeight * 48 - offScaleWeight * 40)

  // 2. Coverage & Jati specificity (20 pts max)
  const matchedFraction = presentSwaras.length / Math.max(1, raga.swaras.length)
  const specificityPenalty =
    raga.swaras.length <= 5 && unexpectedSwaras.length > 0 ? 12 : 0
  const coverageScore = Math.max(0, matchedFraction * 20 - specificityPenalty)

  // 3. Vadi & Samvadi prominence (17 pts max)
  // On Sitar/Tanpura recordings, Sa can be 40-60% from drone strings; cap S contribution so Vadi=S doesn't crowd out melody Vadi
  const vadiSemi = SWARA_CODE_TO_SEMITONE[raga.vadi]
  const samvadiSemi = SWARA_CODE_TO_SEMITONE[raga.samvadi]
  const rawVadiW = histogram[vadiSemi] || 0
  const vadiWeight = vadiSemi === 0 ? Math.min(rawVadiW, 0.22) : rawVadiW
  const samvadiWeight = samvadiSemi === 0 ? Math.min(histogram[samvadiSemi] || 0, 0.2) : histogram[samvadiSemi] || 0
  const vadiHit = rawVadiW >= 0.08
  const vadiScore = Math.min(11, vadiWeight * 65) + Math.min(6, samvadiWeight * 45)

  // 4. Pakad 3-gram & 4-gram sequence matching (22 pts max)
  const compactSeq: SwaraCode[] = []
  for (const code of sequence) {
    if (compactSeq[compactSeq.length - 1] !== code) {
      compactSeq.push(code)
    }
  }
  const seqStr = compactSeq.join('')
  let pakadMatches = 0
  for (let i = 0; i <= raga.pakad.length - 3; i++) {
    const trigram = raga.pakad.slice(i, i + 3).join('')
    if (seqStr.includes(trigram)) {
      pakadMatches++
    }
  }
  let fourGramBonus = 0
  for (let i = 0; i <= raga.pakad.length - 4; i++) {
    const quad = raga.pakad.slice(i, i + 4).join('')
    if (seqStr.includes(quad)) {
      fourGramBonus += 4
    }
  }
  const pakadScore = Math.min(22, pakadMatches * 5.5 + fourGramBonus)

  const totalRaw = scaleScore + coverageScore + vadiScore + pakadScore
  const confidence = Math.max(5, Math.min(99, Math.round(totalRaw)))

  const reasons: string[] = []
  reasons.push(
    `${presentSwaras.length}/${raga.swaras.length} raga swaras matched (${Math.round(inScaleWeight * 100)}% tonal fit)`,
  )
  if (vadiHit) {
    reasons.push(`Strong weight on Vadi (${SWARA_TABLE[vadiSemi].shortLabel}) & Samvadi (${SWARA_TABLE[samvadiSemi].shortLabel})`)
  }
  if (pakadMatches > 0) {
    reasons.push(`Detected ${pakadMatches} signature Pakad motif${pakadMatches > 1 ? 's' : ''}`)
  }
  if (longTermStability >= 70) {
    reasons.push(`Consistent match across ${longTermStability}% of sustained song windows`)
  }
  if (unexpectedSwaras.length > 0) {
    reasons.push(`Brief chromatic touches: ${unexpectedSwaras.map((c) => SWARA_TABLE[SWARA_CODE_TO_SEMITONE[c]].shortLabel).join(', ')}`)
  }

  return {
    raga,
    confidence,
    longTermStability,
    matchedSwaras: presentSwaras,
    unexpectedSwaras,
    vadiHit,
    pakadMatches,
    reasons,
  }
}

function computeWindowStability(
  midiEvents: Array<{ midi: number; weight?: number }>,
  tonic: number,
): Map<string, number> {
  const stabilityCounts = new Map<string, number>()
  const numWindows = Math.min(6, Math.max(1, Math.floor(midiEvents.length / 18)))
  if (numWindows <= 1) {
    return stabilityCounts
  }

  const chunkSize = Math.floor(midiEvents.length / numWindows)
  for (let w = 0; w < numWindows; w++) {
    const slice = midiEvents.slice(w * chunkSize, (w + 1) * chunkSize)
    const hist = new Array<number>(12).fill(0)
    const seq: SwaraCode[] = []
    let total = 0
    for (const ev of slice) {
      const wt = ev.weight ?? 1
      const { semitone, code } = midiToSwara(ev.midi, tonic)
      hist[semitone] += wt
      total += wt
      seq.push(code)
    }
    const norm = hist.map((c) => (total > 0 ? c / total : 0))
    const windowScores: Array<{ id: string; confidence: number }> = []
    let bestScore = -1
    for (const r of RAGAS) {
      const s = scoreRagaForHistogram(r, norm, seq, 100)
      windowScores.push({ id: r.id, confidence: s.confidence })
      if (s.confidence > bestScore) {
        bestScore = s.confidence
      }
    }
    for (const ws of windowScores) {
      if (ws.confidence >= bestScore - 4) {
        const credit = Math.max(0.25, 1 - (bestScore - ws.confidence) * 0.15)
        stabilityCounts.set(ws.id, (stabilityCounts.get(ws.id) ?? 0) + credit)
      }
    }
  }

  const out = new Map<string, number>()
  for (const [id, hits] of stabilityCounts.entries()) {
    out.set(id, Math.min(100, Math.round((hits / numWindows) * 100)))
  }
  return out
}

export function identifyRagasFromMidiEvents(
  midiEvents: Array<{ midi: number; weight?: number }>,
  forcedTonic: number | 'auto',
): {
  tonicSemitone: number
  histogram: number[]
  swaraSequence: SwaraCode[]
  results: RagaMatchResult[]
} {
  if (midiEvents.length === 0) {
    return {
      tonicSemitone: forcedTonic === 'auto' ? 0 : forcedTonic,
      histogram: new Array(12).fill(0),
      swaraSequence: [],
      results: [],
    }
  }

  const candidateTonics =
    forcedTonic === 'auto' ? Array.from({ length: 12 }, (_, i) => i) : [forcedTonic]

  // Compute lower-octave bass drone anchor & final resting cadence pitch classes for auto-tonic disambiguation
  const sortedMidis = midiEvents.map((e) => e.midi).sort((a, b) => a - b)
  const medianMidi = sortedMidis[Math.floor(sortedMidis.length / 2)] ?? 60
  const bassPcWeights = new Array<number>(12).fill(0)
  let totalBass = 0
  for (const ev of midiEvents) {
    if (ev.midi <= medianMidi - 2) {
      const pc = ((ev.midi % 12) + 12) % 12
      bassPcWeights[pc] += ev.weight ?? 1
      totalBass += ev.weight ?? 1
    }
  }
  const tailEvents = midiEvents.slice(-Math.min(12, midiEvents.length))
  const tailPcCounts = new Array<number>(12).fill(0)
  for (const ev of tailEvents) {
    const pc = ((ev.midi % 12) + 12) % 12
    tailPcCounts[pc] += 1
  }

  let bestTonic = candidateTonics[0]
  let bestTopScore = -1
  let bestHistogram = new Array(12).fill(0)
  let bestSeq: SwaraCode[] = []
  let bestResults: RagaMatchResult[] = []

  for (const tonic of candidateTonics) {
    const rawCounts = new Array<number>(12).fill(0)
    const seq: SwaraCode[] = []
    let totalWeight = 0

    for (const ev of midiEvents) {
      const w = ev.weight ?? 1
      const { semitone, code } = midiToSwara(ev.midi, tonic)
      rawCounts[semitone] += w
      totalWeight += w
      seq.push(code)
    }

    const histogram = rawCounts.map((c) => (totalWeight > 0 ? c / totalWeight : 0))
    const stabilityMap = computeWindowStability(midiEvents, tonic)

    const coreIds = new Set(CORE_RAGAS.map((c) => c.id))
    const scored = RAGAS.map((r) => {
      const stab = stabilityMap.get(r.id) ?? 100
      return scoreRagaForHistogram(r, histogram, seq, stab)
    }).sort((a, b) => {
      // Rank primarily by full-duration tonal & Pakad confidence, with small long-term stability & core-raga tie-breakers
      const coreBonusA = coreIds.has(a.raga.id) ? 1.5 : 0
      const coreBonusB = coreIds.has(b.raga.id) ? 1.5 : 0
      const scoreA = a.confidence * 0.94 + a.longTermStability * 0.06 + coreBonusA
      const scoreB = b.confidence * 0.94 + b.longTermStability * 0.06 + coreBonusB
      return scoreB - scoreA
    })

    const topResult = scored[0]
    const bassAnchorScore = totalBass > 0 ? (bassPcWeights[tonic] / totalBass) * 22 : 0
    const cadenceAnchorScore = (tailPcCounts[tonic] / Math.max(1, tailEvents.length)) * 10
    const fifthPairBonus = Math.min(histogram[0], histogram[7]) * 42
    const maxNonTonic = Math.max(...histogram.slice(1))
    const weakTonicPenalty =
      histogram[0] < maxNonTonic * 0.4 ? (maxNonTonic - histogram[0]) * 55 : 0
    const saPaBonus =
      histogram[0] * 42 +
      histogram[7] * 14 +
      fifthPairBonus +
      bassAnchorScore +
      cadenceAnchorScore -
      weakTonicPenalty +
      (topResult ? topResult.pakadMatches * 3 + topResult.longTermStability * 0.06 : 0)
    const effectiveTop = (topResult?.confidence ?? 0) + saPaBonus

    if (effectiveTop > bestTopScore) {
      bestTopScore = effectiveTop
      bestTonic = tonic
      bestHistogram = histogram
      bestSeq = seq
      bestResults = scored
    }
  }

  return {
    tonicSemitone: bestTonic,
    histogram: bestHistogram,
    swaraSequence: bestSeq,
    results: bestResults,
  }
}

export interface TimedPitchFrame {
  timeSec: number
  midi: number
  frequency: number
  confidence: number
}

export function extractDetailedNoteReport(
  frames: TimedPitchFrame[],
  tonicSemitone: number,
  hopSec = 0.09,
): { segments: NoteSegment[]; swaraStats: SwaraUsageStat[] } {
  if (frames.length === 0) return { segments: [], swaraStats: [] }

  const segments: NoteSegment[] = []
  let current: {
    startSec: number
    endSec: number
    midi: number
    freqSum: number
    confSum: number
    count: number
  } | null = null

  const flush = () => {
    if (!current) return
    const { semitone, code } = midiToSwara(current.midi, tonicSemitone)
    const info = SWARA_TABLE[semitone]
    const dur = Math.max(hopSec, current.endSec - current.startSec)
    segments.push({
      id: segments.length + 1,
      startSec: current.startSec,
      endSec: current.startSec + dur,
      durationSec: dur,
      midi: current.midi,
      semitone,
      code,
      swaraName: info.name,
      variant: info.variant,
      westernNote: midiToNoteName(current.midi),
      frequencyHz: current.freqSum / current.count,
      confidence: current.confSum / current.count,
    })
  }

  for (const f of frames) {
    if (current && current.midi === f.midi && f.timeSec - current.endSec <= hopSec * 2.2) {
      current.endSec = f.timeSec + hopSec
      current.freqSum += f.frequency
      current.confSum += f.confidence
      current.count++
    } else {
      flush()
      current = {
        startSec: f.timeSec,
        endSec: f.timeSec + hopSec,
        midi: f.midi,
        freqSum: f.frequency,
        confSum: f.confidence,
        count: 1,
      }
    }
  }
  flush()

  // Aggregate per-Swara usage statistics across all segments
  const statMap = new Map<number, { totalSec: number; count: number; freqSum: number }>()
  let totalSecAll = 0

  for (const seg of segments) {
    totalSecAll += seg.durationSec
    const prev = statMap.get(seg.semitone) ?? { totalSec: 0, count: 0, freqSum: 0 }
    prev.totalSec += seg.durationSec
    prev.count += 1
    prev.freqSum += seg.frequencyHz
    statMap.set(seg.semitone, prev)
  }

  const swaraStats: SwaraUsageStat[] = Array.from(statMap.entries())
    .map(([semi, data]) => {
      const info = SWARA_TABLE[semi]
      return {
        semitone: semi,
        code: info.code,
        name: info.name,
        variant: info.variant,
        totalSec: data.totalSec,
        percentage: totalSecAll > 0 ? Math.round((data.totalSec / totalSecAll) * 100) : 0,
        frameCount: data.count,
        avgFreqHz: data.freqSum / data.count,
      }
    })
    .sort((a, b) => b.totalSec - a.totalSec)

  return { segments, swaraStats }
}
