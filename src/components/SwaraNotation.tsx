import { getSwaraMeta } from '../data/swaraUtils'
import type { SwaraCode } from '../types/raga'

/**
 * Renders a Swara using authentic Bhatkhande Hindustani notation:
 * - Komal (r, g, d, n): underline bar beneath the Swara (e.g. Re̲, Ga̲, Dha̲, Ni̲)
 * - Tivra (m): vertical tick/bar above Ma (e.g. Maˈ)
 * - Optional octave dot below (Mandra) or above (Taar)
 */
export function SwaraGlyph({
  code,
  octave,
  showFullWord = false,
}: {
  code: SwaraCode
  octave?: 'mandra' | 'madhya' | 'taar'
  showFullWord?: boolean
}) {
  const meta = getSwaraMeta(code)
  const text = showFullWord ? meta.baseName : meta.baseName

  return (
    <span className="relative inline-flex flex-col items-center justify-center leading-none">
      {octave === 'taar' && (
        <span className="text-[8px] leading-none mb-0.5" aria-hidden="true">
          •
        </span>
      )}
      {meta.variant === 'tivra' && (
        <span className="h-1.5 w-[1.5px] bg-current rounded-full mb-0.5" aria-hidden="true" />
      )}
      <span
        className={`font-mono-tech font-semibold ${
          meta.variant === 'komal' ? 'border-b-[2px] border-current pb-[1px]' : ''
        }`}
      >
        {text}
      </span>
      {octave === 'mandra' && (
        <span className="text-[8px] leading-none mt-0.5" aria-hidden="true">
          •
        </span>
      )}
    </span>
  )
}

export function SwaraNotationLegend() {
  return (
    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-muted)]">
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-5 items-center rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 font-mono-tech font-semibold text-[var(--ink)]">
          Ga
        </span>
        Shuddha (Natural)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-5 items-center rounded border border-amber-500/45 bg-amber-500/10 px-1.5 font-mono-tech font-semibold text-amber-700 dark:text-amber-300">
          <span className="border-b-2 border-current leading-none">Ga</span>
        </span>
        Komal (Flat — underlined)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-5 items-center rounded border border-indigo-500/45 bg-indigo-500/12 px-1.5 font-mono-tech font-semibold text-indigo-700 dark:text-indigo-300">
          <span className="relative inline-flex flex-col items-center leading-none">
            <span className="h-1 w-[1.5px] bg-current mb-[1px]" />
            <span>Ma</span>
          </span>
        </span>
        Tivra (Sharp — tick above)
      </span>
    </div>
  )
}
