import { useMemo, useState } from 'react'
import { Disc3, Heart, Mic2, Music2, Play, Search, Users } from 'lucide-react'
import {
  ALL_MUSIC_CATEGORIES,
  CLASSICAL_MUSICIANS,
  CURATED_RECORDINGS,
} from '../data/classicalLibrary'
import { ALL_THAATS, RAGAS } from '../data/ragas'
import type { MusicCategory, RagaDefinition, ThaatName } from '../types/raga'
import { SwaraGlyph } from './SwaraNotation'

interface RagaExplorerViewProps {
  favoriteIds: Set<string>
  onSelectRaga: (raga: RagaDefinition) => void
  onPlayRecording?: (audioUrl: string) => void
}

export function RagaExplorerView({ favoriteIds, onSelectRaga, onPlayRecording }: RagaExplorerViewProps) {
  const [directoryTab, setDirectoryTab] = useState<'ragas' | 'masters' | 'recordings'>('ragas')
  const [query, setQuery] = useState('')
  const [selectedThaat, setSelectedThaat] = useState<ThaatName | 'all'>('all')
  const [filterSaved, setFilterSaved] = useState(false)
  const [disciplineFilter, setDisciplineFilter] = useState<'all' | 'vocalist' | 'instrumentalist'>('all')
  const [selectedCategory, setSelectedCategory] = useState<MusicCategory | 'all'>('all')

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

  const filteredMusicians = useMemo(() => {
    const q = query.trim().toLowerCase()
    return CLASSICAL_MUSICIANS.filter((m) => {
      if (disciplineFilter !== 'all' && m.discipline !== disciplineFilter) return false
      if (!q) return true
      return (
        m.name.toLowerCase().includes(q) ||
        m.gharana.toLowerCase().includes(q) ||
        m.instrumentOrVoice.toLowerCase().includes(q) ||
        m.notableWorks.some((w) => w.toLowerCase().includes(q)) ||
        m.signatureRagas.some((id) => id.includes(q))
      )
    })
  }, [query, disciplineFilter])

  const filteredRecordings = useMemo(() => {
    const q = query.trim().toLowerCase()
    return CURATED_RECORDINGS.filter((rec) => {
      if (selectedCategory !== 'all' && rec.category !== selectedCategory) return false
      if (!q) return true
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.artist.toLowerCase().includes(q) ||
        rec.category.toLowerCase().includes(q) ||
        rec.associatedRagaLabel.toLowerCase().includes(q)
      )
    })
  }, [query, selectedCategory])

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[var(--accent)]">
            All 10 Hindustani Thaats · {RAGAS.length} Ragas · {CLASSICAL_MUSICIANS.length} Masters
          </span>
          <h2 className="font-serif-editorial text-3xl text-[var(--ink)]">
            {directoryTab === 'ragas'
              ? 'Raga Atlas'
              : directoryTab === 'masters'
                ? 'Indian Classical Masters'
                : 'Classical Music & Reference Library'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                directoryTab === 'ragas'
                  ? 'Search raga, thaat, time…'
                  : directoryTab === 'masters'
                    ? 'Search maestro, gharana, raga…'
                    : 'Search song, artist, category…'
              }
              className="w-56 rounded-full border border-[var(--border)] bg-[var(--surface)] pl-9 pr-3.5 py-2 text-xs text-[var(--ink)] placeholder:text-[var(--ink-muted)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>

          {directoryTab === 'ragas' && (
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
          )}
        </div>
      </div>

      {/* Sub-view Switcher: Ragas | Classical Musicians | Recordings Library */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setDirectoryTab('ragas')}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
            directoryTab === 'ragas'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Music2 className="h-3.5 w-3.5" />
          100 Ragas Directory
        </button>
        <button
          type="button"
          onClick={() => setDirectoryTab('masters')}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
            directoryTab === 'masters'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Users className="h-3.5 w-3.5" />
          Classical Masters ({CLASSICAL_MUSICIANS.length})
        </button>
        <button
          type="button"
          onClick={() => setDirectoryTab('recordings')}
          className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
            directoryTab === 'recordings'
              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
          }`}
        >
          <Disc3 className="h-3.5 w-3.5" />
          Archive &amp; Categories ({CURATED_RECORDINGS.length})
        </button>
      </div>

      {directoryTab === 'ragas' && (
        <>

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
        </>
      )}

      {directoryTab === 'masters' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: `All Masters (${CLASSICAL_MUSICIANS.length})` },
                {
                  id: 'vocalist',
                  label: `Vocalists (${CLASSICAL_MUSICIANS.filter((m) => m.discipline === 'vocalist').length})`,
                },
                {
                  id: 'instrumentalist',
                  label: `Instrumentalists (${CLASSICAL_MUSICIANS.filter((m) => m.discipline === 'instrumentalist').length})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDisciplineFilter(opt.id)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  disciplineFilter === opt.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredMusicians.map((m) => (
              <div
                key={m.id}
                className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-soft)] border border-[var(--border)] px-2.5 py-0.5 text-[10px] font-mono-tech text-[var(--ink)]">
                      {m.discipline === 'vocalist' ? <Mic2 className="h-3 w-3 text-[var(--accent)]" /> : <Music2 className="h-3 w-3 text-[var(--accent)]" />}
                      {m.instrumentOrVoice}
                    </span>
                    <span className="text-[10px] font-mono-tech text-[var(--ink-muted)]">{m.era}</span>
                  </div>

                  <div>
                    <h3 className="font-serif-editorial text-2xl text-[var(--ink)] leading-tight">{m.name}</h3>
                    <p className="text-[11px] font-mono-tech text-[var(--accent)] mt-0.5">{m.gharana}</p>
                  </div>

                  <p className="text-xs text-[var(--ink-muted)] leading-relaxed">{m.summary}</p>

                  <div className="pt-1">
                    <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)] block mb-1">
                      Documented Works
                    </span>
                    <p className="text-[11px] text-[var(--ink)] leading-snug">{m.notableWorks.join(' · ')}</p>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap gap-1.5">
                  {m.signatureRagas.map((ragaId) => {
                    const rObj = RAGAS.find((r) => r.id === ragaId)
                    if (!rObj) return null
                    return (
                      <button
                        key={ragaId}
                        type="button"
                        onClick={() => onSelectRaga(rObj)}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
                      >
                        {rObj.name.replace('Raag ', '')}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {directoryTab === 'recordings' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                selectedCategory === 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              All 10 Categories ({CURATED_RECORDINGS.length})
            </button>
            {ALL_MUSIC_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  selectedCategory === cat
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="grid gap-3.5 md:grid-cols-2">
            {filteredRecordings.map((rec) => {
              const targetRaga = rec.associatedRagaId ? RAGAS.find((r) => r.id === rec.associatedRagaId) : null
              return (
                <div
                  key={rec.id}
                  className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-mono-tech font-semibold text-[var(--accent)]">
                        {rec.category}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-mono-tech ${
                          rec.verifiedStatus === 'multi-treatment'
                            ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                            : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink-muted)]'
                        }`}
                      >
                        {rec.verifiedStatus === 'verified-archive'
                          ? 'Playable Verified Archive'
                          : rec.verifiedStatus === 'multi-treatment'
                            ? 'Needs Verification'
                            : 'Documented Reference'}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-serif-editorial text-2xl text-[var(--ink)] leading-snug">{rec.title}</h3>
                      <p className="text-xs font-medium text-[var(--ink)] mt-0.5">{rec.artist}</p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {rec.instrumentOrVoice}
                        {rec.taal ? ` · Taal: ${rec.taal}` : ''}
                        {rec.durationLabel ? ` · ${rec.durationLabel}` : ''}
                      </p>
                    </div>

                    <div className="rounded-2xl bg-[var(--surface-soft)]/70 border border-[var(--border)] px-3 py-2 text-xs space-y-1">
                      <p className="font-medium text-[var(--ink)]">{rec.associatedRagaLabel}</p>
                      {rec.swaraReference && <p className="text-[11px] text-[var(--ink-muted)]">{rec.swaraReference}</p>}
                      {rec.comparativeNote && <p className="text-[11px] text-[var(--ink-muted)] italic">{rec.comparativeNote}</p>}
                      <p className="text-[10px] font-mono-tech text-[var(--ink-muted)]">Source: {rec.source}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
                    {rec.audioUrl && onPlayRecording && (
                      <button
                        type="button"
                        onClick={() => onPlayRecording(rec.audioUrl!)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer"
                      >
                        <Play className="h-3 w-3" />
                        Play &amp; Analyze Audio
                      </button>
                    )}
                    {targetRaga && (
                      <button
                        type="button"
                        onClick={() => onSelectRaga(targetRaga)}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                      >
                        View {targetRaga.name}
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
