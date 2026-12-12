import type { DrumPiece, InstrumentMeta, ScaleMode } from '../types/studio'

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const

export const INSTRUMENTS: InstrumentMeta[] = [
  { id: 'piano', name: 'Grand Piano', shortName: 'Piano', family: 'Keyboard', accent: '#C86428' },
  { id: 'violin', name: 'Baroque Violin', shortName: 'Violin', family: 'Strings', accent: '#9E6B4B' },
  { id: 'harp', name: 'Concert Harp', shortName: 'Harp', family: 'Plucked', accent: '#2B7A6B' },
  { id: 'guitar', name: 'Acoustic Guitar', shortName: 'Guitar', family: 'Fretted', accent: '#B55B38' },
  { id: 'flute', name: 'Silver Flute', shortName: 'Flute', family: 'Woodwind', accent: '#2D6B8E' },
  { id: 'saxophone', name: 'Alto Saxophone', shortName: 'Saxophone', family: 'Brass Reed', accent: '#C48A2B' },
  { id: 'harmonium', name: 'Reed Harmonium', shortName: 'Harmonium', family: 'Free Reed', accent: '#A64B2A' },
  { id: 'drums', name: 'Acoustic Drum Kit', shortName: 'Drums', family: 'Percussion', accent: '#8D3B56' },
]

export const SCALE_INTERVALS: Record<ScaleMode, number[]> = {
  chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  'pentatonic-major': [0, 2, 4, 7, 9],
  'pentatonic-minor': [0, 3, 5, 7, 10],
  'raga-yaman': [0, 2, 4, 6, 7, 9, 11],
  'raga-bhairav': [0, 1, 4, 5, 7, 8, 11],
}

export const SCALE_LABELS: Record<ScaleMode, string> = {
  chromatic: 'Chromatic (All 12)',
  major: 'Bilawal / Major',
  minor: 'Asavari / Minor',
  'pentatonic-major': 'Bhupali (Major Pent.)',
  'pentatonic-minor': 'Malkauns / Minor Pent.',
  'raga-yaman': 'Raag Yaman (Kalyan)',
  'raga-bhairav': 'Raag Bhairav',
}

export function midiToFrequency(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

export function frequencyToMidiFloat(freq: number): number {
  return 69 + 12 * Math.log2(freq / 440)
}

export function midiToNoteName(midi: number): string {
  const rounded = Math.round(midi)
  const note = NOTE_NAMES[((rounded % 12) + 12) % 12]
  const octave = Math.floor(rounded / 12) - 1
  return `${note}${octave}`
}

export function quantizeMidiToScale(
  midiFloat: number,
  scale: ScaleMode,
  rootNote: number,
  customIntervals?: number[],
): number {
  const rounded = Math.round(midiFloat)
  if (scale === 'chromatic' && !customIntervals) return rounded

  const intervals = customIntervals && customIntervals.length > 0 ? customIntervals : SCALE_INTERVALS[scale]
  let bestMidi = rounded
  let minDistance = Infinity

  for (let candidate = rounded - 3; candidate <= rounded + 3; candidate++) {
    const pitchClass = (((candidate - rootNote) % 12) + 12) % 12
    if (intervals.includes(pitchClass)) {
      const dist = Math.abs(candidate - midiFloat)
      if (dist < minDistance) {
        minDistance = dist
        bestMidi = candidate
      }
    }
  }
  return bestMidi
}

export function getScaleHarmonyMidi(
  baseMidi: number,
  intervalSteps: number,
  scale: ScaleMode,
  rootNote: number,
  customIntervals?: number[],
): number {
  if (scale === 'chromatic' && !customIntervals) {
    return baseMidi + (intervalSteps === 2 ? 4 : 7)
  }
  const intervals = customIntervals && customIntervals.length > 0 ? customIntervals : SCALE_INTERVALS[scale]
  const basePitchClass = (((baseMidi - rootNote) % 12) + 12) % 12
  let idx = intervals.indexOf(basePitchClass)
  if (idx === -1) {
    const q = quantizeMidiToScale(baseMidi, scale, rootNote, intervals)
    idx = intervals.indexOf((((q - rootNote) % 12) + 12) % 12)
    if (idx === -1) idx = 0
  }
  const targetIdx = idx + intervalSteps
  const octaveShift = Math.floor(targetIdx / intervals.length)
  const wrappedIdx = ((targetIdx % intervals.length) + intervals.length) % intervals.length
  const baseOctaveStart = baseMidi - basePitchClass
  return baseOctaveStart + intervals[wrappedIdx] + octaveShift * 12
}

export const KEYBOARD_NOTE_MAP: Record<string, { offset: number; label: string }> = {
  KeyA: { offset: 0, label: 'A' },
  KeyW: { offset: 1, label: 'W' },
  KeyS: { offset: 2, label: 'S' },
  KeyE: { offset: 3, label: 'E' },
  KeyD: { offset: 4, label: 'D' },
  KeyF: { offset: 5, label: 'F' },
  KeyT: { offset: 6, label: 'T' },
  KeyG: { offset: 7, label: 'G' },
  KeyY: { offset: 8, label: 'Y' },
  KeyH: { offset: 9, label: 'H' },
  KeyU: { offset: 10, label: 'U' },
  KeyJ: { offset: 11, label: 'J' },
  KeyK: { offset: 12, label: 'K' },
  KeyO: { offset: 13, label: 'O' },
  KeyL: { offset: 14, label: 'L' },
  KeyP: { offset: 15, label: 'P' },
  Semicolon: { offset: 16, label: ';' },
  Quote: { offset: 17, label: "'" },
}

export const KEYBOARD_DRUM_MAP: Record<string, { piece: DrumPiece; label: string; keyLabel: string }> = {
  Space: { piece: 'kick', label: 'Kick Drum', keyLabel: 'SPACE' },
  KeyB: { piece: 'kick', label: 'Kick Drum', keyLabel: 'B' },
  KeyS: { piece: 'snare', label: 'Snare Drum', keyLabel: 'S' },
  KeyJ: { piece: 'snare', label: 'Snare Drum', keyLabel: 'J' },
  KeyH: { piece: 'hihat-closed', label: 'Closed Hi-Hat', keyLabel: 'H' },
  KeyF: { piece: 'hihat-closed', label: 'Closed Hi-Hat', keyLabel: 'F' },
  KeyO: { piece: 'hihat-open', label: 'Open Hi-Hat', keyLabel: 'O' },
  KeyT: { piece: 'tom-high', label: 'High Tom', keyLabel: 'T' },
  KeyY: { piece: 'tom-mid', label: 'Mid Tom', keyLabel: 'Y' },
  KeyU: { piece: 'tom-floor', label: 'Floor Tom', keyLabel: 'U' },
  KeyC: { piece: 'crash', label: 'Crash Cymbal', keyLabel: 'C' },
  KeyR: { piece: 'ride', label: 'Ride Cymbal', keyLabel: 'R' },
}
