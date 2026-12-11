import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, AudioLines, FileAudio, Mic, MicOff, Sparkles, Upload } from 'lucide-react'
import {
  frequencyToNearestMidi,
  identifyRagasFromMidiEvents,
  midiToSwara,
} from '../audio/ragaClassifier'
import { swaraAudio, type PitchObservation } from '../audio/swaraAudioEngine'
import { RAGAS, SWARA_TABLE, WESTERN_ROOTS } from '../data/ragas'
import type { RagaDefinition, SwaraCode } from '../types/raga'

interface IdentifyViewProps {
  tonicMode: number | 'auto'
  onChangeTonicMode: (val: number | 'auto') => void
  onSelectRaga: (raga: RagaDefinition, detectedTonic: number) => void
}

const SAMPLE_DEMO_IDS = ['yaman', 'bhairav', 'bhupali', 'malkauns', 'darbari']

export function IdentifyView({
  tonicMode,
  onChangeTonicMode,
  onSelectRaga,
}: IdentifyViewProps) {
  const [listenMode, setListenMode] = useState<'idle' | 'mic' | 'demo' | 'file'>('idle')
  const [demoRagaId, setDemoRagaId] = useState<string | null>(null)
  const [fileName, setFileName] = useState<string | null>(null)
  const [fileProgress, setFileProgress] = useState<number>(0)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const [liveFreq, setLiveFreq] = useState<number | null>(null)
  const [liveCents, setLiveCents] = useState<number>(0)
  const [liveSwara, setLiveSwara] = useState<SwaraCode | null>(null)
  const [liveRms, setLiveRms] = useState<number>(0)

  const [capturedEvents, setCapturedEvents] = useState<Array<{ midi: number; weight: number }>>([])

  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const tonicModeRef = useRef(tonicMode)
  useEffect(() => {
    tonicModeRef.current = tonicMode
  }, [tonicMode])

  useEffect(() => {
    return () => {
      swaraAudio.stopListening()
    }
  }, [])

  const analysis = useMemo(
    () => identifyRagasFromMidiEvents(capturedEvents, tonicMode),
    [capturedEvents, tonicMode],
  )

  const handleObservation = (obs: PitchObservation) => {
    setLiveRms(obs.rms)
    if (!obs.frequency || obs.confidence < 0.72) {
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

    setCapturedEvents((prev) => {
      const next = [...prev, { midi, weight: obs.confidence }]
      return next.length > 260 ? next.slice(next.length - 260) : next
    })
  }

  const startMic = async () => {
    setErrorMsg(null)
    setFileName(null)
    setDemoRagaId(null)
    setCapturedEvents([])
    try {
      await swaraAudio.startMicListening(handleObservation)
      setListenMode('mic')
    } catch (err) {
      setListenMode('idle')
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Microphone access denied. Try uploading a song or tapping a Sample Raga below.',
      )
    }
  }

  const startSampleRaga = (raga: RagaDefinition) => {
    setErrorMsg(null)
    setFileName(null)
    setCapturedEvents([])
    setDemoRagaId(raga.id)
    setListenMode('demo')
    const tonic = tonicMode === 'auto' ? 0 : tonicMode
    swaraAudio.startDemoRagaListener(raga, tonic, handleObservation)
  }

  const stopAll = () => {
    swaraAudio.stopListening()
    setListenMode('idle')
    setDemoRagaId(null)
    setLiveFreq(null)
    setLiveSwara(null)
    setLiveRms(0)
  }

  const handleFileUpload = async (file: File) => {
    stopAll()
    setErrorMsg(null)
    setFileName(file.name)
    setFileProgress(5)
    setListenMode('file')
    setCapturedEvents([])
    try {
      const { midiEvents } = await swaraAudio.analyzeAudioFile(file, (pct) => setFileProgress(pct))
      if (midiEvents.length === 0) {
        setErrorMsg('No clear melodic pitch was detected in this audio file. Try a clearer vocal or instrumental clip.')
      }
      setCapturedEvents(midiEvents)
    } catch {
      setErrorMsg('Could not decode this audio file. Please upload a standard MP3, WAV, M4A, or OGG file.')
    }
  }

  const recentUniqueSwaras = useMemo(() => {
    const tail = analysis.swaraSequence.slice(-24)
    const compact: SwaraCode[] = []
    for (const s of tail) {
      if (compact[compact.length - 1] !== s) compact.push(s)
    }
    return compact.slice(-12)
  }, [analysis.swaraSequence])

  const topMatch = analysis.results[0]
  const runnerUps = analysis.results.slice(1, 4)
  const isListening = listenMode === 'mic' || listenMode === 'demo'

  return (
    <div className="space-y-6">
      {/* Hero Minimal Listening Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <span className="text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[var(--accent)]">
              DSP &amp; Swara Intelligence
            </span>
            <h2 className="font-serif-editorial text-3xl sm:text-4xl text-[var(--ink)] mt-1">
              Listen, Detect Swaras &amp; Identify the Raga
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

        {/* Center Minimal Listening Orb & Actions */}
        <div className="flex flex-col items-center text-center py-4">
          <div className="relative flex items-center justify-center mb-5">
            {isListening && (
              <span className="absolute h-32 w-32 rounded-full border-2 border-[var(--accent)] animate-pulse-ring" />
            )}
            <button
              type="button"
              onClick={isListening ? stopAll : startMic}
              aria-label={isListening ? 'Stop listening' : 'Listen with microphone'}
              className={`relative z-10 flex h-24 w-24 items-center justify-center rounded-full border transition-all duration-200 cursor-pointer ${
                isListening
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white shadow-[0_12px_36px_rgba(200,100,40,0.38)] scale-105'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink)] hover:border-[var(--accent)] hover:scale-105'
              }`}
            >
              {isListening ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
            </button>
          </div>

          {/* Live Pitch & Swara Readout */}
          <div className="min-h-[58px] flex flex-col items-center justify-center">
            {isListening ? (
              <>
                <div className="flex items-baseline gap-3">
                  <span className="font-serif-editorial text-4xl text-[var(--accent)]">
                    {liveSwara ? SWARA_TABLE.find((s) => s.code === liveSwara)?.shortLabel : 'Listening…'}
                  </span>
                  {liveFreq && (
                    <span className="text-xs font-mono-tech text-[var(--ink-muted)]">
                      {liveFreq.toFixed(1)} Hz ({liveCents >= 0 ? '+' : ''}
                      {liveCents}¢)
                    </span>
                  )}
                </div>
                <div className="mt-2 h-1 w-40 overflow-hidden rounded-full bg-[var(--surface-soft)]">
                  <div
                    style={{ width: `${Math.min(100, Math.round(liveRms * 550))}%` }}
                    className="h-full rounded-full bg-[var(--accent)] transition-all duration-75"
                  />
                </div>
              </>
            ) : listenMode === 'file' && fileName ? (
              <div className="space-y-1">
                <p className="text-sm font-medium text-[var(--ink)] inline-flex items-center gap-2">
                  <FileAudio className="h-4 w-4 text-[var(--accent)]" />
                  {fileName}
                </p>
                <p className="text-xs font-mono-tech text-[var(--ink-muted)]">
                  {fileProgress < 100 ? `Analyzing audio pitch… ${fileProgress}%` : `Analyzed ${capturedEvents.length} melodic frames`}
                </p>
              </div>
            ) : (
              <p className="text-sm text-[var(--ink-muted)] max-w-md">
                Tap the mic to sing or play a song nearby, upload an audio track, or test instantly with a sample raga below.
              </p>
            )}
          </div>

          {/* Action Buttons Row */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void handleFileUpload(f)
                e.target.value = ''
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2 text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
              Upload Audio Song
            </button>

            {capturedEvents.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  stopAll()
                  setCapturedEvents([])
                  setFileName(null)
                }}
                className="rounded-full border border-[var(--border)] px-3.5 py-2 text-xs font-medium text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>

          {/* Sample Raga Quick-Test Chips */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span className="text-[11px] font-mono-tech text-[var(--ink-muted)] mr-1">
              Test Live Sample:
            </span>
            {SAMPLE_DEMO_IDS.map((id) => {
              const r = RAGAS.find((item) => item.id === id)
              if (!r) return null
              const active = listenMode === 'demo' && demoRagaId === id
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => (active ? stopAll() : startSampleRaga(r))}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--accent)] hover:text-[var(--ink)]'
                  }`}
                >
                  <AudioLines className="h-3 w-3" />
                  {active ? `Stop ${r.name.replace('Raag ', '')}` : r.name.replace('Raag ', '')}
                </button>
              )
            })}
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-600 dark:text-rose-300">
              {errorMsg}
            </div>
          )}
        </div>
      </div>

      {/* Extracted Swaras & Pitch Histogram */}
      {capturedEvents.length > 0 && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* Detected Swara Sequence & Histogram */}
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
                  Step 3 · Note Extraction
                </span>
                <h3 className="text-base font-semibold text-[var(--ink)]">
                  Detected Swaras (Tonic Sa = {WESTERN_ROOTS[analysis.tonicSemitone]})
                </h3>
              </div>
              <span className="text-xs font-mono-tech text-[var(--ink-muted)]">
                {capturedEvents.length} frames
              </span>
            </div>

            {/* Recent Swara Phrase Ribbon */}
            <div className="flex flex-wrap gap-1.5 min-h-[34px]">
              {recentUniqueSwaras.map((code, idx) => (
                <span
                  key={`${code}-${idx}`}
                  className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] px-2 text-xs font-mono-tech font-semibold text-[var(--ink)]"
                >
                  {code}
                </span>
              ))}
            </div>

            {/* 12-Swara Distribution Bars */}
            <div className="space-y-1.5 pt-2">
              <div className="grid grid-cols-12 gap-1.5 items-end h-24">
                {SWARA_TABLE.map((sw, idx) => {
                  const weight = analysis.histogram[idx] || 0
                  const heightPct = Math.max(6, Math.min(100, Math.round(weight * 320)))
                  const isPresent = weight >= 0.025
                  return (
                    <div key={sw.code} className="flex flex-col items-center justify-end h-full">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className={`w-full rounded-t-md transition-all duration-200 ${
                          isPresent ? 'bg-[var(--accent)]' : 'bg-[var(--surface-soft)]'
                        }`}
                        title={`${sw.name}: ${Math.round(weight * 100)}%`}
                      />
                    </div>
                  )
                })}
              </div>
              <div className="grid grid-cols-12 gap-1.5 text-center">
                {SWARA_TABLE.map((sw) => (
                  <span key={sw.code} className="text-[10px] font-mono-tech text-[var(--ink-muted)]">
                    {sw.code}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Predicted Raga Card */}
          {topMatch && (
            <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 flex flex-col justify-between space-y-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-mono-tech uppercase tracking-wider text-[var(--accent)]">
                      <Sparkles className="h-3 w-3" /> Step 4 · Predicted Raga
                    </span>
                    <h3 className="font-serif-editorial text-3xl text-[var(--ink)] mt-0.5">
                      {topMatch.raga.name}
                    </h3>
                    <p className="text-xs text-[var(--ink-muted)]">
                      {topMatch.raga.thaat} · {topMatch.raga.timeLabel}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="font-mono-tech text-2xl font-bold text-[var(--accent)]">
                      {topMatch.confidence}%
                    </span>
                    <p className="text-[10px] font-mono-tech text-[var(--ink-muted)]">MATCH</p>
                  </div>
                </div>

                <ul className="mt-4 space-y-1.5 text-xs text-[var(--ink-muted)]">
                  {topMatch.reasons.map((reason, i) => (
                    <li key={i} className="flex items-center gap-2">
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                      {reason}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-3 pt-2 border-t border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => onSelectRaga(topMatch.raga, analysis.tonicSemitone)}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer"
                >
                  Explore {topMatch.raga.name} Guide &amp; Song Recommendations
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>

                {runnerUps.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-mono-tech text-[var(--ink-muted)] mr-1">
                      Close matches:
                    </span>
                    {runnerUps.map((m) => (
                      <button
                        key={m.raga.id}
                        type="button"
                        onClick={() => onSelectRaga(m.raga, analysis.tonicSemitone)}
                        className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
                      >
                        {m.raga.name.replace('Raag ', '')} ({m.confidence}%)
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
