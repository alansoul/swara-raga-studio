export type InstrumentId =
  | 'piano'
  | 'violin'
  | 'harp'
  | 'guitar'
  | 'flute'
  | 'saxophone'
  | 'harmonium'
  | 'drums'

export type DrumPiece =
  | 'kick'
  | 'snare'
  | 'hihat-closed'
  | 'hihat-open'
  | 'tom-high'
  | 'tom-mid'
  | 'tom-floor'
  | 'crash'
  | 'ride'

export type ScaleMode =
  | 'chromatic'
  | 'major'
  | 'minor'
  | 'pentatonic-major'
  | 'pentatonic-minor'
  | 'raga-yaman'
  | 'raga-bhairav'

export type VocalFollowRole = 'off' | 'lead' | 'harmony-3rd' | 'harmony-5th' | 'bass' | 'rhythm'

export interface InstrumentMeta {
  id: InstrumentId
  name: string
  shortName: string
  family: string
  accent: string
}

export interface VocalTelemetry {
  active: boolean
  isDemo: boolean
  isSinging: boolean
  rawFrequency: number | null
  smoothedFrequency: number | null
  midi: number | null
  quantizedMidi: number | null
  noteName: string
  cents: number
  rms: number
  confidence: number
  onsetDetected: boolean
  history: Array<{ time: number; midi: number | null; rms: number }>
}

export interface VocalTrackerSettings {
  sensitivity: number
  scale: ScaleMode
  rootNote: number
  autoQuantize: boolean
  customIntervals?: number[]
  followRoles: Record<InstrumentId, VocalFollowRole>
}
