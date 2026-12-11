export type SwaraCode = 'S' | 'r' | 'R' | 'g' | 'G' | 'M' | 'm' | 'P' | 'd' | 'D' | 'n' | 'N'

export type MoodTag =
  | 'peaceful'
  | 'romantic'
  | 'melancholic'
  | 'energetic'
  | 'devotional'
  | 'meditative'

export type PraharWindow =
  | 'dawn' // 4 AM - 7 AM
  | 'morning' // 7 AM - 10 AM
  | 'late-morning' // 10 AM - 1 PM
  | 'afternoon' // 1 PM - 4 PM
  | 'twilight' // 4 PM - 7 PM
  | 'evening' // 7 PM - 10 PM
  | 'night' // 10 PM - 1 AM
  | 'midnight' // 1 AM - 4 AM

export interface SwaraInfo {
  semitone: number
  code: SwaraCode
  name: string
  shortLabel: string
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
  thaat: string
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
  matchedSwaras: SwaraCode[]
  unexpectedSwaras: SwaraCode[]
  vadiHit: boolean
  pakadMatches: number
  reasons: string[]
}

export interface SwaraEvent {
  time: number
  semitone: number
  code: SwaraCode
  frequency: number
  cents: number
  rms: number
}
