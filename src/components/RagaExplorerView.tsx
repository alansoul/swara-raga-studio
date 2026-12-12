import { useMemo, useState } from 'react'
import { Heart, Search } from 'lucide-react'
import { ALL_THAATS, RAGAS } from '../data/ragas'
import type { RagaDefinition, ThaatName } from '../types/raga'
import { SwaraGlyph } from './SwaraNotation'

interface RagaExplorerViewProps {
  favoriteIds: Set<string>
  onSelectRaga: (raga: RagaDefinition) => void
}

export function RagaExplorerView({ favoriteIds, onSelectRaga }: RagaExplorerViewProps) {
  const [query, setQuery] = useState('')
  const [selectedThaat, setSelectedThaat] = useState<ThaatName | 'all'>('all')
  const [filterSaved, setFilterSaved] = useState(false)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return RAGAS.filter((r) => {
      if (filterSaved && !favoriteIds.has(r.id)) return false
      if (selectedThaat !== 'all' && r.thaat !== selectedThaat) return false
      if (!q) return true
      return (
        r.name.toLowerCase().includes(q) ||
        r.thaat.toLowerCase().includes(q) ||
        r.rasa.toLowerCase().includes(q) ||
        r.timeLabel.toLowerCase().includes(q)
      )
    })
  }, [query, selectedThaat, filterSaved, favoriteIds])

  const activeThaatInfo = ALL_THAATS.find((t) => t.name === selectedThaat)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[var(--accent)]">
            All 10 Hindustani Thaats · {RAGAS.length} Ragas
          </span>
          <h2 className="font-serif-editorial text-3xl text-[var(--ink)]">Raga Atlas</h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search raga, thaat, time…"
              className="w-56 rounded-full border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3.5 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={() => setFilterSaved((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
              filterSaved
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${filterSaved ? 'fill-current' : ''}`} />
            Saved ({favoriteIds.size})
          </button>
        </div>
      </div>

      {/* 10 Thaats Filter Pills */}
      <div className="space-y-2">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedThaat('all')}
            className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
              selectedThaat === 'all'
                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
            }`}
          >
            All 10 Thaats ({RAGAS.length})
          </button>
          {ALL_THAATS.map((t) => {
            const count = RAGAS.filter((r) => r.thaat === t.name).length
            const active = selectedThaat === t.name
            return (
              <button
                key={t.name}
                type="button"
                onClick={() => setSelectedThaat(t.name)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {t.name.replace(' Thaat', '')} ({count})
              </button>
            )
          })}
        </div>

        {activeThaatInfo && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong className="text-[var(--ink)]">{activeThaatInfo.name}:</strong>{' '}
              <span className="text-[var(--ink-muted)]">{activeThaatInfo.description}</span>
            </span>
            <span className="font-mono-tech text-[var(--accent)] font-semibold">{activeThaatInfo.signature}</span>
          </div>
        )}
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((raga) => (
          <button
            key={raga.id}
            type="button"
            onClick={() => onSelectRaga(raga)}
            className="group text-left rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 transition hover:-translate-y-0.5 hover:border-[var(--accent)] cursor-pointer flex flex-col justify-between gap-3"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-mono-tech font-semibold"
                  style={{ backgroundColor: `${raga.accent}1a`, color: raga.accent }}
                >
                  {raga.thaat}
                </span>
                {favoriteIds.has(raga.id) && (
                  <Heart className="h-3.5 w-3.5 text-[var(--accent)] fill-current" />
                )}
              </div>

              <h3 className="font-serif-editorial text-2xl text-[var(--ink)] mt-2.5 group-hover:text-[var(--accent)] transition">
                {raga.name}
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-1 line-clamp-2 leading-relaxed">
                {raga.summary}
              </p>
            </div>

            <div className="pt-3 border-t border-[var(--border)] flex items-center justify-between text-[11px] font-mono-tech text-[var(--ink-muted)]">
              <span className="inline-flex items-center gap-1">
                Vadi: <SwaraGlyph code={raga.vadi} showFullWord />
              </span>
              <span className="truncate max-w-[165px]">{raga.timeLabel.split('(')[0].trim()}</span>
            </div>
          </button>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--ink-muted)]">
          No Ragas match your filter. Clear search or Thaat filter to view all {RAGAS.length} Ragas.
        </div>
      )}
    </div>
  )
}
