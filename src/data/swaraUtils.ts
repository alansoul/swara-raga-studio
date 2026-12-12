import { SWARA_CODE_TO_SEMITONE, SWARA_TABLE } from './ragas'
import type { SwaraCode, SwaraVariant } from '../types/raga'

export function getSwaraMeta(code: SwaraCode) {
  const idx = SWARA_CODE_TO_SEMITONE[code]
  return SWARA_TABLE[idx]
}

export function variantBadgeStyle(variant: SwaraVariant): string {
  switch (variant) {
    case 'komal':
      return 'border-amber-500/45 bg-amber-500/10 text-amber-700 dark:text-amber-300'
    case 'tivra':
      return 'border-indigo-500/45 bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
    case 'achal':
      return 'border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
    default:
      return 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]'
  }
}

export function variantLabel(variant: SwaraVariant): string {
  switch (variant) {
    case 'komal':
      return 'Komal (♭)'
    case 'tivra':
      return 'Tivra (♯)'
    case 'achal':
      return 'Achal'
    default:
      return 'Shuddha'
  }
}
