import { useState } from 'react'
import { ArrowLeft, Clock, Disc3, Heart, Play, Sparkles, Users, Volume2 } from 'lucide-react'
import { swaraAudio } from '../audio/swaraAudioEngine'
import {
  getMusiciansForRaga,
  getRecordingsForRaga,
  getSimilarAndComplementaryRagas,
} from '../data/classicalLibrary'
import { SWARA_TABLE, WESTERN_ROOTS } from '../data/ragas'
import type { RagaDefinition, SwaraCode } from '../types/raga'
import { variantBadgeStyle } from '../data/swaraUtils'
import { SwaraGlyph, SwaraNotationLegend } from './SwaraNotation'

interface RagaDetailPanelProps {
  raga: RagaDefinition
  tonicSemitone: number
  onBack?: () => void
  onSelectRaga?: (raga: RagaDefinition) => void
  onPlayRecording?: (audioUrl: string) => void
  isFavorite?: boolean
  onToggleFavorite?: () => void
}

export function RagaDetailPanel({
  raga,
  tonicSemitone,
  onBack,
  onSelectRaga,
  onPlayRecording,
  isFavorite,
  onToggleFavorite,
}: RagaDetailPanelProps) {
  const [activeSeq, setActiveSeq] = useState<'aaroh' | 'avroh' | 'pakad' | null>(null)
  const [activeStepIdx, setActiveStepIdx] = useState<number | null>(null)

  const handlePlaySeq = (kind: 'aaroh' | 'avroh' | 'pakad', codes: SwaraCode[]) => {
    setActiveSeq(kind)
    swaraAudio.playSwaraSequence(codes, tonicSemitone, kind === 'avroh', (idx) => {
      setActiveStepIdx(idx)
      if (idx === null) setActiveSeq(null)
    })
  }

  const getSwaraInfo = (code: SwaraCode) => SWARA_TABLE.find((s) => s.code === code) ?? SWARA_TABLE[0]

  const vadiInfo = getSwaraInfo(raga.vadi)
  const samvadiInfo = getSwaraInfo(raga.samvadi)
  const masters = getMusiciansForRaga(raga.id)
  const documentedRecs = getRecordingsForRaga(raga.id)
  const related = getSimilarAndComplementaryRagas(raga)

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </button>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-mono-tech font-medium"
                style={{ backgroundColor: `${raga.accent}1f`, color: raga.accent }}
              >
                {raga.thaat}
              </span>
              <span className="text-[11px] font-mono-tech text-[var(--ink-muted)]">{raga.jati}</span>
            </div>
            <h2 className="font-serif-editorial text-3xl sm:text-4xl font-normal tracking-tight text-[var(--ink)]">
              {raga.name}
            </h2>
            <p className="text-sm text-[var(--ink-muted)] max-w-2xl leading-relaxed">{raga.summary}</p>
          </div>

          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              aria-label={isFavorite ? 'Remove from saved ragas' : 'Save raga'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                isFavorite
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              {isFavorite ? 'Saved' : 'Save'}
            </button>
          )}
        </div>

        {/* Key Metadata Grid */}
        <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-[var(--surface-soft)] p-3.5">
            <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
              Vadi (King)
            </span>
            <p className="mt-1 text-base font-semibold text-[var(--ink)]">
              <SwaraGlyph code={raga.vadi} showFullWord /> · {vadiInfo.name}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--surface-soft)] p-3.5">
            <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
              Samvadi (Queen)
            </span>
            <p className="mt-1 text-base font-semibold text-[var(--ink)]">
              <SwaraGlyph code={raga.samvadi} showFullWord /> · {samvadiInfo.name}
            </p>
          </div>
          <div className="rounded-2xl bg-[var(--surface-soft)] p-3.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
              <Clock className="h-3 w-3" /> Time
            </span>
            <p className="mt-1 text-xs font-medium text-[var(--ink)] leading-snug">{raga.timeLabel}</p>
          </div>
          <div className="rounded-2xl bg-[var(--surface-soft)] p-3.5">
            <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
              <Sparkles className="h-3 w-3" /> Rasa / Mood
            </span>
            <p className="mt-1 text-xs font-medium text-[var(--ink)] leading-snug">{raga.rasa}</p>
          </div>
        </div>
      </div>

      {/* Interactive Aaroh, Avroh & Pakad with Komal / Tivra notation */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[var(--ink)]">Melodic Structure &amp; Audio Preview</h3>
            <p className="text-xs text-[var(--ink-muted)]">
              Tap any Swara pill or press Listen (Tonic Sa = {WESTERN_ROOTS[tonicSemitone]})
            </p>
          </div>
          <SwaraNotationLegend />
        </div>

        {(
          [
            { key: 'aaroh', label: 'Aaroh (Ascent)', codes: raga.aaroh },
            { key: 'avroh', label: 'Avroh (Descent)', codes: raga.avroh },
            { key: 'pakad', label: 'Pakad (Signature Phrase)', codes: raga.pakad },
          ] as const
        ).map((row) => (
          <div
            key={row.key}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/60 p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="space-y-2">
              <span className="text-[11px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
                {row.label}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {row.codes.map((code, i) => {
                  const isPlaying = activeSeq === row.key && activeStepIdx === i
                  const info = getSwaraInfo(code)
                  const isUpperSa =
                    code === 'S' &&
                    ((row.key === 'aaroh' && i === row.codes.length - 1) ||
                      (row.key === 'avroh' && i === 0))
                  return (
                    <button
                      key={`${row.key}-${i}`}
                      type="button"
                      title={info.name}
                      onClick={() => swaraAudio.playSwara(code, tonicSemitone, isUpperSa ? 1 : 0, 0.55)}
                      className={`h-9 min-w-9 rounded-lg border px-2 text-xs transition cursor-pointer flex items-center justify-center ${
                        isPlaying
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-white scale-105 shadow-sm'
                          : `${variantBadgeStyle(info.variant)} hover:border-[var(--accent)]`
                      }`}
                    >
                      <SwaraGlyph code={code} octave={isUpperSa ? 'taar' : 'madhya'} showFullWord />
                    </button>
                  )
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handlePlaySeq(row.key, row.codes)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
            >
              {activeSeq === row.key ? <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" /> : <Play className="h-3.5 w-3.5" />}
              {activeSeq === row.key ? 'Playing…' : 'Listen'}
            </button>
          </div>
        ))}
      </div>

      {/* Characteristics + Recommended Songs */}
      <div className="grid gap-5 md:grid-cols-2">
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <h3 className="text-sm font-semibold text-[var(--ink)] mb-3">Defining Characteristics</h3>
          <ul className="space-y-2.5 text-sm text-[var(--ink-muted)] leading-relaxed">
            {raga.characteristics.map((c, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
                <span>{c}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-semibold text-[var(--ink)]">Songs &amp; Compositions in {raga.name}</h3>
            <Disc3 className="h-4 w-4 text-[var(--accent)]" />
          </div>
          <div className="space-y-2.5">
            {raga.songs.map((song, i) => (
              <div
                key={i}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/60 p-3 flex items-start justify-between gap-3"
              >
                <div>
                  <p className="text-sm font-semibold text-[var(--ink)] leading-snug">{song.title}</p>
                  <p className="text-xs text-[var(--ink-muted)] mt-0.5">{song.artist}</p>
                  <p className="text-[11px] text-[var(--ink-muted)]/85 mt-1">{song.note}</p>
                </div>
                <span className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[10px] font-mono-tech text-[var(--ink-muted)]">
                  {song.style}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Classical Masters, Archive Recordings & Recommendation Engine */}
      {(masters.length > 0 || documentedRecs.length > 0) && (
        <div className="grid gap-5 md:grid-cols-2">
          {masters.length > 0 && (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--ink)]">
                  Classical Masters Associated with {raga.name}
                </h3>
                <Users className="h-4 w-4 text-[var(--accent)]" />
              </div>
              <div className="space-y-2">
                {masters.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 px-3.5 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--ink)]">{m.name}</span>
                      <span className="text-[10px] font-mono-tech text-[var(--accent)]">{m.gharana}</span>
                    </div>
                    <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">{m.instrumentOrVoice}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {documentedRecs.length > 0 && (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[var(--ink)]">Documented Reference Recordings</h3>
                <Disc3 className="h-4 w-4 text-[var(--accent)]" />
              </div>
              <div className="space-y-2">
                {documentedRecs.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--ink)] truncate">{rec.title}</p>
                      <p className="text-[11px] text-[var(--ink-muted)] truncate">
                        {rec.artist} · {rec.category}
                      </p>
                    </div>
                    {rec.audioUrl && onPlayRecording && (
                      <button
                        type="button"
                        onClick={() => onPlayRecording(rec.audioUrl!)}
                        className="shrink-0 inline-flex items-center gap-1 rounded-full bg-[var(--accent)] px-2.5 py-1 text-[10px] font-semibold text-white cursor-pointer"
                      >
                        <Play className="h-2.5 w-2.5" /> Play
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {onSelectRaga && (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
              Similar Swara &amp; Thaat Neighbors
            </span>
            <div className="flex flex-wrap gap-1.5">
              {related.sameThaatOrScale.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectRaga(rel)}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                >
                  {rel.name} ({rel.thaat.replace(' Thaat', '')})
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
              Traditional Time &amp; Mood Pairings
            </span>
            <div className="flex flex-wrap gap-1.5">
              {related.samePraharOrMood.map((rel) => (
                <button
                  key={rel.id}
                  type="button"
                  onClick={() => onSelectRaga(rel)}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                >
                  {rel.name} · {rel.timeLabel.split('(')[0].trim()}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
