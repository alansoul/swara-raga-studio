import { useState } from 'react'
import { Volume2, Waves } from 'lucide-react'
import { swaraAudio } from '../audio/swaraAudioEngine'
import { RAGAS, SWARA_TABLE, WESTERN_ROOTS } from '../data/ragas'
import type { RagaDefinition, SwaraCode } from '../types/raga'

interface LearnSwarasViewProps {
  tonicSemitone: number
  onChangeTonic: (semi: number) => void
  tanpuraOn: boolean
  onToggleTanpura: () => void
  onSelectRaga: (raga: RagaDefinition) => void
}

export function LearnSwarasView({
  tonicSemitone,
  onChangeTonic,
  tanpuraOn,
  onToggleTanpura,
  onSelectRaga,
}: LearnSwarasViewProps) {
  const [activeSwara, setActiveSwara] = useState<SwaraCode | null>('S')

  const selectedInfo = SWARA_TABLE.find((s) => s.code === activeSwara) ?? SWARA_TABLE[0]
  const ragasWithSwara = RAGAS.filter((r) => r.swaras.includes(selectedInfo.semitone))

  const handleTapSwara = (code: SwaraCode) => {
    setActiveSwara(code)
    swaraAudio.playSwara(code, tonicSemitone, 0, 0.7)
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[var(--accent)]">
              Interactive Ear Training
            </span>
            <h2 className="font-serif-editorial text-3xl text-[var(--ink)] mt-0.5">
              The 12 Swaras of Indian Classical Music
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-1">
              Tap any Swara to hear its exact pitch relative to your Tanpura tonic (Sa).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2 text-xs">
              <span className="text-[var(--ink-muted)]">Sa Pitch:</span>
              <select
                aria-label="Select Sa Pitch"
                value={tonicSemitone}
                onChange={(e) => onChangeTonic(Number(e.target.value))}
                className="bg-transparent font-mono-tech font-semibold text-[var(--ink)] focus:outline-none cursor-pointer"
              >
                {WESTERN_ROOTS.map((r, idx) => (
                  <option key={r} value={idx}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={onToggleTanpura}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition cursor-pointer ${
                tanpuraOn
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-sm'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink)] hover:border-[var(--accent)]'
              }`}
            >
              <Waves className="h-3.5 w-3.5" />
              Tanpura Drone: {tanpuraOn ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>

        {/* 12 Interactive Swara Tiles */}
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
          {SWARA_TABLE.map((sw) => {
            const isSelected = activeSwara === sw.code
            const isNatural = ['S', 'R', 'G', 'M', 'P', 'D', 'N'].includes(sw.code)
            return (
              <button
                key={sw.code}
                type="button"
                onClick={() => handleTapSwara(sw.code)}
                className={`rounded-2xl border p-3.5 text-left transition cursor-pointer flex flex-col justify-between min-h-[90px] ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-sm'
                    : isNatural
                      ? 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60'
                      : 'border-[var(--border)] bg-[var(--surface-soft)]/70 hover:border-[var(--accent)]/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-tech text-lg font-bold text-[var(--ink)]">{sw.code}</span>
                  <Volume2 className={`h-3.5 w-3.5 ${isSelected ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`} />
                </div>
                <div className="mt-2">
                  <span className="text-xs font-semibold text-[var(--ink)] block">{sw.shortLabel}</span>
                  <span className="text-[10px] font-mono-tech text-[var(--ink-muted)]">{sw.westernRel}</span>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Selected Swara Explanation + Ragas that use it */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
              Swara Spotlight
            </span>
            <h3 className="font-serif-editorial text-2xl text-[var(--ink)]">
              {selectedInfo.name} · Western {selectedInfo.westernRel}
            </h3>
          </div>
          <span className="text-xs font-mono-tech text-[var(--ink-muted)]">
            Used in {ragasWithSwara.length} of {RAGAS.length} catalog Ragas
          </span>
        </div>

        <p className="text-sm text-[var(--ink-muted)] leading-relaxed">{selectedInfo.description}</p>

        <div className="flex flex-wrap gap-2 pt-1">
          {ragasWithSwara.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectRaga(r)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
            >
              {r.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
