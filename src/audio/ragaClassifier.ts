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

interface MelodicContourFeatures {
  ascBigrams: string[]
  descBigrams: string[]
  nyasWeights: number[]
  nyasSwaras: SwaraCode[]
}

function extractContourFeatures(
  midiEvents: Array<{ midi: number; weight?: number }>,
  tonic: number,
): MelodicContourFeatures {
  const ascBigrams: string[] = []
  const descBigrams: string[] = []
  const nyasRaw = new Array<number>(12).fill(0)
  let totalNyas = 0

  if (midiEvents.length === 0) {
    return { ascBigrams, descBigrams, nyasWeights: nyasRaw, nyasSwaras: [] }
  }

  // Group contiguous frames into sustained holds to isolate Nyas resting notes & skip 1-frame Meend glissandos
  const runs: Array<{ midi: number; semitone: number; code: SwaraCode; frames: number; weight: number }> = []
  for (const ev of midiEvents) {
    const { semitone, code } = midiToSwara(ev.midi, tonic)
    const w = ev.weight ?? 1
    const last = runs[runs.length - 1]
    if (last && last.semitone === semitone && Math.abs(last.midi - ev.midi) <= 1) {
      last.frames += 1
      last.weight += w
    } else {
      runs.push({ midi: ev.midi, semitone, code, frames: 1, weight: w })
    }
  }

  // Collapse isolated 1-frame passing tones between longer holds (Meend glide filtering)
  const cleanRuns = runs.filter((r, idx) => {
    if (r.frames >= 2 || runs.length < 5) return true
    const prev = runs[idx - 1]
    const next = runs[idx + 1]
    if (prev && next && prev.frames >= 2 && next.frames >= 2) {
      const semiDist = Math.abs(r.midi - prev.midi) + Math.abs(next.midi - r.midi)
      if (semiDist <= 3) return false
    }
    return true
  })

  for (let i = 0; i < cleanRuns.length; i++) {
    const cur = cleanRuns[i]
    if (cur.frames >= 2) {
      const restScore = cur.weight * (1 + Math.min(2, cur.frames * 0.2))
      nyasRaw[cur.semitone] += restScore
      totalNyas += restScore
    }
    if (i > 0) {
      const prev = cleanRuns[i - 1]
      if (prev.code !== cur.code) {
        if (cur.midi > prev.midi) ascBigrams.push(`${prev.code}${cur.code}`)
        else if (cur.midi < prev.midi) descBigrams.push(`${prev.code}${cur.code}`)
      }
    }
  }

  const nyasWeights = nyasRaw.map((v) => (totalNyas > 0 ? v / totalNyas : 0))
  const nyasSwaras = nyasWeights
    .map((w, s) => ({ w, code: SWARA_TABLE[s].code }))
    .filter((x) => x.w >= 0.08)
    .sort((a, b) => b.w - a.w)
    .slice(0, 3)
    .map((x) => x.code)

  return { ascBigrams, descBigrams, nyasWeights, nyasSwaras }
}

function buildDirectionalPairs(codes: SwaraCode[]): Set<string> {
  const pairs = new Set<string>()
  for (let i = 0; i < codes.length - 1; i++) {
    pairs.add(`${codes[i]}${codes[i + 1]}`)
  }
  return pairs
}

const MIXED_SWARA_PAIRS: ReadonlyArray<readonly [number, number]> = [
  [1, 2],
  [3, 4],
  [5, 6],
  [8, 9],
  [10, 11],
]

export interface SpectralTonicPrior {
  pcMel: number[]
  pcDrone: number[]
  yinYield?: number
}

function scoreRagaForHistogram(
  raga: RagaDefinition,
  histogram: number[],
  sequence: SwaraCode[],
  longTermStability = 100,
  contour?: MelodicContourFeatures,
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

  // 1. Scale fit (42 pts max, penalizing sustained varjit/forbidden swaras)
  const scaleScore = Math.max(0, inScaleWeight * 42 - offScaleWeight * 38)

  // 2. Coverage, Jati specificity & Mixed-Swara Parsimony (18 pts max)
  // Core swaras (>=3.2%, or >=4.5% for 8+ note mixed ragas) earn full credit so wide chromatic ragas don't win over noise glides
  const coreThresh = raga.swaras.length >= 8 ? 0.045 : 0.032
  let effectiveCovered = 0
  let missingEssential = 0
  for (const s of raga.swaras) {
    const w = histogram[s] || 0
    if (w >= coreThresh) effectiveCovered += 1
    else if (w >= 0.018) effectiveCovered += 0.35
    else missingEssential += 1
  }
  const matchedFraction = effectiveCovered / Math.max(1, raga.swaras.length)
  const supersetPenalty =
    raga.swaras.length >= 6 && missingEssential > 0 ? Math.min(14, missingEssential * 4.2) : 0
  // Mixed-swara parsimony: 8+ note mixed ragas claiming BOTH variants (e.g. Ga_ & Ga) must show genuine energy on the secondary variant
  let mixedPairPenalty = 0
  if (raga.swaras.length >= 8) {
    for (const [a, b] of MIXED_SWARA_PAIRS) {
      if (allowedSet.has(a) && allowedSet.has(b)) {
        const lo = Math.min(histogram[a] || 0, histogram[b] || 0)
        const hi = Math.max(histogram[a] || 0, histogram[b] || 0)
        if (lo < 0.042 || lo < hi * 0.22) mixedPairPenalty += 6.5
      }
    }
  }
  const audavNoisePenalty =
    raga.swaras.length <= 5 && offScaleWeight >= 0.08
      ? Math.min(18, offScaleWeight * 85)
      : 0
  const coverageScore = Math.max(
    0,
    matchedFraction * 18 - supersetPenalty - mixedPairPenalty - audavNoisePenalty,
  )

  // 3. Vadi, Samvadi & Nyas resting note prominence (17 pts max)
  const vadiSemi = SWARA_CODE_TO_SEMITONE[raga.vadi]
  const samvadiSemi = SWARA_CODE_TO_SEMITONE[raga.samvadi]
  const rawVadiW = histogram[vadiSemi] || 0
  const vadiWeight = vadiSemi === 0 ? Math.min(rawVadiW, 0.11) : rawVadiW
  const samvadiWeight = samvadiSemi === 0 ? Math.min(histogram[samvadiSemi] || 0, 0.08) : histogram[samvadiSemi] || 0
  const vadiNyas = contour ? contour.nyasWeights[vadiSemi] || 0 : 0
  const samvadiNyas = contour ? contour.nyasWeights[samvadiSemi] || 0 : 0
  const nyasBonus = Math.min(4, (vadiNyas * 10 + samvadiNyas * 6))
  const vadiHit = rawVadiW >= 0.08
  const vadiScore = Math.min(10, vadiWeight * 60) + Math.min(5, samvadiWeight * 40) + nyasBonus

  // 4. Directional Aaroh & Avroh syntax score (10 pts max)
  const aarohPairs = buildDirectionalPairs(raga.aaroh)
  const avrohPairs = buildDirectionalPairs(raga.avroh)
  let aarohMatchPct = 0
  let avrohMatchPct = 0
  let directionalScore = 0
  if (contour && (contour.ascBigrams.length > 0 || contour.descBigrams.length > 0)) {
    const ascHits = contour.ascBigrams.filter((p) => aarohPairs.has(p)).length
    const descHits = contour.descBigrams.filter((p) => avrohPairs.has(p)).length
    aarohMatchPct =
      contour.ascBigrams.length > 0 ? Math.round((ascHits / contour.ascBigrams.length) * 100) : 75
    avrohMatchPct =
      contour.descBigrams.length > 0 ? Math.round((descHits / contour.descBigrams.length) * 100) : 75
    directionalScore = Math.min(10, ((aarohMatchPct + avrohMatchPct) / 200) * 10)
  }

  // 5. Pakad 3-gram & 4-gram sequence matching (22 pts max)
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
      fourGramBonus += 5.5
    }
  }
  const pakadScore = Math.min(22, pakadMatches * 5.5 + fourGramBonus)

  const totalRaw = scaleScore + coverageScore + vadiScore + directionalScore + pakadScore
  const confidence = Math.max(5, Math.min(99, Math.round(totalRaw)))

  const reasons: string[] = []
  reasons.push(
    `${presentSwaras.length}/${raga.swaras.length} raga swaras matched (${Math.round(inScaleWeight * 100)}% tonal fit)`,
  )
  if (aarohMatchPct > 0 || avrohMatchPct > 0) {
    reasons.push(`Contour grammar: Aaroh ${aarohMatchPct}% · Avroh ${avrohMatchPct}%`)
  }
  if (vadiHit) {
    reasons.push(`Strong weight on Vadi (${SWARA_TABLE[vadiSemi].shortLabel}) & Samvadi (${SWARA_TABLE[samvadiSemi].shortLabel})`)
  }
  if (contour && contour.nyasSwaras.length > 0) {
    reasons.push(
      `Sustained Nyas resting notes: ${contour.nyasSwaras.map((c) => SWARA_TABLE[SWARA_CODE_TO_SEMITONE[c]].shortLabel).join(', ')}`,
    )
  }
  if (pakadMatches > 0) {
    reasons.push(`Detected ${pakadMatches} signature Pakad motif${pakadMatches > 1 ? 's' : ''}`)
  }
  if (longTermStability >= 70) {
    reasons.push(`Consistent match across ${longTermStability}% of sustained song windows`)
  }
  if (unexpectedSwaras.length > 0) {
    reasons.push(`Passing / non-scale touches: ${unexpectedSwaras.map((c) => SWARA_TABLE[SWARA_CODE_TO_SEMITONE[c]].shortLabel).join(', ')}`)
  }

  return {
    raga,
    confidence,
    longTermStability,
    aarohMatch: aarohMatchPct || undefined,
    avrohMatch: avrohMatchPct || undefined,
    nyasSwaras: contour?.nyasSwaras.length ? contour.nyasSwaras : undefined,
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
  spectralPrior?: SpectralTonicPrior | null,
): {
  tonicSemitone: number
  histogram: number[]
  swaraSequence: SwaraCode[]
  results: RagaMatchResult[]
} {
  if (midiEvents.length === 0 && !spectralPrior) {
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

  // Adaptive blend weight: trust YIN strongly when voiced yield is clean; blend HPSS chroma on dense polyphonic ensembles
  const yinYield = spectralPrior?.yinYield ?? 0.65
  const specWeight = spectralPrior
    ? midiEvents.length < 15
      ? 0.85
      : Math.max(0.18, Math.min(0.56, 0.66 - yinYield * 0.68))
    : 0

  const coreIds = new Set(CORE_RAGAS.map((c) => c.id))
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

    const yinHist = rawCounts.map((c) => (totalWeight > 0 ? c / totalWeight : 0))
    const histogram =
      spectralPrior && specWeight > 0
        ? Array.from({ length: 12 }, (_, s) => {
            const pc = (tonic + s) % 12
            return yinHist[s] * (1 - specWeight) + (spectralPrior.pcMel[pc] ?? 0) * specWeight
          })
        : yinHist

    const contour = extractContourFeatures(midiEvents, tonic)
    const stabilityMap = computeWindowStability(midiEvents, tonic)

    const scored = RAGAS.map((r) => {
      const stab = stabilityMap.get(r.id) ?? 100
      return scoreRagaForHistogram(r, histogram, seq, stab, contour)
    }).sort((a, b) => {
      // Rank primarily by full-duration tonal & Pakad confidence, with modest long-term stability & canonical-raga tie-breakers
      const coreBonusA = coreIds.has(a.raga.id) ? 2.8 : 0
      const coreBonusB = coreIds.has(b.raga.id) ? 2.8 : 0
      const scoreA = a.confidence * 0.94 + a.longTermStability * 0.06 + coreBonusA
      const scoreB = b.confidence * 0.94 + b.longTermStability * 0.06 + coreBonusB
      return scoreB - scoreA
    })

    const topResult = scored[0]
    const topSupportsPa = !topResult || topResult.raga.swaras.includes(7)
    const bassAnchorScore = totalBass > 0 ? (bassPcWeights[tonic] / totalBass) * 18 : 0
    const cadenceAnchorScore = (tailPcCounts[tonic] / Math.max(1, tailEvents.length)) * 10

    // Persistent Tanpura/Chikari spectral drone anchor (recovers true Sa on ensembles & prevents Yaman C->B Bhairavi shift)
    const droneSa = spectralPrior ? spectralPrior.pcDrone[tonic] ?? 0 : 0
    const dronePa = spectralPrior ? spectralPrior.pcDrone[(tonic + 7) % 12] ?? 0 : 0
    const droneMa = spectralPrior ? spectralPrior.pcDrone[(tonic + 5) % 12] ?? 0 : 0
    const droneAnchorScore = spectralPrior
      ? droneSa * 56 +
        (topSupportsPa
          ? Math.min(droneSa, dronePa) * 24 + dronePa * 8
          : Math.min(droneSa, droneMa) * 34 + droneMa * 14)
      : 0

    // Symmetric Sa-Pa (Pa-permitted) vs Sa-Ma (Pa-omitted, e.g. Malkauns/Sohini/Marwa) harmonic anchoring
    const anchorPairBonus = topSupportsPa
      ? histogram[7] * 12 + Math.min(histogram[0], histogram[7]) * 34
      : histogram[5] * 12 + Math.min(histogram[0], histogram[5]) * 36

    const maxNonTonic = Math.max(...histogram.slice(1))
    // Protect dominant pitch class from being displaced by a weak lower leading tone (e.g. Mandra Ni in Yaman)
    const isWeakTonic = histogram[0] < maxNonTonic * 0.42 && droneSa < 0.16
    const weakTonicPenalty = isWeakTonic ? (maxNonTonic - histogram[0]) * 68 : 0
    // Award Pakad disambiguation credit only when tonic Sa is genuinely supported (blocks shifted modal false positives like Yaman C->B Bhairavi)
    const boundedPakadBonus = !isWeakTonic && topResult ? Math.min(18, topResult.pakadMatches * 2.6) : 0

    const saPaBonus =
      histogram[0] * 46 +
      anchorPairBonus +
      bassAnchorScore +
      cadenceAnchorScore +
      droneAnchorScore -
      weakTonicPenalty +
      boundedPakadBonus +
      (topResult ? topResult.longTermStability * 0.06 : 0)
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
