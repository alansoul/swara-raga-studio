import { RAGAS, SWARA_CODE_TO_SEMITONE, SWARA_TABLE } from '../data/ragas'
import type { RagaDefinition, RagaMatchResult, SwaraCode } from '../types/raga'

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
  histogram: number[], // 12-element normalized weights (sum ~ 1)
  sequence: SwaraCode[],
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
  // Bonus for pentatonic ragas when off-notes are absent and notes match tightly
  const specificityPenalty =
    raga.swaras.length <= 5 && unexpectedSwaras.length > 0 ? 12 : 0
  const coverageScore = Math.max(0, matchedFraction * 20 - specificityPenalty)

  // 3. Vadi & Samvadi prominence (17 pts max)
  const vadiSemi = SWARA_CODE_TO_SEMITONE[raga.vadi]
  const samvadiSemi = SWARA_CODE_TO_SEMITONE[raga.samvadi]
  const vadiWeight = histogram[vadiSemi] || 0
  const samvadiWeight = histogram[samvadiSemi] || 0
  const vadiHit = vadiWeight >= 0.08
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
  reasons.push(`${presentSwaras.length}/${raga.swaras.length} raga swaras matched (${Math.round(inScaleWeight * 100)}% tonal fit)`)
  if (vadiHit) {
    reasons.push(`Strong weight on Vadi (${raga.vadi}) & Samvadi (${raga.samvadi})`)
  }
  if (pakadMatches > 0) {
    reasons.push(`Detected ${pakadMatches} signature Pakad motif${pakadMatches > 1 ? 's' : ''}`)
  }
  if (unexpectedSwaras.length > 0) {
    reasons.push(`Non-scale chromatic touches: ${unexpectedSwaras.join(', ')}`)
  }

  return {
    raga,
    confidence,
    matchedSwaras: presentSwaras,
    unexpectedSwaras,
    vadiHit,
    pakadMatches,
    reasons,
  }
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
    const scored = RAGAS.map((r) => scoreRagaForHistogram(r, histogram, seq)).sort(
      (a, b) => b.confidence - a.confidence,
    )

    // In auto mode, reward tonics where Sa (0) and Pa (7) are well-represented and Pakad motifs hit strongly
    const topResult = scored[0]
    const saPaBonus = histogram[0] * 24 + histogram[7] * 12 + (topResult ? topResult.pakadMatches * 4 : 0)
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
