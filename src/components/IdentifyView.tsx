import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Disc3,
  FileAudio,
  ListMusic,
  Mic,
  MicOff,
  Pause,
  Play,
  Sparkles,
  Upload,
  Volume2,
} from 'lucide-react'
import {
  extractDetailedNoteReport,
  frequencyToNearestMidi,
  identifyRagasFromMidiEvents,
  midiToSwara,
  type TimedPitchFrame,
} from '../audio/ragaClassifier'
import { midiToNoteName } from '../audio/noteUtils'
import { swaraAudio, type PitchObservation } from '../audio/swaraAudioEngine'
import { RAGAS, SWARA_CODE_TO_SEMITONE, SWARA_TABLE, WESTERN_ROOTS } from '../data/ragas'
import type { RagaDefinition, SwaraCode } from '../types/raga'
import { variantBadgeStyle, variantLabel } from '../data/swaraUtils'
import { LiveWaveformCanvas } from './LiveWaveformCanvas'
import { SwaraGlyph, SwaraNotationLegend } from './SwaraNotation'

interface IdentifyViewProps {
  tonicMode: number | 'auto'
  onChangeTonicMode: (val: number | 'auto') => void
  onSelectRaga: (raga: RagaDefinition, detectedTonic: number) => void
  queuedAudioUrl?: string | null
  onClearQueuedAudio?: () => void
}

interface RealRagaTrack {
  id: string
  confirmedSourceRagaId?: string
  documentedTreatments?: Array<{ ragaId?: string; label: string; context: string }>
  sourceNote?: string
  title: string
  performer: string
  instrument: string
  url: string
}

const REAL_RAGA_TRACKS: RealRagaTrack[] = [
  {
    id: 'yaman',
    confirmedSourceRagaId: 'yaman',
    sourceNote: 'Wikimedia Commons recording explicitly titled as Sitar sample in Raag Yaman.',
    title: 'Raag Yaman — Sitar Exposition',
    performer: 'Wikimedia Commons Classical Archive',
    instrument: 'Sitar · Kalyan Thaat',
    url: '/audio/ragas/yaman.ogg',
  },
  {
    id: 'man-tarpat-malkauns',
    confirmedSourceRagaId: 'malkauns',
    documentedTreatments: [
      { ragaId: 'malkauns', label: 'Raag Malkauns', context: 'Classical bhajan composition by Naushad / Baiju Bawra' },
    ],
    title: 'Man Tarpat Hari — Famous Song',
    performer: 'Classical Bhajan Composition (Malkauns)',
    instrument: 'Famous Song · Vocal & Orchestra',
    url: '/audio/ragas/man-tarpat-malkauns.mp3',
  },
  {
    id: 'durga',
    confirmedSourceRagaId: 'durga',
    sourceNote: '1937 ensemble archive documented as Raag Durga.',
    title: 'Raag Durga — Concert Ensemble (1937)',
    performer: 'Uday Shankar & Ravi Shankar Archive',
    instrument: 'Sitar & Ensemble',
    url: '/audio/ragas/durga.ogg',
  },
  {
    id: 'payoji-yaman',
    documentedTreatments: [
      { ragaId: 'pahadi', label: 'Pahadi', context: 'Traditional bhajan rendition (Bhajani Taal)' },
      { ragaId: 'jhinjhoti', label: 'Jhinjhoti', context: 'Pt. D. V. Paluskar concert rendition' },
      { ragaId: 'yaman', label: 'Tivra Ma / Kalyan touch', context: 'Lata Mangeshkar 8-beat notation' },
      { ragaId: 'mand', label: 'Asa / Mand', context: 'Meera Brihat Padavali designation' },
    ],
    sourceNote: 'Untagged live Jamendo bhajan rendition — multiple raga treatments exist in tradition; this specific track needs verification.',
    title: 'Payoji Maine — Meera Bhajan Song',
    performer: 'Sujay Govindaraj (Multi-Treatment Bhajan)',
    instrument: 'Needs Verification · Vocal & Ensemble',
    url: '/audio/ragas/payoji-yaman.mp3',
  },
  {
    id: 'bhairavi',
    confirmedSourceRagaId: 'bhairavi',
    sourceNote: '1931 Meerut archive explicitly catalogued as Raag Bhairavi.',
    title: 'Raag Bhairavi — Traditional Art Song (1931)',
    performer: 'Meerut Classical Vocal Archive',
    instrument: 'Vocal & Ensemble',
    url: '/audio/ragas/bhairavi.ogg',
  },
  {
    id: 'darbari',
    confirmedSourceRagaId: 'darbari',
    sourceNote: 'Digitized archive of Pt. Krishnarao Shankar Pandit performing Raga Darbari.',
    title: 'Raag Darbari Kanada — Vocal Khayal',
    performer: 'Pt. Krishnarao Shankar Pandit',
    instrument: 'Famous Vocal · Asavari Thaat',
    url: '/audio/ragas/darbari.ogg',
  },
  {
    id: 'khamaj',
    confirmedSourceRagaId: 'khamaj',
    sourceNote: 'Digitized archive of Pt. Krishnarao Shankar Pandit performing Raga Khamaj.',
    title: 'Raag Khamaj — Classical Thumri Vocal',
    performer: 'Pt. Krishnarao Shankar Pandit',
    instrument: 'Famous Vocal · Khamaj Thaat',
    url: '/audio/ragas/khamaj.ogg',
  },
  {
    id: 'gaud-sarang',
    confirmedSourceRagaId: 'gaud-sarang',
    sourceNote: 'Digitized archive of Pt. Krishnarao Shankar Pandit performing Raga Gaud Sarang.',
    title: 'Raag Gaud Sarang — Afternoon Khayal',
    performer: 'Pt. Krishnarao Shankar Pandit',
    instrument: 'Famous Vocal · Kalyan Thaat',
    url: '/audio/ragas/gaud-sarang.ogg',
  },
  {
    id: 'sohini',
    confirmedSourceRagaId: 'sohini',
    sourceNote: '1904 Gramophone recording archived as Raag Sohini by Ustad Imdad Khan.',
    title: 'Raag Sohni — Historical Sitar Recital (1904)',
    performer: 'Ustad Imdad Khan',
    instrument: 'Sitar · Marwa Thaat',
    url: '/audio/ragas/sohini.ogg',
  },
  {
    id: 'malkauns',
    confirmedSourceRagaId: 'malkauns',
    sourceNote: 'NCERT music teaching archive demonstration of Raag Malkauns.',
    title: 'Raag Malkauns — Bandish, Aaroh & Avroh',
    performer: 'NCERT Classical Music Archive',
    instrument: 'Vocal & Tanpura',
    url: '/audio/ragas/malkauns.ogg',
  },
]

const TRACKS_PER_PAGE = 5

function formatTimestamp(sec: number): string {
  const m = Math.floor(sec / 60)
  const s = (sec % 60).toFixed(1).padStart(4, '0')
  return `${m}:${s}`
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec))
  const m = Math.floor(clamped / 60)
  const s = String(clamped % 60).padStart(2, '0')
  return `${m}:${s}`
}

export function IdentifyView({
  tonicMode,
  onChangeTonicMode,
  onSelectRaga,
  queuedAudioUrl,
  onClearQueuedAudio,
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
  const [showAllPhrases, setShowAllPhrases] = useState<boolean>(false)
  const [playbackSec, setPlaybackSec] = useState<number>(0)
  const [playbackDuration, setPlaybackDuration] = useState<number>(0)
  const [isPlayingBuffer, setIsPlayingBuffer] = useState<boolean>(false)
  const [trackPage, setTrackPage] = useState<number>(0)

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const phraseTimersRef = useRef<number[]>([])
  const sessionStartRef = useRef<number>(0)
  const tonicModeRef = useRef(tonicMode)
  const activeTonicRef = useRef<number>(0)
  const liveFramesRef = useRef<TimedPitchFrame[]>([])
  const lastFlushAtRef = useRef<number>(0)
  const lastValidMicAtRef = useRef<number>(0)

  const playQueuedRef = useRef<((track: RealRagaTrack) => Promise<void>) | null>(null)
  const onClearQueuedRef = useRef(onClearQueuedAudio)

  useEffect(() => {
    tonicModeRef.current = tonicMode
  }, [tonicMode])

  useEffect(() => {
    onClearQueuedRef.current = onClearQueuedAudio
  }, [onClearQueuedAudio])

  useEffect(() => {
    return () => {
      phraseTimersRef.current.forEach((id) => window.clearTimeout(id))
      swaraAudio.stopListening()
      swaraAudio.stopBuffer()
      if (fileAudioUrl && fileAudioUrl.startsWith('blob:')) {
        URL.revokeObjectURL(fileAudioUrl)
      }
    }
  }, [fileAudioUrl])

  useEffect(() => {
    if (listenMode !== 'track' && listenMode !== 'file') return
    const id = window.setInterval(() => {
      const st = swaraAudio.getBufferPlaybackState()
      if (st.duration > 0) {
        setPlaybackDuration(st.duration)
        setPlaybackSec(st.currentTime)
        setIsPlayingBuffer(st.isPlaying)
      }
    }, 80)
    return () => window.clearInterval(id)
  }, [listenMode])

  const analysis = useMemo(() => {
    const midiEvents = capturedFrames.map((f) => ({ midi: f.midi, weight: f.confidence }))
    return identifyRagasFromMidiEvents(midiEvents, tonicMode)
  }, [capturedFrames, tonicMode])

  useEffect(() => {
    activeTonicRef.current = analysis.tonicSemitone
  }, [analysis.tonicSemitone])

  const detailedReport = useMemo(
    () => extractDetailedNoteReport(capturedFrames, analysis.tonicSemitone, hopSec),
    [capturedFrames, analysis.tonicSemitone, hopSec],
  )

  const handleObservation = (obs: PitchObservation) => {
    setLiveRms(obs.rms)
    const now = performance.now()
    if (!obs.frequency || obs.confidence < 0.62) {
      // Hold display smoothly for 350ms over brief breath gaps so UI never flickers up and down
      if (now - lastValidMicAtRef.current > 350) {
        setLiveFreq(null)
        setLiveSwara(null)
      }
      return
    }
    lastValidMicAtRef.current = now
    const { midi, cents } = frequencyToNearestMidi(obs.frequency)
    const activeTonic = tonicModeRef.current === 'auto' ? activeTonicRef.current : tonicModeRef.current
    const { code } = midiToSwara(midi, activeTonic)

    // Instantaneous 60fps screen feedback for external audio
    setLiveFreq(obs.frequency)
    setLiveCents(cents)
    setLiveSwara(code)

    const elapsedSec = Math.max(0, (now - sessionStartRef.current) / 1000)
    liveFramesRef.current.push({
      timeSec: elapsedSec,
      midi,
      frequency: obs.frequency,
      confidence: obs.confidence,
    })

    // Throttle heavy 100-Raga classification state updates to 4x/sec (250ms) so live listening has zero lag
    if (now - lastFlushAtRef.current >= 250 || liveFramesRef.current.length <= 6) {
      lastFlushAtRef.current = now
      setCapturedFrames([...liveFramesRef.current])
    }
  }

  const resetSessionData = () => {
    phraseTimersRef.current.forEach((id) => window.clearTimeout(id))
    phraseTimersRef.current = []
    liveFramesRef.current = []
    lastFlushAtRef.current = 0
    setCapturedFrames([])
    setShowRunners(false)
    setShowAllSegments(false)
    setShowAllPhrases(false)
    setPlaybackSec(0)
    setPlaybackDuration(0)
    setIsPlayingBuffer(false)
    setFileDurationSec(0)
    setHopSec(0.08)
    sessionStartRef.current = performance.now()
  }

  const startMic = async () => {
    swaraAudio.stopBuffer()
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
    swaraAudio.stopBuffer()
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
      const { frames, durationSec, hopSec: usedHop } = await swaraAudio.analyzeAudioUrl(
        track.url,
        (pct) => setFileProgress(pct),
        (decodedBuf) => {
          setFileDurationSec(decodedBuf.duration)
          setPlaybackDuration(decodedBuf.duration)
          swaraAudio.loadBufferForPlayback(decodedBuf)
          swaraAudio.playBuffer(0)
          setIsPlayingBuffer(true)
        },
      )
      setFileDurationSec(durationSec)
      setHopSec(usedHop)
      setCapturedFrames(frames)
    } catch (err) {
      swaraAudio.stopBuffer()
      setListenMode('idle')
      setFileProgress(0)
      setFileAudioUrl(null)
      setFileName(null)
      setActiveTrack(null)
      setErrorMsg(
        err instanceof Error
          ? `Could not analyze ${track.title}: ${err.message}. Check that the server is running or upload an audio file directly.`
          : `Could not analyze ${track.title}.`,
      )
    }
  }

  useEffect(() => {
    playQueuedRef.current = playAndAnalyzeRealTrack
  })

  useEffect(() => {
    if (!queuedAudioUrl) return
    const idx = REAL_RAGA_TRACKS.findIndex((t) => t.url === queuedAudioUrl)
    const timer = window.setTimeout(() => {
      if (idx !== -1) {
        setTrackPage(Math.floor(idx / TRACKS_PER_PAGE))
        void playQueuedRef.current?.(REAL_RAGA_TRACKS[idx])
      }
      onClearQueuedRef.current?.()
    }, 0)
    return () => window.clearTimeout(timer)
  }, [queuedAudioUrl])

  const stopAll = () => {
    swaraAudio.stopListening()
    swaraAudio.stopBuffer()
    setIsPlayingBuffer(false)
    if (liveFramesRef.current.length > capturedFrames.length) {
      setCapturedFrames([...liveFramesRef.current])
    }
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
    resetSessionData()

    try {
      const { frames, durationSec, hopSec: usedHop } = await swaraAudio.analyzeAudioFile(
        file,
        (pct) => setFileProgress(pct),
        (decodedBuf) => {
          setFileDurationSec(decodedBuf.duration)
          setPlaybackDuration(decodedBuf.duration)
          swaraAudio.loadBufferForPlayback(decodedBuf)
          swaraAudio.playBuffer(0)
          setIsPlayingBuffer(true)
        },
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
      setListenMode('idle')
      setFileProgress(0)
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

  const confirmedSourceRaga =
    activeTrack?.confirmedSourceRagaId
      ? RAGAS.find((r) => r.id === activeTrack.confirmedSourceRagaId) ?? null
      : null
  const predictionMatchesSource =
    confirmedSourceRaga !== null && dominantMatch?.raga.id === confirmedSourceRaga.id
  const needsRagaVerification = !confirmedSourceRaga || !predictionMatchesSource

  const learnablePhrases = useMemo(() => {
    const sustained = detailedReport.segments.filter((s) => s.durationSec >= 0.14)
    const source = sustained.length >= 6 ? sustained : detailedReport.segments
    const compacted: typeof source = []
    for (const seg of source) {
      const prev = compacted[compacted.length - 1]
      if (!prev || prev.code !== seg.code || prev.midi !== seg.midi) {
        compacted.push(seg)
      }
    }
    const phrases: Array<{
      index: number
      startSec: number
      endSec: number
      notes: typeof compacted
    }> = []
    for (let i = 0; i < compacted.length && phrases.length < 18; i += 6) {
      const slice = compacted.slice(i, i + 6)
      if (slice.length >= 2) {
        phrases.push({
          index: phrases.length + 1,
          startSec: slice[0].startSec,
          endSec: slice[slice.length - 1].endSec,
          notes: slice,
        })
      }
    }
    return phrases
  }, [detailedReport.segments])

  const getOctaveInfo = (midi: number): { label: 'Low' | 'Mid' | 'High'; glyphOctave: 'mandra' | 'madhya' | 'taar'; offset: number } => {
    const diff = midi - (60 + analysis.tonicSemitone)
    if (diff < 0) return { label: 'Low', glyphOctave: 'mandra', offset: Math.max(-1, Math.floor(diff / 12)) }
    if (diff >= 12) return { label: 'High', glyphOctave: 'taar', offset: Math.min(1, Math.floor(diff / 12)) }
    return { label: 'Mid', glyphOctave: 'madhya', offset: 0 }
  }

  const playNoteSequenceSlowly = (notes: Array<{ code: SwaraCode; offset?: number }>, stepMs = 340) => {
    phraseTimersRef.current.forEach((id) => window.clearTimeout(id))
    phraseTimersRef.current = []
    notes.forEach((n, idx) => {
      const id = window.setTimeout(() => {
        swaraAudio.playSwara(n.code, analysis.tonicSemitone, n.offset ?? 0, 0.38)
      }, idx * stepMs)
      phraseTimersRef.current.push(id)
    })
  }

  const seekAudioTo = (sec: number) => {
    const target = Math.max(0, Math.min(playbackDuration || fileDurationSec || sec, sec))
    swaraAudio.playBuffer(target)
    setPlaybackSec(target)
    setIsPlayingBuffer(true)
  }

  const toggleBufferPlayback = () => {
    if (isPlayingBuffer) {
      swaraAudio.pauseBuffer()
      setIsPlayingBuffer(false)
    } else {
      const st = swaraAudio.getBufferPlaybackState()
      const startAt = st.currentTime >= st.duration - 0.1 ? 0 : st.currentTime
      swaraAudio.playBuffer(startAt)
      setIsPlayingBuffer(true)
    }
  }

  const activeSegmentId = useMemo(() => {
    if (!isPlayingBuffer && playbackSec <= 0) return null
    const found = detailedReport.segments.find(
      (s) => playbackSec >= s.startSec && playbackSec <= s.endSec + 0.08,
    )
    return found?.id ?? null
  }, [detailedReport.segments, playbackSec, isPlayingBuffer])

  const coreScaleSwaras = useMemo(() => {
    const present = detailedReport.swaraStats
      .filter((st) => st.percentage >= 2)
      .map((st) => ({
        code: st.code,
        semi: SWARA_CODE_TO_SEMITONE[st.code],
      }))
      .sort((a, b) => a.semi - b.semi)
    return present.length > 0 ? present : [{ code: 'S' as SwaraCode, semi: 0 }]
  }, [detailedReport.swaraStats])

  const displayedPhrases = showAllPhrases ? learnablePhrases : learnablePhrases.slice(0, 6)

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
          {/* Mic Listening Column — fixed status height prevents vertical bounce during live external audio */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-5 min-h-[250px] flex flex-col items-center justify-center text-center">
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
              <div className="h-[108px] w-full flex flex-col items-center justify-between overflow-hidden">
                <div className="h-[38px] flex items-center justify-center gap-2">
                  <span className="font-serif-editorial text-3xl leading-none text-[var(--accent)]">
                    {liveSwara ? <SwaraGlyph code={liveSwara} showFullWord /> : 'Listening…'}
                  </span>
                  {liveSwaraInfo && (
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-mono-tech ${variantBadgeStyle(liveSwaraInfo.variant)}`}>
                      {variantLabel(liveSwaraInfo.variant)}
                    </span>
                  )}
                </div>

                <p className="h-[18px] text-xs font-mono-tech text-[var(--ink-muted)] truncate max-w-full">
                  {liveFreq
                    ? `${midiToNoteName(frequencyToNearestMidi(liveFreq).midi)} · ${liveFreq.toFixed(1)} Hz (${liveCents >= 0 ? '+' : ''}${liveCents}¢)`
                    : 'Waiting for clear melodic note…'}
                </p>

                <p className="h-[18px] text-[11px] font-mono-tech text-[var(--accent)] truncate max-w-full">
                  {dominantMatch
                    ? `Estimate: ${dominantMatch.raga.name} (${dominantMatch.confidence}%) · Sa=${WESTERN_ROOTS[analysis.tonicSemitone]}`
                    : 'Sing or play a song near the mic…'}
                </p>

                <div className="mx-auto h-1.5 w-36 overflow-hidden rounded-full bg-[var(--surface)]">
                  <div
                    style={{ width: `${Math.min(100, Math.round(liveRms * 550))}%` }}
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-75"
                  />
                </div>
              </div>
            ) : (
              <div className="h-[108px] flex flex-col items-center justify-center space-y-1">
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
              accept="audio/*,video/mpeg,video/mp4,.mpeg,.mpg,.mpga,.mp2,.opus,.amr,.3gp,.mp3,.wav,.m4a,.aac,.ogg,.oga,.flac,.webm,.mp4"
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

                {playbackDuration > 0 && (
                  <div className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2 flex items-center gap-2.5 mt-1">
                    <button
                      type="button"
                      aria-label={isPlayingBuffer ? 'Pause track' : 'Play track'}
                      onClick={toggleBufferPlayback}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] text-white hover:opacity-95 transition cursor-pointer"
                    >
                      {isPlayingBuffer ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                    </button>

                    <span className="text-[11px] font-mono-tech text-[var(--ink)] shrink-0">
                      {formatClock(playbackSec)} / {formatClock(playbackDuration)}
                    </span>

                    <input
                      type="range"
                      aria-label="Seek audio position"
                      min={0}
                      max={playbackDuration}
                      step={0.1}
                      value={Math.min(playbackDuration, playbackSec)}
                      onChange={(e) => seekAudioTo(Number(e.target.value))}
                      className="w-full accent-[var(--accent)] cursor-pointer h-1.5"
                    />
                  </div>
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

        {/* Real-Time Audio Waveform & Harmonic Spectrum */}
        <div className="mt-4">
          <LiveWaveformCanvas
            getAnalyser={() => swaraAudio.getOutputAnalyser()}
            label="Live Audio Waveform (Mic · Uploaded Song · Raga Playback)"
          />
        </div>

        {/* Real Classical Raga Recordings & Famous Music Carousel */}
        <div className="mt-5 pt-4 border-t border-[var(--border)] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
              <Disc3 className="h-3.5 w-3.5 text-[var(--accent)]" />
              Famous Classical Music &amp; Raga Recordings ({trackPage * TRACKS_PER_PAGE + 1}–{Math.min(REAL_RAGA_TRACKS.length, (trackPage + 1) * TRACKS_PER_PAGE)} of {REAL_RAGA_TRACKS.length})
            </span>

            <div className="flex items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-1.5 py-0.5">
                <button
                  type="button"
                  aria-label="Previous Raga recordings"
                  onClick={() =>
                    setTrackPage((p) => (p - 1 + Math.ceil(REAL_RAGA_TRACKS.length / TRACKS_PER_PAGE)) % Math.ceil(REAL_RAGA_TRACKS.length / TRACKS_PER_PAGE))
                  }
                  className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="text-[10px] font-mono-tech text-[var(--ink-muted)] px-1">
                  {trackPage + 1}/{Math.ceil(REAL_RAGA_TRACKS.length / TRACKS_PER_PAGE)}
                </span>
                <button
                  type="button"
                  aria-label="Next Raga recordings"
                  onClick={() =>
                    setTrackPage((p) => (p + 1) % Math.ceil(REAL_RAGA_TRACKS.length / TRACKS_PER_PAGE))
                  }
                  className="p-1 text-[var(--ink-muted)] hover:text-[var(--accent)] transition cursor-pointer"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {capturedFrames.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    stopAll()
                    resetSessionData()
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
          </div>

          <div className="relative flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous Raga batch"
              onClick={() =>
                setTrackPage((p) => (p - 1 + Math.ceil(REAL_RAGA_TRACKS.length / TRACKS_PER_PAGE)) % Math.ceil(REAL_RAGA_TRACKS.length / TRACKS_PER_PAGE))
              }
              className="hidden sm:flex h-10 w-8 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="grid flex-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
              {REAL_RAGA_TRACKS.slice(
                trackPage * TRACKS_PER_PAGE,
                trackPage * TRACKS_PER_PAGE + TRACKS_PER_PAGE,
              ).map((track) => {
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

            <button
              type="button"
              aria-label="Next Raga batch"
              onClick={() =>
                setTrackPage((p) => (p + 1) % Math.ceil(REAL_RAGA_TRACKS.length / TRACKS_PER_PAGE))
              }
              className="hidden sm:flex h-10 w-8 shrink-0 items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Probable AI Raga Estimation + Acoustic Swara Profile */}
      {capturedFrames.length > 0 && dominantMatch && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Probable Raga Card */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                      <Sparkles className="h-3 w-3" /> Probable Raga Identification (AI Estimate)
                    </span>
                    {needsRagaVerification && (
                      <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono-tech font-medium text-amber-700 dark:text-amber-300">
                        Needs verification
                      </span>
                    )}
                  </div>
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
                    MODEL FIT · NOT VERIFIED
                  </p>
                </div>
              </div>

              {confirmedSourceRaga && (
                <div
                  className={`mt-3 rounded-2xl border px-3.5 py-2.5 text-xs ${
                    predictionMatchesSource
                      ? 'border-emerald-500/30 bg-emerald-500/10'
                      : 'border-amber-500/35 bg-amber-500/10'
                  }`}
                >
                  <span className="font-semibold text-[var(--ink)]">
                    {predictionMatchesSource
                      ? 'Recording Documentation (Matches AI Estimate):'
                      : 'Recording Documentation (Differs from AI Estimate):'}
                  </span>{' '}
                  <span className="text-[var(--ink-muted)]">
                    Source archive explicitly labels this recording as{' '}
                    <button
                      type="button"
                      onClick={() => onSelectRaga(confirmedSourceRaga, analysis.tonicSemitone)}
                      className="font-semibold text-[var(--ink)] underline underline-offset-2 hover:text-[var(--accent)] cursor-pointer"
                    >
                      {confirmedSourceRaga.name}
                    </button>{' '}
                    ({confirmedSourceRaga.thaat}).{' '}
                    {!predictionMatchesSource &&
                      'Complex ensemble timbre, percussion, or chromatic touches can shift automated AI estimates.'}
                  </span>
                </div>
              )}

              {activeTrack?.sourceNote && !confirmedSourceRaga && (
                <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 px-3.5 py-2 text-xs text-[var(--ink-muted)]">
                  <span className="font-semibold text-[var(--ink)]">Recording Provenance:</span>{' '}
                  {activeTrack.sourceNote}
                </div>
              )}

              {activeTrack?.documentedTreatments && activeTrack.documentedTreatments.length > 0 && (
                <div className="mt-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 px-3.5 py-2.5 space-y-1.5">
                  <p className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink)] font-semibold">
                    Other Documented Musical Treatments of This Composition
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeTrack.documentedTreatments.map((tr) => {
                      const target = tr.ragaId ? RAGAS.find((r) => r.id === tr.ragaId) : null
                      return target ? (
                        <button
                          key={tr.label}
                          type="button"
                          onClick={() => onSelectRaga(target, analysis.tonicSemitone)}
                          title={tr.context}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                        >
                          {tr.label} — {tr.context}
                        </button>
                      ) : (
                        <span
                          key={tr.label}
                          className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] text-[var(--ink-muted)]"
                        >
                          {tr.label} — {tr.context}
                        </span>
                      )
                    })}
                  </div>
                  <p className="text-[10px] text-[var(--ink-muted)]">
                    References to different traditional or film renditions of the composition, not confirmed tags for this exact recording.
                  </p>
                </div>
              )}

              {(dominantMatch.aarohMatch || dominantMatch.nyasSwaras) && (
                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-mono-tech">
                  {dominantMatch.aarohMatch !== undefined && (
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[var(--ink)]">
                      Aaroh contour {dominantMatch.aarohMatch}%
                    </span>
                  )}
                  {dominantMatch.avrohMatch !== undefined && (
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[var(--ink)]">
                      Avroh contour {dominantMatch.avrohMatch}%
                    </span>
                  )}
                  {dominantMatch.nyasSwaras && (
                    <span className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[var(--ink)] inline-flex items-center gap-1">
                      Nyas:{' '}
                      {dominantMatch.nyasSwaras.map((c, idx) => (
                        <span key={c}>
                          {idx > 0 ? ', ' : ''}
                          <SwaraGlyph code={c} />
                        </span>
                      ))}
                    </span>
                  )}
                </div>
              )}

              <ul className="mt-3.5 space-y-1.5 text-xs text-[var(--ink-muted)]">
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
                onClick={() => onSelectRaga(dominantMatch.raga, analysis.tonicSemitone)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer"
              >
                Explore Predicted {dominantMatch.raga.name} Reference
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
                    {showRunners
                      ? 'Hide alternative possible Ragas'
                      : `Show alternative possible Ragas (${runnerUps.length})`}
                  </button>

                  {showRunners && (
                    <div className="mt-2 space-y-1.5">
                      {runnerUps.map((m) => (
                        <button
                          key={m.raga.id}
                          type="button"
                          onClick={() => onSelectRaga(m.raga, analysis.tonicSemitone)}
                          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-2 text-left text-[11px] hover:border-[var(--accent)] transition cursor-pointer flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <span className="font-semibold text-[var(--ink)]">
                              {m.raga.name} ({m.confidence}% fit)
                            </span>
                            <span className="block text-[10px] text-[var(--ink-muted)] truncate">
                              Matched {m.matchedSwaras.length}/{m.raga.swaras.length} swaras
                              {m.unexpectedSwaras.length > 0 ? ` · ${m.unexpectedSwaras.length} unmatched` : ' · clean scale match'}
                            </span>
                          </div>
                          <ArrowRight className="h-3 w-3 shrink-0 text-[var(--ink-muted)]" />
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
                  Measured Acoustic Swaras · Tonic Sa = {WESTERN_ROOTS[analysis.tonicSemitone]}
                </span>
                <h3 className="text-base font-semibold text-[var(--ink)]">
                  12-Swara Energy Profile (Independent of Raga Guess)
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

      {/* Beginner-Friendly Interactive Scale & Play-Along Sargam Learning Sheet */}
      {detailedReport.segments.length > 0 && (
        <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                <Sparkles className="h-3 w-3" /> Interactive Note &amp; Sargam Guide (Click Any Key or Note to Hear)
              </span>
              <h3 className="text-lg font-semibold text-[var(--ink)] mt-0.5">
                How to Play This Song — Notes Mapped to Keys ({WESTERN_ROOTS[analysis.tonicSemitone]} = Sa)
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Highlighted keys show the exact Swaras &amp; Western keys used. Lower dots denote Mandra (low octave); upper dots denote Taar (high octave).
              </p>
            </div>

            <button
              type="button"
              onClick={() =>
                playNoteSequenceSlowly([
                  ...coreScaleSwaras.map((s) => ({ code: s.code, offset: 0 })),
                  { code: 'S', offset: 1 },
                ])
              }
              className="inline-flex items-center gap-2 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer shrink-0"
            >
              <Play className="h-3.5 w-3.5" />
              Hear Song Scale ({coreScaleSwaras.length} Swaras)
            </button>
          </div>

          {/* 12-Key Visual Swara -> Western Key Cheat Sheet */}
          <div className="grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
            {SWARA_TABLE.map((sw, semi) => {
              const stat = detailedReport.swaraStats.find((s) => s.code === sw.code)
              const pct = stat?.percentage ?? 0
              const isCore = pct >= 2
              const isTrace = pct > 0 && pct < 2
              const westernKey = WESTERN_ROOTS[(analysis.tonicSemitone + semi) % 12]
              const isVadi = dominantMatch?.raga.vadi === sw.code
              const isSamvadi = dominantMatch?.raga.samvadi === sw.code

              return (
                <button
                  key={sw.code}
                  type="button"
                  onClick={() => swaraAudio.playSwara(sw.code, analysis.tonicSemitone, 0, 0.5)}
                  className={`rounded-2xl border p-2 text-center transition cursor-pointer flex flex-col items-center justify-between gap-1 ${
                    isCore
                      ? `${variantBadgeStyle(sw.variant)} shadow-sm hover:scale-[1.03]`
                      : isTrace
                        ? 'border-[var(--border)] bg-[var(--surface-soft)]/70 opacity-80 hover:border-[var(--accent)]'
                        : 'border-[var(--border)]/50 bg-[var(--surface-soft)]/25 opacity-45 hover:opacity-80'
                  }`}
                >
                  <div className="flex items-center justify-between w-full text-[9px] font-mono-tech">
                    <span className="font-bold">{westernKey}</span>
                    <span>{pct > 0 ? `${pct}%` : '—'}</span>
                  </div>
                  <div className="text-sm font-semibold py-0.5">
                    <SwaraGlyph code={sw.code} showFullWord />
                  </div>
                  <span className="text-[9px] font-mono-tech uppercase truncate max-w-full">
                    {isVadi ? 'Vadi' : isSamvadi ? 'Samvadi' : isCore ? variantLabel(sw.variant) : 'Skipped'}
                  </span>
                </button>
              )
            })}
          </div>

          {/* Bite-Sized Sargam Practice Phrases */}
          {learnablePhrases.length > 0 && (
            <div className="pt-4 border-t border-[var(--border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                    Step-by-Step Sargam Notation
                  </span>
                  <h4 className="text-sm font-semibold text-[var(--ink)]">
                    Play-Along Phrases ({learnablePhrases.length} patterns extracted from song)
                  </h4>
                </div>
                {learnablePhrases.length > 6 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPhrases((s) => !s)}
                    className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-[11px] font-mono-tech text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    {showAllPhrases ? 'Show First 6 Phrases' : `Show All ${learnablePhrases.length} Phrases`}
                  </button>
                )}
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                {displayedPhrases.map((phrase) => {
                  const isPlayingPhrase =
                    playbackSec >= phrase.startSec && playbackSec <= phrase.endSec + 0.15
                  return (
                    <div
                      key={phrase.index}
                      className={`rounded-2xl border p-3.5 space-y-2.5 transition ${
                        isPlayingPhrase
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                          : 'border-[var(--border)] bg-[var(--surface-soft)]/45'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-mono-tech font-semibold text-[var(--ink)]">
                          Phrase {phrase.index} · {formatTimestamp(phrase.startSec)}–{formatTimestamp(phrase.endSec)}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              playNoteSequenceSlowly(
                                phrase.notes.map((n) => ({
                                  code: n.code,
                                  offset: getOctaveInfo(n.midi).offset,
                                })),
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                          >
                            <Volume2 className="h-3 w-3 text-[var(--accent)]" /> Play Slow
                          </button>
                          {fileAudioUrl && (
                            <button
                              type="button"
                              onClick={() => seekAudioTo(phrase.startSec)}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
                            >
                              <Play className="h-2.5 w-2.5 text-[var(--accent)]" /> Jump
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {phrase.notes.map((note) => {
                          const oct = getOctaveInfo(note.midi)
                          const isCurrent = note.id === activeSegmentId
                          return (
                            <button
                              key={note.id}
                              type="button"
                              onClick={() =>
                                swaraAudio.playSwara(note.code, analysis.tonicSemitone, oct.offset, 0.45)
                              }
                              title={`${note.swaraName} (${note.westernNote}, ${note.frequencyHz.toFixed(0)} Hz)`}
                              className={`min-w-[2.9rem] rounded-xl border px-2 py-1 text-center transition cursor-pointer ${
                                isCurrent
                                  ? 'ring-2 ring-[var(--accent)] scale-105 ' + variantBadgeStyle(note.variant)
                                  : variantBadgeStyle(note.variant) + ' hover:scale-105'
                              }`}
                            >
                              <span className="block text-xs font-bold leading-tight">
                                <SwaraGlyph code={note.code} octave={oct.glyphOctave} />
                              </span>
                              <span className="block text-[9px] font-mono-tech opacity-80 leading-tight mt-0.5">
                                {note.westernNote}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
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
                  Swara Breakdown · Tap Any Row to Hear
                </span>
                <h3 className="text-base font-semibold text-[var(--ink)]">
                  Notes Used in Audio ({detailedReport.swaraStats.length} Swaras)
                </h3>
              </div>
              <ListMusic className="h-4 w-4 text-[var(--accent)]" />
            </div>

            <div className="space-y-2">
              {detailedReport.swaraStats.map((st) => {
                const westernKey = WESTERN_ROOTS[(analysis.tonicSemitone + SWARA_CODE_TO_SEMITONE[st.code]) % 12]
                const isCore = st.percentage >= 2
                return (
                  <button
                    key={st.code}
                    type="button"
                    onClick={() => swaraAudio.playSwara(st.code, analysis.tonicSemitone, 0, 0.55)}
                    className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/50 p-2.5 text-left hover:border-[var(--accent)] transition cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`h-8 min-w-8 rounded-lg border px-2 flex items-center justify-center text-xs ${variantBadgeStyle(st.variant)}`}
                        >
                          <SwaraGlyph code={st.code} showFullWord />
                        </span>
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-xs font-semibold text-[var(--ink)]">{st.name}</p>
                            <span className="rounded-md bg-[var(--surface)] border border-[var(--border)] px-1.5 py-0.2 text-[9px] font-mono-tech text-[var(--ink)]">
                              Key {westernKey}
                            </span>
                            {!isCore && (
                              <span className="text-[9px] font-mono-tech text-[var(--ink-muted)]">
                                Ornament
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-mono-tech text-[var(--ink-muted)]">
                            {variantLabel(st.variant)} · ~{st.avgFreqHz.toFixed(1)} Hz · Click to play
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono-tech shrink-0">
                        <span className="text-xs font-bold text-[var(--ink)]">{st.percentage}%</span>
                        <span className="block text-[10px] text-[var(--ink-muted)]">
                          {st.totalSec.toFixed(1)}s
                        </span>
                      </div>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--surface)]">
                      <div
                        style={{ width: `${Math.max(2, Math.min(100, st.percentage))}%` }}
                        className="h-full rounded-full bg-[var(--accent)]/80"
                      />
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Timestamped Note-by-Note Sequence Log */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                  <Clock className="h-3 w-3" /> Timestamped Note Timeline · Highlights Live During Playback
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

            <div className="max-h-96 overflow-y-auto space-y-1.5 pr-1">
              {displayedSegments.map((seg) => {
                const oct = getOctaveInfo(seg.midi)
                const isActive = seg.id === activeSegmentId
                return (
                  <div
                    key={seg.id}
                    className={`w-full rounded-xl border px-3 py-2 flex items-center justify-between gap-2 transition ${
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--surface-soft)]/40 hover:border-[var(--accent)]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => seekAudioTo(seg.startSec)}
                        title="Jump to this timestamp in audio"
                        className="text-[11px] font-mono-tech text-[var(--ink-muted)] hover:text-[var(--accent)] w-24 shrink-0 text-left cursor-pointer underline-offset-2 hover:underline"
                      >
                        {formatTimestamp(seg.startSec)}–{formatTimestamp(seg.endSec)}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          swaraAudio.playSwara(seg.code, analysis.tonicSemitone, oct.offset, 0.45)
                        }
                        className="flex items-center gap-2 min-w-0 cursor-pointer text-left"
                      >
                        <span
                          className={`h-7 min-w-7 rounded-md border px-1.5 flex items-center justify-center text-xs ${variantBadgeStyle(seg.variant)}`}
                        >
                          <SwaraGlyph code={seg.code} octave={oct.glyphOctave} showFullWord />
                        </span>
                        <span className="text-xs font-medium text-[var(--ink)] truncate">
                          {seg.swaraName}
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 font-mono-tech text-[11px] text-[var(--ink-muted)] shrink-0">
                      <span className="rounded bg-[var(--surface)] px-1.5 py-0.5 text-[10px] border border-[var(--border)]">
                        {oct.label} · {seg.westernNote}
                      </span>
                      <span className="hidden sm:inline">{seg.frequencyHz.toFixed(0)} Hz</span>
                      <button
                        type="button"
                        aria-label={`Play ${seg.swaraName}`}
                        onClick={() =>
                          swaraAudio.playSwara(seg.code, analysis.tonicSemitone, oct.offset, 0.45)
                        }
                        className="rounded-full p-1 text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
