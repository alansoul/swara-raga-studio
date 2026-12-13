export type SwaraCode = 'S' | 'r' | 'R' | 'g' | 'G' | 'M' | 'm' | 'P' | 'd' | 'D' | 'n' | 'N'

export type SwaraVariant = 'shuddha' | 'komal' | 'tivra' | 'achal'

export type MoodTag =
  | 'peaceful'
  | 'romantic'
  | 'melancholic'
  | 'energetic'
  | 'devotional'
  | 'meditative'

export type PraharWindow =
  | 'dawn'
  | 'morning'
  | 'late-morning'
  | 'afternoon'
  | 'twilight'
  | 'evening'
  | 'night'
  | 'midnight'

export type ThaatName =
  | 'Bilawal Thaat'
  | 'Kalyan Thaat'
  | 'Khamaj Thaat'
  | 'Bhairav Thaat'
  | 'Kafi Thaat'
  | 'Asavari Thaat'
  | 'Todi Thaat'
  | 'Bhairavi Thaat'
  | 'Poorvi Thaat'
  | 'Marwa Thaat'

export interface SwaraInfo {
  semitone: number
  code: SwaraCode
  baseName: string // Sa, Re, Ga, Ma, Pa, Dha, Ni
  name: string
  shortLabel: string
  variant: SwaraVariant
  westernRel: string
  description: string
}

export interface SongRecommendation {
  title: string
  artist: string
  style: 'Classical Bandish' | 'Instrumental' | 'Film / Semi-Classical' | 'Devotional'
  note: string
}

export interface RagaDefinition {
  id: string
  name: string
  thaat: ThaatName
  jati: string
  swaras: number[] // semitone offsets 0..11 allowed in this raga
  aaroh: SwaraCode[]
  avroh: SwaraCode[]
  pakad: SwaraCode[]
  vadi: SwaraCode
  samvadi: SwaraCode
  timeLabel: string
  prahars: PraharWindow[]
  moods: MoodTag[]
  rasa: string
  summary: string
  characteristics: string[]
  songs: SongRecommendation[]
  accent: string
}

export interface RagaMatchResult {
  raga: RagaDefinition
  confidence: number // 0..100
  longTermStability: number // 0..100 consistency across sustained windows
  aarohMatch?: number // 0..100 ascending contour fit
  avrohMatch?: number // 0..100 descending contour fit
  nyasSwaras?: SwaraCode[] // prominent resting / sustained notes
  matchedSwaras: SwaraCode[]
  unexpectedSwaras: SwaraCode[]
  vadiHit: boolean
  pakadMatches: number
  reasons: string[]
}

export type MusicCategory =
  | 'Hindustani Classical Vocal'
  | 'Hindustani Instrumental'
  | 'Classical Bhajans'
  | 'Classical Bandish'
  | 'Dhrupad'
  | 'Khayal'
  | 'Thumri'
  | 'Tarana'
  | 'Dadra'
  | 'Classical Fusion'

export interface ClassicalMusician {
  id: string
  name: string
  discipline: 'vocalist' | 'instrumentalist'
  instrumentOrVoice: string
  gharana: string
  era: string
  signatureRagas: string[] // Raga IDs
  notableWorks: string[]
  summary: string
}

export interface CuratedRecordingEntry {
  id: string
  title: string
  artist: string
  musicianId?: string
  category: MusicCategory
  instrumentOrVoice: string
  associatedRagaId?: string
  associatedRagaLabel: string
  verifiedStatus: 'verified-archive' | 'documented-composition' | 'multi-treatment'
  taal?: string
  source: string
  durationLabel?: string
  swaraReference?: string
  audioUrl?: string
  comparativeNote?: string
}

export interface NoteSegment {
  id: number
  startSec: number
  endSec: number
  durationSec: number
  midi: number
  semitone: number
  code: SwaraCode
  swaraName: string
  variant: SwaraVariant
  westernNote: string
  frequencyHz: number
  confidence: number
}

export interface SwaraUsageStat {
  semitone: number
  code: SwaraCode
  name: string
  variant: SwaraVariant
  totalSec: number
  percentage: number
  frameCount: number
  avgFreqHz: number
}
