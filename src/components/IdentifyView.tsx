import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Disc3,
  FileAudio,
  ListMusic,
  Mic,
  MicOff,
  Sparkles,
  Upload,
} from 'lucide-react'
import {
  extractDetailedNoteReport,
  frequencyToNearestMidi,
  identifyRagasFromMidiEvents,
  midiToSwara,
  type TimedPitchFrame,
} from '../audio/ragaClassifier'
import { swaraAudio, type PitchObservation } from '../audio/swaraAudioEngine'
import { RAGAS, SWARA_TABLE, WESTERN_ROOTS } from '../data/ragas'
import type { RagaDefinition, SwaraCode } from '../types/raga'
import { variantBadgeStyle, variantLabel } from '../data/swaraUtils'
import { SwaraGlyph, SwaraNotationLegend } from './SwaraNotation'

interface IdentifyViewProps {
  tonicMode: number | 'auto'
  onChangeTonicMode: (val: number | 'auto') => void
  onSelectRaga: (raga: RagaDefinition, detectedTonic: number) => void
}

interface RealRagaTrack {
  id: string
  ragaId: string
  title: string
  performer: string
  instrument: string
  url: string
}

const REAL_RAGA_TRACKS: RealRagaTrack[] = [
  {
    id: 'yaman',
    ragaId: 'yaman',
    title: 'Raag Yaman — Sitar Exposition',
    performer: 'Wikimedia Commons Classical Sample',
    instrument: 'Sitar',
    url: '/audio/ragas/yaman.ogg',
  },
  {
    id: 'bhairavi',
    ragaId: 'bhairavi',
    title: 'Raag Bhairavi — Traditional Art Song (1931)',
    performer: 'Meerut Classical Vocal Archive',
    instrument: 'Vocal & Ensemble',
    url: '/audio/ragas/bhairavi.ogg',
  },
  {
    id: 'durga',
    ragaId: 'durga',
    title: 'Raag Durga — Concert Ensemble (1937)',
    performer: 'Uday Shankar & Ravi Shankar Archive',
    instrument: 'Sitar & Ensemble',
    url: '/audio/ragas/durga.ogg',
  },
  {
    id: 'sohini',
    ragaId: 'sohini',
    title: 'Raag Sohni — Historical Sitar Recital (1904)',
    performer: 'Ustad Imdad Khan',
    instrument: 'Sitar',
    url: '/audio/ragas/sohini.ogg',
  },
  {
    id: 'malkauns',
    ragaId: 'malkauns',
    title: 'Raag Malkauns — Bandish, Aaroh & Avroh',
    performer: 'NCERT Classical Music Archive',
    instrument: 'Vocal & Tanpura',
    url: '/audio/ragas/malkauns.ogg',
  },
]

function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = (sec % 60).toFixed(1).padStart(4, '0')
  return `${m}:${s}`
}

export function IdentifyView({
  tonicMode,
  onChangeTonicMode,
  onSelectRaga,
}: IdentifyViewProps) {
  const [listenMode, setListenMode] = useState<'idle' | 'mic' | 'track' | 'file'>('idle')
  const [activeTrack, setActiveTrack] = useState<RealRagaTrack | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [fileAudioUrl, setFileAudioUrl] = useState<string | null>(null)
  const [fileDurationSec, setFileDurationSec] = useState<number>(0)
  const [fileProgress, setFileProgress] = useState<number>(0)
  const [hopSec, setHopSec] = useState<number>(0.09)
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [liveFreq, setLiveFreq] = useState<number | null>(null)
  const [liveCents, setLiveCents] = useState<number>(0)
  const [liveSwara, setLiveSwara] = useState<SwaraCode | null>(null)
  const [liveRms, setLiveRms] = useState<number>(0)

  const [capturedFrames, setCapturedFrames] = useState<TimedPitchFrame[]>([])
  const [showRunners, setShowRunners] = useState<boolean>(false)
  const [showAllSegments, setShowAllSegments] = useState<boolean>(false)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const sessionStartRef = useRef<number>(0)
  const tonicModeRef = useRef(tonicMode)

  useEffect(() => {
    tonicModeRef.current = tonicMode
  }, [tonicMode])

  useEffect(() => {
    return () => {
      swaraAudio.stopListening()
      if (fileAudioUrl && fileAudioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(fileAudioUrl)
      }
    }
  }, [fileAudioUrl])

  const analysis = useMemo(() => {
    const midiEvents = capturedFrames.map((f) => ({ midi: f.midi, weight: f.confidence }))
    return identifyRagasFromMidiEvents(midiEvents, tonicMode)
  }, [capturedFrames, tonicMode])

  const detailedReport = useMemo(
    () => extractDetailedNoteReport(capturedFrames, analysis.tonicSemitone, hopSec),
    [capturedFrames, analysis.tonicSemitone, hopSec],
  )

  const handleObservation = (obs: PitchObservation) => {
    setLiveRms(obs.rms)
    if (!obs.frequency || obs.confidence < 0.68) {
      setLiveFreq(null)
      setLiveSwara(null)
      return
    }
    const { midi, cents } = frequencyToNearestMidi(obs.frequency)
    const activeTonic = tonicModeRef.current === 'auto' ? 0 : tonicModeRef.current
    const { code } = midiToSwara(midi, activeTonic)

    setLiveFreq(obs.frequency)
    setLiveCents(cents)
    setLiveSwara(code)

    const elapsedSec = Math.max(0, (performance.now() - sessionStartRef.current) / 1000)
    setCapturedFrames((prev) => [
      ...prev,
      { timeSec: elapsedSec, midi, frequency: obs.frequency!, confidence: obs.confidence },
    ])
  }

  const resetSessionData = () => {
    setCapturedFrames([])
    setShowRunners(false)
    setShowAllSegments(false)
    setFileDurationSec(0)
    setHopSec(0.08)
    sessionStartRef.current = performance.now()
  }

  const startMic = async () => {
    setErrorMsg(null)
    setFileName(null)
    setActiveTrack(null)
    if (fileAudioUrl && fileAudioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(fileAudioUrl)
    }
    setFileAudioUrl(null)
    resetSessionData()
    try {
      await swaraAudio.startMicListening(handleObservation)
      setListenMode('mic')
    } catch (err) {
      setListenMode('idle')
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone permission was denied. Upload an audio song or play a real Raga recording below.',
      )
    }
  }

  const playAndAnalyzeRealTrack = async (track: RealRagaTrack) => {
    swaraAudio.stopListening()
    setErrorMsg(null)
    if (fileAudioUrl && fileAudioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(fileAudioUrl)
    }
    setActiveTrack(track)
    setFileName(track.title)
    setFileAudioUrl(track.url)
    setFileProgress(6)
    setListenMode('track')
    resetSessionData()

    try {
      const { frames, durationSec, hopSec: usedHop } = await swaraAudio.analyzeAudioUrl(track.url, (pct) =>
        setFileProgress(pct),
      )
      setFileDurationSec(durationSec)
      setHopSec(usedHop)
      setCapturedFrames(frames)
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not analyze ${track.title}: ${err.message}`
          : `Could not analyze ${track.title}.`,
      )
    }
  }

  const stopAll = () => {
    swaraAudio.stopListening()
    setListenMode('idle')
    setLiveFreq(null)
    setLiveSwara(null)
    setLiveRms(0)
  }

  const handleFileUpload = async (file: File) => {
    stopAll()
    setErrorMsg(null)
    setActiveTrack(null)
    if (fileAudioUrl && fileAudioUrl.startsWith('blob:')) {
      URL.revokeObjectURL(fileAudioUrl)
    }
    const objUrl = URL.createObjectURL(file)
    setFileAudioUrl(objUrl)
    setFileName(file.name)
    setFileProgress(4)
    setListenMode('file')
    setCapturedFrames([])
    setShowRunners(false)
    setShowAllSegments(false)

    try {
      const { frames, durationSec, hopSec: usedHop } = await swaraAudio.analyzeAudioFile(file, (pct) =>
        setFileProgress(pct),
      )
      setFileDurationSec(durationSec)
      setHopSec(usedHop)
      if (frames.length === 0) {
        setErrorMsg(
          'No clear melodic pitch was detected in this file. Try a track with clearer vocals or melodic instrument.',
        )
      }
      setCapturedFrames(frames)
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Could not decode audio: ${err.message}. Please upload a valid MP3, WAV, M4A, OGG, or FLAC track.`
          : 'Could not decode this audio file. Please upload a valid MP3, WAV, M4A, OGG, or FLAC track.',
      )
    }
  }

  const dominantMatch = analysis.results[0]
  const runnerUps = analysis.results.slice(1, 4)
  const isListeningMic = listenMode === 'mic'

  const liveSwaraInfo = liveSwara ? SWARA_TABLE.find((s) => s.code === liveSwara) : null
  const totalAnalyzedSec =
    fileDurationSec > 0
      ? fileDurationSec
      : capturedFrames.length > 0
        ? capturedFrames[capturedFrames.length - 1].timeSec
        : 0

  const displayedSegments = showAllSegments
    ? detailedReport.segments
    : detailedReport.segments.slice(0, 24)

  const expectedTrackRaga = activeTrack ? RAGAS.find((r) => r.id === activeTrack.ragaId) : null

  return (
    <div className="space-y-6">
      {/* Main Listening & Upload Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <span className="text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[var(--accent)]">
              Long-Time Dominant Raga &amp; Note Extractor
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-4xl text-[var(--ink)] mt-1">
              Listen, Upload Song &amp; Extract Every Swara
            </h2>
          </div>

          <label className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-1.5 text-xs">
            <span className="text-[var(--ink-muted)] font-medium">Tonic (Sa):</span>
            <select
              aria-label="Select Tonic Sa"
              value={tonicMode}
              onChange={(e) => {
                const v = e.target.value
                onChangeTonicMode(v === 'auto' ? 'auto' : Number(v))
              }}
              className="bg-transparent font-mono-tech font-semibold text-[var(--ink)] focus:outline-none cursor-pointer"
            >
              <option value="auto">Auto-Detect</option>
              {WESTERN_ROOTS.map((r, idx) => (
                <option key={r} value={idx}>
                  {r}
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Center Listening Orb + Upload Dropzone */}
        <div className="grid gap-5 lg:grid-cols-[1fr_1fr] items-stretch">
          {/* Mic Listening Column */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-5 flex flex-col items-center justify-center text-center">
            <div className="relative flex items-center justify-center mb-4">
              {isListeningMic && (
                <span className="absolute h-28 w-28 rounded-full border-2 border-[var(--accent)] animate-pulse-ring" />
              )}
              <button
                type="button"
                onClick={isListeningMic ? stopAll : startMic}
                aria-label={isListeningMic ? 'Stop listening' : 'Listen with microphone'}
                className={`relative z-10 flex h-20 w-20 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${
                  isListeningMic
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_12px_36px_rgba(200,100,40,0.38)] scale-105'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] hover:scale-105'
                }`}
              >
                {isListeningMic ? <MicOff className="h-7 w-7" /> : <Mic className="h-7 w-7" />}
              </button>
            </div>

            {isListeningMic ? (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-center gap-2.5">
                  <span className="font-serif-editorial text-3xl text-[var(--accent)]">
                    {liveSwara ? <SwaraGlyph code={liveSwara} showFullWord /> : 'Listening…'}
                  </span>
                  {liveSwaraInfo && (
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-mono-tech ${variantBadgeStyle(liveSwaraInfo.variant)}`}>
                      {variantLabel(liveSwaraInfo.variant)}
                    </span>
                  )}
                </div>
                {liveFreq && (
                  <p className="text-xs font-mono-tech text-[var(--ink-muted)]">
                    {liveFreq.toFixed(1)} Hz ({liveCents >= 0 ? '+' : ''}
                    {liveCents}¢)
                  </p>
                )}
                <div className="mx-auto h-1 w-36 overflow-hidden rounded-full bg-[var(--surface)]">
                  <div
                    style={{ width: `${Math.min(100, Math.round(liveRms * 550))}%` }}
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-75"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-sm font-semibold text-[var(--ink)]">Live Microphone Listen</p>
                <p className="text-xs text-[var(--ink-muted)] max-w-xs">
                  Sing or play near your mic. Long-time tracking locks onto the single dominant Raga.
                </p>
              </div>
            )}
          </div>

          {/* Drag-and-Drop Audio File Upload + Active Real Track Player */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setIsDraggingFile(true)
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDraggingFile(false)
              const f = e.dataTransfer.files?.[0]
              if (f) void handleFileUpload(f)
            }}
            className={`rounded-2xl border-2 border-dashed p-5 flex flex-col items-center justify-center text-center transition ${
              isDraggingFile
                ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                : 'border-[var(--border)] bg-[var(--surface-soft)]/50 hover:border-[var(--accent)]/60'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".mp3,.wav,.m4a,.aac,.ogg,.flac,.webm,.mp4,audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void handleFileUpload(f)
                e.target.value = ''
              }}
            />

            <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface)] mb-3">
              {(listenMode === 'file' || listenMode === 'track') && fileName ? (
                <FileAudio className="h-5 w-5 text-[var(--accent)]" />
              ) : (
                <Upload className="h-5 w-5 text-[var(--accent)]" />
              )}
            </div>

            {(listenMode === 'file' || listenMode === 'track') && fileName ? (
              <div className="w-full space-y-2.5">
                <div>
                  <p className="text-xs font-semibold text-[var(--ink)] truncate px-2">{fileName}</p>
                  {activeTrack && (
                    <p className="text-[11px] text-[var(--ink-muted)]">
                      {activeTrack.performer} · {activeTrack.instrument}
                    </p>
                  )}
                </div>

                {fileProgress < 100 ? (
                  <div className="space-y-1">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                      <div
                        style={{ width: `${fileProgress}%` }}
                        className="h-full rounded-full bg-[var(--accent)] transition-all"
                      />
                    </div>
                    <p className="text-[11px] font-mono-tech text-[var(--ink-muted)]">
                      Extracting Swaras &amp; Notes… {fileProgress}%
                    </p>
                  </div>
                ) : (
                  <p className="text-[11px] font-mono-tech text-[var(--ink-muted)]">
                    Analyzed {totalAnalyzedSec.toFixed(1)}s · {detailedReport.segments.length} note segments
                  </p>
                )}

                {fileAudioUrl && (
                  <audio controls autoPlay src={fileAudioUrl} className="w-full h-8 mt-1" />
                )}

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                >
                  Upload Your Own Audio File
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <p className="text-sm font-semibold text-[var(--ink)]">Upload Audio Song</p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Drag &amp; drop or browse MP3, WAV, M4A, OGG, FLAC
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Select Audio File
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Real Classical Raga Recordings Library (Downloaded Real Audio) */}
        <div className="mt-5 pt-4 border-t border-[var(--border)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
              <Disc3 className="h-3.5 w-3.5 text-[var(--accent)]" />
              Real Classical Raga Recordings (Click to Play &amp; Extract Full Notes)
            </span>

            {capturedFrames.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopAll()
                  setCapturedFrames([])
                  setFileName(null)
                  setFileAudioUrl(null)
                  setActiveTrack(null)
                }}
                className="rounded-full border border-[var(--border)] px-3 py-1 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
              >
                Clear Analysis
              </button>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
            {REAL_RAGA_TRACKS.map((track) => {
              const active = activeTrack?.id === track.id
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => void playAndAnalyzeRealTrack(track)}
                  className={`rounded-2xl border p-3 text-left transition cursor-pointer flex flex-col justify-between gap-1 ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border)] bg-[var(--surface-soft)]/50 hover:border-[var(--accent)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-[var(--ink)] leading-tight">
                      {track.title.split('—')[0].trim()}
                    </span>
                    <Disc3 className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-[var(--accent)] animate-spin' : 'text-[var(--ink-muted)]'}`} />
                  </div>
                  <span className="text-[10px] text-[var(--ink-muted)] line-clamp-1">{track.instrument}</span>
                </button>
              )
            })}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Single Dominant Raga Card + Swara Histogram */}
      {capturedFrames.length > 0 && dominantMatch && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Dominant Single Raga Card */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                    <Sparkles className="h-3 w-3" /> Primary Raga Match (Long-Time Analysis)
                  </span>
                  <h3 className="font-serif-editorial text-3xl sm:text-4xl text-[var(--ink)] mt-0.5">
                    {dominantMatch.raga.name}
                  </h3>
                  <p className="text-xs text-[var(--ink-muted)]">
                    {dominantMatch.raga.thaat} · {dominantMatch.raga.timeLabel}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <span className="font-mono-tech text-3xl font-bold text-[var(--accent)]">
                    {dominantMatch.confidence}%
                  </span>
                  <p className="text-[10px] font-mono-tech text-[var(--ink-muted)]">
                    {dominantMatch.longTermStability}% STABILITY
                  </p>
                </div>
              </div>

              {expectedTrackRaga && (
                <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 px-3.5 py-2 text-xs">
                  <span className="font-semibold text-[var(--ink)]">Archive Tag:</span>{' '}
                  <span className="text-[var(--ink-muted)]">
                    {expectedTrackRaga.name} ({expectedTrackRaga.thaat}) — Vadi{' '}
                    <SwaraGlyph code={expectedTrackRaga.vadi} showFullWord />, Samvadi{' '}
                    <SwaraGlyph code={expectedTrackRaga.samvadi} showFullWord />
                  </span>
                </div>
              )}

              <ul className="mt-4 space-y-1.5 text-xs text-[var(--ink-muted)]">
                {dominantMatch.reasons.map((reason, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                    {reason}
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => onSelectRaga(expectedTrackRaga ?? dominantMatch.raga, analysis.tonicSemitone)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer"
              >
                Open Full {(expectedTrackRaga ?? dominantMatch.raga).name} Guide &amp; Songs
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              {runnerUps.length > 0 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowRunners((s) => !s)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono-tech text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                  >
                    {showRunners ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    {showRunners ? 'Hide close candidates' : 'Show close candidates (optional)'}
                  </button>

                  {showRunners && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {runnerUps.map((m) => (
                        <button
                          key={m.raga.id}
                          type="button"
                          onClick={() => onSelectRaga(m.raga, analysis.tonicSemitone)}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                        >
                          {m.raga.name.replace('Raag ', '')} ({m.confidence}%)
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 12-Swara Pitch Distribution Histogram */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
                  Tonic Sa = {WESTERN_ROOTS[analysis.tonicSemitone]}
                </span>
                <h3 className="text-base font-semibold text-[var(--ink)]">
                  12-Swara Energy Profile
                </h3>
              </div>
              <span className="text-xs font-mono-tech text-[var(--ink-muted)]">
                {capturedFrames.length} frames ({totalAnalyzedSec.toFixed(1)}s)
              </span>
            </div>

            <SwaraNotationLegend />

            <div className="space-y-1.5 pt-2">
              <div className="grid grid-cols-12 gap-1.5 items-end h-28">
                {SWARA_TABLE.map((sw, idx) => {
                  const weight = analysis.histogram[idx] || 0
                  const heightPct = Math.max(6, Math.min(100, Math.round(weight * 320)))
                  const isPresent = weight >= 0.025
                  const barColor =
                    !isPresent
                      ? 'bg-[var(--surface-soft)]'
                      : sw.variant === 'komal'
                        ? 'bg-amber-500'
                        : sw.variant === 'tivra'
                          ? 'bg-indigo-500'
                          : 'bg-[var(--accent)]'
                  return (
                    <div key={sw.code} className="flex flex-col items-center justify-end h-full">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-md transition-all duration-200 ${barColor}`}
                        title={`${sw.name}: ${Math.round(weight * 100)}%`}
                      />
                    </div>
                  )
                })}
              </div>
              <div className="grid grid-cols-12 gap-1.5 text-center text-[10px]">
                {SWARA_TABLE.map((sw) => (
                  <div key={sw.code} className="flex justify-center text-[var(--ink-muted)]">
                    <SwaraGlyph code={sw.code} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Detailed Notes Used in Audio File / Performance */}
      {detailedReport.segments.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.3fr]">
          {/* Per-Swara Usage Summary */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                  Swara Breakdown
                </span>
                <h3 className="text-base font-semibold text-[var(--ink)]">
                  Notes Used in Audio ({detailedReport.swaraStats.length} Swaras)
                </h3>
              </div>
              <ListMusic className="h-4 w-4 text-[var(--accent)]" />
            </div>

            <div className="space-y-2">
              {detailedReport.swaraStats.map((st) => (
                <button
                  key={st.code}
                  type="button"
                  onClick={() => swaraAudio.playSwara(st.code, analysis.tonicSemitone, 0, 0.55)}
                  className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-2.5 flex items-center justify-between gap-3 text-left hover:border-[var(--accent)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span
                      className={`h-8 min-w-8 rounded-lg border px-2 flex items-center justify-center text-xs ${variantBadgeStyle(st.variant)}`}
                    >
                      <SwaraGlyph code={st.code} showFullWord />
                    </span>
                    <div>
                      <p className="text-xs font-semibold text-[var(--ink)]">{st.name}</p>
                      <p className="text-[10px] font-mono-tech text-[var(--ink-muted)]">
                        {variantLabel(st.variant)} · ~{st.avgFreqHz.toFixed(1)} Hz
                      </p>
                    </div>
                  </div>
                  <div className="text-right font-mono-tech">
                    <span className="text-xs font-bold text-[var(--ink)]">{st.percentage}%</span>
                    <span className="block text-[10px] text-[var(--ink-muted)]">
                      {st.totalSec.toFixed(1)}s
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Timestamped Note-by-Note Sequence Log */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                  <Clock className="h-3 w-3" /> Timestamped Note Timeline
                </span>
                <h3 className="text-base font-semibold text-[var(--ink)]">
                  Detailed Extracted Notes ({detailedReport.segments.length} events)
                </h3>
              </div>

              {detailedReport.segments.length > 24 && (
                <button
                  type="button"
                  onClick={() => setShowAllSegments((s) => !s)}
                  className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-[11px] font-mono-tech text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                >
                  {showAllSegments ? 'Show Top 24' : `Show All ${detailedReport.segments.length}`}
                </button>
              )}
            </div>

            <div className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
              {displayedSegments.map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => swaraAudio.playSwara(seg.code, analysis.tonicSemitone, 0, 0.45)}
                  className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-soft)]/40 px-3 py-2 flex items-center justify-between gap-2 text-left hover:border-[var(--accent)] transition cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] font-mono-tech text-[var(--ink-muted)] w-24 shrink-0">
                      {formatTimestamp(seg.startSec)}–{formatTimestamp(seg.endSec)}
                    </span>
                    <span
                      className={`h-7 min-w-7 rounded-md border px-1.5 flex items-center justify-center text-xs ${variantBadgeStyle(seg.variant)}`}
                    >
                      <SwaraGlyph code={seg.code} showFullWord />
                    </span>
                    <span className="text-xs font-medium text-[var(--ink)]">{seg.swaraName}</span>
                  </div>

                  <div className="flex items-center gap-3 font-mono-tech text-[11px] text-[var(--ink-muted)] shrink-0">
                    <span>{seg.westernNote}</span>
                    <span>{seg.frequencyHz.toFixed(0)} Hz</span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
