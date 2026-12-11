import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Clock, Sparkles, SunMoon } from 'lucide-react'
import { MOOD_OPTIONS, PRAHAR_INFO, RAGAS, getCurrentPrahar } from '../data/ragas'
import type { MoodTag, PraharWindow, RagaDefinition } from '../types/raga'

interface MoodTimeViewProps {
  onSelectRaga: (raga: RagaDefinition) => void
}

function formatClock(d: Date) {
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function MoodTimeView({ onSelectRaga }: MoodTimeViewProps) {
  const [currentPrahar, setCurrentPrahar] = useState<PraharWindow>(() => getCurrentPrahar())
  const [nowTimeStr, setNowTimeStr] = useState<string>(() => formatClock(new Date()))
  const [selectedPrahar, setSelectedPrahar] = useState<PraharWindow | 'all'>(() => getCurrentPrahar())
  const [selectedMood, setSelectedMood] = useState<MoodTag | 'all'>('all')

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = new Date()
      setNowTimeStr(formatClock(now))
      setCurrentPrahar(getCurrentPrahar(now))
    }, 30_000)
    return () => clearInterval(id)
  }, [])

  const recommendations = useMemo(() => {
    return RAGAS.map((r) => {
      let score = 0
      const timeMatch = selectedPrahar === 'all' || r.prahars.includes(selectedPrahar)
      const moodMatch = selectedMood === 'all' || r.moods.includes(selectedMood)
      if (timeMatch) score += 2
      if (moodMatch) score += 2
      if (r.prahars.includes(currentPrahar)) score += 0.5
      return { raga: r, score, timeMatch, moodMatch }
    })
      .filter((item) => item.timeMatch && item.moodMatch)
      .sort((a, b) => b.score - a.score)
  }, [selectedPrahar, selectedMood, currentPrahar])

  const activePraharMeta = PRAHAR_INFO[currentPrahar]

  return (
    <div className="space-y-6">
      {/* Live Indian Classical Clock Banner */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[var(--accent)]">
              <SunMoon className="h-3.5 w-3.5" /> Prahar &amp; Rasa Engine
            </span>
            <h2 className="font-serif-editorial text-3xl text-[var(--ink)]">
              Curated for {activePraharMeta.label}
            </h2>
            <p className="text-xs text-[var(--ink-muted)]">{activePraharMeta.hint}</p>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2.5 text-right">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech text-[var(--ink-muted)]">
              <Clock className="h-3 w-3" /> Local Time
            </div>
            <div className="font-mono-tech text-lg font-semibold text-[var(--ink)]">{nowTimeStr}</div>
            <div className="text-[10px] font-mono-tech text-[var(--accent)]">{activePraharMeta.hours}</div>
          </div>
        </div>

        {/* Prahar Selector */}
        <div className="mt-5 space-y-2">
          <span className="text-[11px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
            Time of Day (Prahar)
          </span>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setSelectedPrahar('all')}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedPrahar === 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Any Time
            </button>
            {(Object.keys(PRAHAR_INFO) as PraharWindow[]).map((p) => {
              const isCurrent = p === currentPrahar
              const active = selectedPrahar === p
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setSelectedPrahar(p)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {PRAHAR_INFO[p].label.replace(' Prahar', '')}
                  {isCurrent ? ' • Now' : ''}
                </button>
              )
            })}
          </div>
        </div>

        {/* Mood Selector */}
        <div className="mt-5 space-y-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
            <Sparkles className="h-3 w-3" /> Your Current Mood
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
            <button
              type="button"
              onClick={() => setSelectedMood('all')}
              className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                selectedMood === 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border)] bg-[var(--surface-soft)]/50 hover:border-[var(--accent)]/60'
              }`}
            >
              <span className="text-xs font-semibold text-[var(--ink)] block">All Moods</span>
              <span className="text-[10px] text-[var(--ink-muted)]">Full range</span>
            </button>

            {MOOD_OPTIONS.map((m) => {
              const active = selectedMood === m.id
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMood(m.id)}
                  className={`rounded-2xl border p-3 text-left transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/60'
                  }`}
                >
                  <span className="text-xs font-semibold text-[var(--ink)] block">{m.label}</span>
                  <span className="text-[10px] text-[var(--ink-muted)] line-clamp-1">{m.subtitle}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Matching Ragas & Suggested Songs */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs text-[var(--ink-muted)] px-1">
          <span>
            Showing <strong className="text-[var(--ink)]">{recommendations.length}</strong> recommended Raga
            {recommendations.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {recommendations.map(({ raga }) => (
            <div
              key={raga.id}
              className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-mono-tech font-semibold"
                    style={{ backgroundColor: `${raga.accent}1a`, color: raga.accent }}
                  >
                    {raga.thaat}
                  </span>
                  <span className="text-[11px] font-mono-tech text-[var(--ink-muted)]">
                    {raga.timeLabel}
                  </span>
                </div>

                <h3 className="font-serif-editorial text-2xl text-[var(--ink)] mt-2">{raga.name}</h3>
                <p className="text-xs text-[var(--ink-muted)] mt-1 leading-relaxed">{raga.summary}</p>

                {raga.songs[0] && (
                  <div className="mt-3 rounded-2xl bg-[var(--surface-soft)] px-3.5 py-2.5 text-xs">
                    <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)] block">
                      Recommended Listening
                    </span>
                    <span className="font-semibold text-[var(--ink)]">{raga.songs[0].title}</span>{' '}
                    <span className="text-[var(--ink-muted)]">— {raga.songs[0].artist}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectRaga(raga)}
                className="inline-flex items-center justify-between rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
              >
                <span>Open Raga &amp; Hear Aaroh / Avroh</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>

        {recommendations.length === 0 && (
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-2">
            <p className="text-sm text-[var(--ink-muted)]">
              No single Raga matches that exact Time + Mood pair in the catalog.
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedPrahar('all')
                setSelectedMood('all')
              }}
              className="rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              Show All Ragas
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
