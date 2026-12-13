import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Keyboard,
  Mic,
  MicOff,
  MonitorSpeaker,
  Music2,
  Sliders,
  Sparkles,
  Square,
  Upload,
  Volume2,
} from 'lucide-react'
import { instrumentsEngine, type SampleLoadState } from '../../audio/instrumentsEngine'
import {
  INSTRUMENTS,
  KEYBOARD_DRUM_MAP,
  KEYBOARD_NOTE_MAP,
  getScaleHarmonyMidi,
  midiToFrequency,
} from '../../audio/noteUtils'
import { identifyRagasFromMidiEvents, midiToSwara } from '../../audio/ragaClassifier'
import { vocalTracker } from '../../audio/vocalTracker'
import { RAGAS, SWARA_CODE_TO_SEMITONE, WESTERN_ROOTS } from '../../data/ragas'
import type {
  DrumPiece,
  InstrumentId,
  VocalFollowRole,
  VocalTelemetry,
  VocalTrackerSettings,
} from '../../types/studio'
import { LiveWaveformCanvas } from '../LiveWaveformCanvas'
import { SwaraGlyph } from '../SwaraNotation'
import { InstrumentArtwork } from './InstrumentArtwork'
import {
  DrumsView,
  FluteView,
  GuitarView,
  HarmoniumView,
  HarpView,
  PianoView,
  SaxophoneView,
  ViolinView,
} from './InstrumentStages'

const INITIAL_TELEMETRY: VocalTelemetry = {
  active: false,
  isDemo: false,
  isSinging: false,
  rawFrequency: null,
  smoothedFrequency: null,
  midi: null,
  quantizedMidi: null,
  noteName: '—',
  cents: 0,
  rms: 0,
  confidence: 0,
  onsetDetected: false,
  history: [],
}

const INITIAL_ROLES: Record<InstrumentId, VocalFollowRole> = {
  piano: 'harmony-3rd',
  violin: 'lead',
  harp: 'off',
  guitar: 'off',
  flute: 'off',
  saxophone: 'off',
  harmonium: 'off',
  drums: 'off',
}

interface InstrumentsStudioViewProps {
  tonicSemitone: number
  onActiveInstrumentChange?: (inst: InstrumentId) => void
}

export function InstrumentsStudioView({ tonicSemitone, onActiveInstrumentChange }: InstrumentsStudioViewProps) {
  const [activeInstrument, setActiveInstrument] = useState<InstrumentId>('piano')
  const [baseOctave, setBaseOctave] = useState<number>(4)
  const [masterVolume, setMasterVolume] = useState<number>(0.84)
  const [reverbMix, setReverbMix] = useState<number>(0.28)
  const [sustain, setSustain] = useState<boolean>(false)
  const [coupler, setCoupler] = useState<boolean>(true)
  const [bellowsPressure, setBellowsPressure] = useState<number>(0.9)
  const [drones, setDrones] = useState<Record<number, boolean>>({})

  const [autoDetectRaga, setAutoDetectRaga] = useState<boolean>(true)
  const [ragaOverlayId, setRagaOverlayId] = useState<string>('yaman')
  const [detectedTonic, setDetectedTonic] = useState<number>(tonicSemitone)
  const [detectedRagaLabel, setDetectedRagaLabel] = useState<string>('Raag Yaman')
  const [tempoBpm, setTempoBpm] = useState<number>(92)
  const [ragaPakadGrooveOn, setRagaPakadGrooveOn] = useState<boolean>(false)
  const [isDraggingSong, setIsDraggingSong] = useState<boolean>(false)
  const [autoLocked, setAutoLocked] = useState<boolean>(false)

  const [songFileUrl, setSongFileUrl] = useState<string | null>(null)
  const [songFileName, setSongFileName] = useState<string | null>(null)
  const [isTrackingSong, setIsTrackingSong] = useState<boolean>(false)
  const [isTrackingSystem, setIsTrackingSystem] = useState<boolean>(false)
  const [sampleStates, setSampleStates] = useState<Partial<Record<InstrumentId, SampleLoadState>>>({})

  const [manualActiveMidis, setManualActiveMidis] = useState<Set<number>>(() => new Set())
  const [vocalActiveByInst, setVocalActiveByInst] = useState<Partial<Record<InstrumentId, Set<number>>>>({})
  const [recentDrumHits, setRecentDrumHits] = useState<Partial<Record<DrumPiece, number>>>({})

  const [telemetry, setTelemetry] = useState<VocalTelemetry>(INITIAL_TELEMETRY)
  const [micError, setMicError] = useState<string | null>(null)
  const [settings, setSettings] = useState<VocalTrackerSettings>(() => ({
    sensitivity: 0.006,
    scale: 'raga-yaman',
    rootNote: tonicSemitone,
    autoQuantize: true,
    customIntervals: RAGAS[0].swaras,
    followRoles: INITIAL_ROLES,
  }))

  const audioElRef = useRef<HTMLAudioElement | null>(null)
  const songInputRef = useRef<HTMLInputElement | null>(null)
  const settingsRef = useRef(settings)
  const autoDetectRef = useRef(autoDetectRaga)
  const activeInstrumentRef = useRef(activeInstrument)
  const baseOctaveRef = useRef(baseOctave)
  const keyPressedMidiRef = useRef<Map<string, { instrument: InstrumentId; midi: number }>>(new Map())
  const lastPluckedVocalRef = useRef<Partial<Record<InstrumentId, { midi: number; at: number }>>>({})
  const lastRawSingMidiRef = useRef<number | null>(null)
  const autoBufferRef = useRef<Array<{ midi: number; weight: number }>>([])
  const vocalBeatStepRef = useRef(0)

  const activeRagaDef = useMemo(
    () => RAGAS.find((item) => item.id === ragaOverlayId) ?? RAGAS[0],
    [ragaOverlayId],
  )

  useEffect(() => {
    if (!ragaPakadGrooveOn) return
    const beatMs = Math.round((60 / tempoBpm) * 1000)
    const seqCodes = [...activeRagaDef.pakad, ...activeRagaDef.aaroh.slice(0, 4)]
    let step = 0
    const id = window.setInterval(() => {
      const code = seqCodes[step % seqCodes.length]
      const semi = SWARA_CODE_TO_SEMITONE[code]
      const midi = 60 + detectedTonic + semi
      const inst = activeInstrumentRef.current === 'drums' ? 'harmonium' : activeInstrumentRef.current
      instrumentsEngine.noteOn(inst, midi, 0.72, `pakad-${step % 2}`)
      if (step % 2 === 0) {
        instrumentsEngine.triggerDrum(step % 4 === 0 ? 'kick' : 'hihat-closed', 0.45)
      }
      window.setTimeout(() => {
        instrumentsEngine.noteOff(inst, `pakad-${step % 2}`)
      }, Math.max(180, beatMs * 0.8))
      step++
    }, beatMs)
    return () => clearInterval(id)
  }, [ragaPakadGrooveOn, tempoBpm, activeRagaDef, detectedTonic])

  const effectiveSettings = useMemo(() => {
    const r = RAGAS.find((item) => item.id === ragaOverlayId)
    // During initial Auto-Raga warmup (<16 frames), track sung pitch accurately in chromatic mode so first notes aren't forced into a stale scale
    const shouldQuantize = settings.autoQuantize && (!autoDetectRaga || autoLocked)
    return {
      ...settings,
      autoQuantize: shouldQuantize,
      rootNote: detectedTonic,
      customIntervals: r ? r.swaras : undefined,
    }
  }, [settings, ragaOverlayId, detectedTonic, autoDetectRaga, autoLocked])

  useEffect(() => {
    settingsRef.current = effectiveSettings
  }, [effectiveSettings])
  useEffect(() => {
    autoDetectRef.current = autoDetectRaga
  }, [autoDetectRaga])
  useEffect(() => {
    activeInstrumentRef.current = activeInstrument
  }, [activeInstrument])
  useEffect(() => {
    baseOctaveRef.current = baseOctave
  }, [baseOctave])

  useEffect(() => {
    instrumentsEngine.setMasterVolume(masterVolume)
  }, [masterVolume])
  useEffect(() => {
    instrumentsEngine.setReverbMix(reverbMix)
  }, [reverbMix])
  useEffect(() => {
    instrumentsEngine.setSustainPedal(sustain)
  }, [sustain])
  useEffect(() => {
    instrumentsEngine.setHarmoniumCoupler(coupler)
  }, [coupler])
  useEffect(() => {
    instrumentsEngine.setBellowsPressure(bellowsPressure)
  }, [bellowsPressure])

  useEffect(() => {
    return () => {
      if (songFileUrl) URL.revokeObjectURL(songFileUrl)
    }
  }, [songFileUrl])

  const handleManualNoteOn = useCallback((midi: number, instOverride?: InstrumentId) => {
    const inst = instOverride ?? activeInstrumentRef.current
    instrumentsEngine.noteOn(inst, midi, 0.85)
    setManualActiveMidis((prev) => {
      const next = new Set(prev)
      next.add(midi)
      return next
    })
  }, [])

  const handleManualNoteOff = useCallback((midi: number, instOverride?: InstrumentId) => {
    const inst = instOverride ?? activeInstrumentRef.current
    instrumentsEngine.noteOff(inst, midi)
    setManualActiveMidis((prev) => {
      if (!prev.has(midi)) return prev
      const next = new Set(prev)
      next.delete(midi)
      return next
    })
  }, [])

  const handleHitDrum = useCallback((piece: DrumPiece, velocity = 0.9) => {
    instrumentsEngine.triggerDrum(piece, velocity)
    setRecentDrumHits((prev) => ({ ...prev, [piece]: Date.now() }))
  }, [])

  const toggleDrone = useCallback((midi: number) => {
    instrumentsEngine.ensureContext()
    setDrones((prev) => {
      const next = !prev[midi]
      instrumentsEngine.toggleHarmoniumDrone(midi, next)
      return { ...prev, [midi]: next }
    })
  }, [])

  const handleTelemetry = useCallback(
    (t: VocalTelemetry) => {
      setTelemetry(t)
      const cfg = settingsRef.current

      if (!t.isSinging || t.quantizedMidi === null) {
        const sustainedList: InstrumentId[] = ['violin', 'flute', 'saxophone', 'harmonium']
        sustainedList.forEach((inst) => instrumentsEngine.noteOff(inst, 'vocal'))
        lastPluckedVocalRef.current = {}
        setVocalActiveByInst({})
        return
      }

      // Live Auto-Raga & Tonic Detection from incoming singing or song audio
      if (autoDetectRef.current && t.midi !== null) {
        autoBufferRef.current.push({ midi: Math.round(t.midi), weight: Math.max(0.5, t.confidence) })
        if (autoBufferRef.current.length > 180) {
          autoBufferRef.current.shift()
        }
        if (autoBufferRef.current.length >= 16 && autoBufferRef.current.length % 10 === 0) {
          const detected = identifyRagasFromMidiEvents(autoBufferRef.current, 'auto')
          const winner = detected.results[0]
          if (winner) {
            setAutoLocked(true)
            setDetectedTonic(detected.tonicSemitone)
            setRagaOverlayId(winner.raga.id)
            setDetectedRagaLabel(`${winner.raga.name} (${winner.confidence}%)`)
          }
        }
      }

      const expression = Math.max(0.35, Math.min(1.0, t.rms * 7.2))
      const nextMap: Partial<Record<InstrumentId, Set<number>>> = {}

      // Select directional Aaroh vs Avroh intervals from the active Raga once locked
      let dirIntervals = cfg.customIntervals
      const curRaga = RAGAS.find((r) => r.id === ragaOverlayId)
      if (curRaga && cfg.autoQuantize && t.midi !== null) {
        const prevM = lastRawSingMidiRef.current
        const isAscending = prevM === null || t.midi >= prevM
        lastRawSingMidiRef.current = t.midi
        const dirCodes = isAscending ? curRaga.aaroh : curRaga.avroh
        const uniq = Array.from(new Set(dirCodes.map((c) => SWARA_CODE_TO_SEMITONE[c]))).sort((a, b) => a - b)
        if (uniq.length >= 4) dirIntervals = uniq
      }

      const nowMs = performance.now()
      for (const inst of INSTRUMENTS) {
        const role = cfg.followRoles[inst.id]
        if (role === 'off') {
          instrumentsEngine.noteOff(inst.id, 'vocal')
          continue
        }

        if (inst.id === 'drums') {
          if (role === 'rhythm' && t.onsetDetected) {
            const step = vocalBeatStepRef.current++
            const piece: DrumPiece = step % 4 === 0 ? 'kick' : step % 4 === 2 ? 'snare' : 'hihat-closed'
            handleHitDrum(piece, Math.min(0.95, 0.55 + t.rms * 3))
          }
          continue
        }

        let targetMidi = t.quantizedMidi
        let targetFreq = t.smoothedFrequency ?? midiToFrequency(targetMidi)

        if (role === 'harmony-3rd') {
          targetMidi = getScaleHarmonyMidi(t.quantizedMidi, 2, cfg.scale, cfg.rootNote, dirIntervals)
          targetFreq = midiToFrequency(targetMidi)
        } else if (role === 'harmony-5th') {
          targetMidi = getScaleHarmonyMidi(t.quantizedMidi, 4, cfg.scale, cfg.rootNote, dirIntervals)
          targetFreq = midiToFrequency(targetMidi)
        } else if (role === 'bass') {
          targetMidi = Math.max(36, t.quantizedMidi - 12)
          targetFreq = midiToFrequency(targetMidi)
        } else if (cfg.autoQuantize) {
          targetFreq = midiToFrequency(targetMidi)
        }

        targetMidi = Math.max(36, Math.min(96, targetMidi))
        nextMap[inst.id] = new Set([targetMidi])

        const isSustained =
          inst.id === 'violin' || inst.id === 'flute' || inst.id === 'saxophone' || inst.id === 'harmonium'

        if (isSustained) {
          instrumentsEngine.updateContinuousVoice(inst.id, 'vocal', targetFreq, targetMidi, expression)
        } else {
          const prevEntry = lastPluckedVocalRef.current[inst.id]
          const pitchChanged = prevEntry?.midi !== targetMidi
          const dwellReady = !prevEntry || nowMs - prevEntry.at >= 75
          if ((pitchChanged && dwellReady) || (t.onsetDetected && dwellReady)) {
            if (prevEntry && prevEntry.midi !== targetMidi) {
              instrumentsEngine.noteOff(inst.id, `vocal-${prevEntry.midi}`)
            }
            instrumentsEngine.noteOn(inst.id, targetMidi, expression, `vocal-${targetMidi}`)
            lastPluckedVocalRef.current[inst.id] = { midi: targetMidi, at: nowMs }
          }
        }
      }

      setVocalActiveByInst(nextMap)
    },
    [handleHitDrum, ragaOverlayId],
  )

  const startMic = async () => {
    setMicError(null)
    setIsTrackingSong(false)
    setIsTrackingSystem(false)
    autoBufferRef.current = []
    setAutoLocked(false)
    try {
      const ctx = instrumentsEngine.ensureContext()
      await vocalTracker.startMic(ctx, () => settingsRef.current, handleTelemetry)
    } catch (err) {
      setMicError(err instanceof Error ? err.message : 'Microphone access denied.')
    }
  }

  const startSystemAudio = async () => {
    setMicError(null)
    setIsTrackingSong(false)
    autoBufferRef.current = []
    setAutoLocked(false)
    try {
      const ctx = instrumentsEngine.ensureContext()
      await vocalTracker.startSystemAudio(
        ctx,
        () => settingsRef.current,
        handleTelemetry,
        () => {
          setIsTrackingSystem(false)
          setTelemetry(INITIAL_TELEMETRY)
        },
      )
      setIsTrackingSystem(true)
    } catch (err) {
      setIsTrackingSystem(false)
      setMicError(
        err instanceof Error
          ? err.message
          : 'Could not capture YouTube / System Audio. Choose a tab and tick "Share tab audio".',
      )
    }
  }

  const startDemoVocal = async () => {
    setMicError(null)
    setIsTrackingSong(false)
    setIsTrackingSystem(false)
    autoBufferRef.current = []
    setAutoLocked(false)
    const ctx = instrumentsEngine.ensureContext()
    await vocalTracker.startDemoVocal(ctx, () => settingsRef.current, handleTelemetry)
  }

  const startSongFileTracking = async (file: File) => {
    setMicError(null)
    setIsTrackingSystem(false)
    autoBufferRef.current = []
    setAutoLocked(false)
    if (songFileUrl) URL.revokeObjectURL(songFileUrl)
    const url = URL.createObjectURL(file)
    setSongFileUrl(url)
    setSongFileName(file.name)
    setIsTrackingSong(true)
  }

  const attachAndPlaySong = async () => {
    const el = audioElRef.current
    if (!el) return
    const ctx = instrumentsEngine.ensureContext()
    await vocalTracker.startAudioElement(ctx, el, () => settingsRef.current, handleTelemetry)
    if (el.paused) {
      void el.play().catch(() => {})
    }
  }

  const stopTracker = () => {
    vocalTracker.stop()
    setIsTrackingSong(false)
    setIsTrackingSystem(false)
    setAutoLocked(false)
    if (audioElRef.current && !audioElRef.current.paused) {
      audioElRef.current.pause()
    }
    const pitched: InstrumentId[] = ['violin', 'flute', 'saxophone', 'harmonium', 'piano', 'guitar', 'harp']
    pitched.forEach((inst) => {
      instrumentsEngine.noteOff(inst, 'vocal')
      const last = lastPluckedVocalRef.current[inst]
      if (last !== undefined) instrumentsEngine.noteOff(inst, `vocal-${last.midi}`)
    })
    lastPluckedVocalRef.current = {}
    setVocalActiveByInst({})
    setTelemetry(INITIAL_TELEMETRY)
  }

  useEffect(() => {
    const unsub = instrumentsEngine.subscribeSampleStatus((inst, state) => {
      setSampleStates((prev) => ({ ...prev, [inst]: state }))
    })
    // Preload currently visible instrument & default armed voices immediately
    instrumentsEngine.preloadInstrument(activeInstrument)
    for (const [instId, role] of Object.entries(settings.followRoles)) {
      if (role !== 'off') {
        instrumentsEngine.preloadInstrument(instId as InstrumentId)
      }
    }
    return () => {
      unsub()
    }
  }, [activeInstrument, settings.followRoles])

  useEffect(() => {
    return () => {
      vocalTracker.stop()
      instrumentsEngine.stopAllVoices()
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'SELECT' || target.tagName === 'TEXTAREA')) return
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return

      if (e.code === 'KeyZ') {
        setBaseOctave((o) => Math.max(2, o - 1))
        return
      }
      if (e.code === 'KeyX') {
        setBaseOctave((o) => Math.min(6, o + 1))
        return
      }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        setSustain((s) => !s)
        return
      }
      if (e.code === 'Escape') {
        instrumentsEngine.stopAllVoices()
        setManualActiveMidis(new Set())
        return
      }

      const inst = activeInstrumentRef.current
      if (inst === 'drums') {
        const d = KEYBOARD_DRUM_MAP[e.code]
        if (d) {
          e.preventDefault()
          handleHitDrum(d.piece, 0.92)
        }
        return
      }

      const mapping = KEYBOARD_NOTE_MAP[e.code]
      if (mapping) {
        e.preventDefault()
        const midi = (baseOctaveRef.current + 1) * 12 + mapping.offset
        keyPressedMidiRef.current.set(e.code, { instrument: inst, midi })
        handleManualNoteOn(midi, inst)
      }
    }

    const onKeyUp = (e: KeyboardEvent) => {
      const pressed = keyPressedMidiRef.current.get(e.code)
      if (pressed) {
        keyPressedMidiRef.current.delete(e.code)
        handleManualNoteOff(pressed.midi, pressed.instrument)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [handleHitDrum, handleManualNoteOff, handleManualNoteOn])

  const highlightedSwaras = useMemo(() => {
    if (ragaOverlayId === 'none') return undefined
    const r = RAGAS.find((item) => item.id === ragaOverlayId)
    return r ? new Set(r.swaras) : undefined
  }, [ragaOverlayId])

  const activeVocalForSelected = useMemo(
    () => vocalActiveByInst[activeInstrument] ?? new Set<number>(),
    [vocalActiveByInst, activeInstrument],
  )

  const liveSwaraCode = useMemo(() => {
    if (!telemetry.isSinging || telemetry.quantizedMidi === null) return null
    return midiToSwara(telemetry.quantizedMidi, detectedTonic).code
  }, [telemetry.isSinging, telemetry.quantizedMidi, detectedTonic])

  const currentMeta = INSTRUMENTS.find((i) => i.id === activeInstrument) ?? INSTRUMENTS[0]

  return (
    <div className="space-y-5">
      {/* Studio Header + Auto-Detect Song / Sing Tracker (supports drag & drop audio files) */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setIsDraggingSong(true)
        }}
        onDragLeave={() => setIsDraggingSong(false)}
        onDrop={(e) => {
          e.preventDefault()
          setIsDraggingSong(false)
          const f = e.dataTransfer.files?.[0]
          if (f) void startSongFileTracking(f)
        }}
        className={`rounded-3xl border bg-[var(--surface)] p-5 sm:p-6 shadow-sm space-y-4 transition ${
          isDraggingSong ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/30' : 'border-[var(--border)]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-[11px] font-mono-tech uppercase tracking-[0.2em] text-[var(--accent)]">
              Interactive Instrument Studio · Auto-Raga &amp; Song Tracking
            </span>
            <h2 className="font-serif-editorial text-3xl text-[var(--ink)]">
              Play 8 Instruments · Track Singing or Any Song
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={songInputRef}
              type="file"
              accept="audio/*,video/*,.mpeg,.mpg,.mpga,.mp2,.opus,.amr,.3gp,.mp3,.wav,.m4a,.aac,.ogg,.oga,.flac,.webm,.mp4,.mkv,.mov"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void startSongFileTracking(f)
                e.target.value = ''
              }}
            />

            {!telemetry.active || telemetry.isDemo || isTrackingSong || isTrackingSystem ? (
              <button
                type="button"
                onClick={startMic}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-95 transition cursor-pointer"
              >
                <Mic className="h-3.5 w-3.5" />
                Sing / Mic Track
              </button>
            ) : (
              <button
                type="button"
                onClick={stopTracker}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-500 bg-rose-500/15 px-4 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                <MicOff className="h-3.5 w-3.5" />
                Stop Mic
              </button>
            )}

            {!isTrackingSystem ? (
              <button
                type="button"
                onClick={startSystemAudio}
                title="Track YouTube Music, Spotify, or System Audio directly"
                className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/40 bg-indigo-500/10 px-3.5 py-2 text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:border-indigo-500 transition cursor-pointer"
              >
                <MonitorSpeaker className="h-3.5 w-3.5" />
                YouTube / System
              </button>
            ) : (
              <button
                type="button"
                onClick={stopTracker}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-500 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                <MonitorSpeaker className="h-3.5 w-3.5" />
                Stop System Audio
              </button>
            )}

            <button
              type="button"
              onClick={() => songInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-[var(--accent)]" />
              Play Along Song
            </button>

            {!telemetry.isDemo ? (
              <button
                type="button"
                onClick={startDemoVocal}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3.5 py-2 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
              >
                <Sparkles className="h-3.5 w-3.5 text-[var(--accent)]" />
                Demo Singer
              </button>
            ) : (
              <button
                type="button"
                onClick={stopTracker}
                className="inline-flex items-center gap-1.5 rounded-full border border-rose-500 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-300 cursor-pointer"
              >
                <MicOff className="h-3.5 w-3.5" />
                Stop Demo
              </button>
            )}
          </div>
        </div>

        {/* Uploaded Song Live Tracking Bar */}
        {songFileUrl && (
          <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Music2 className="h-4 w-4 text-[var(--accent)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--ink)] truncate max-w-[220px]">
                {songFileName}
              </span>
            </div>
            <audio
              ref={audioElRef}
              controls
              autoPlay
              src={songFileUrl}
              onLoadedData={() => void attachAndPlaySong()}
              onPlay={() => void attachAndPlaySong()}
              className="h-8 flex-1 min-w-[220px]"
            />
            <button
              type="button"
              onClick={stopTracker}
              className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1 text-[11px] font-medium text-[var(--ink)] cursor-pointer"
            >
              Stop Sync
            </button>
          </div>
        )}

        {micError && (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-600 dark:text-rose-300">
            {micError} — Try <strong>Demo Singer</strong> or <strong>Play Along Song</strong> to hear live tracking immediately.
          </div>
        )}

        {/* Live Telemetry + Auto-Raga Quantizer + Ensemble Role Matrix */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-center w-[114px] h-[54px] shrink-0 flex flex-col justify-center">
                <span className="text-[9px] font-mono-tech uppercase text-[var(--ink-muted)] block">
                  Note / Swara
                </span>
                <span className="font-mono-tech text-base font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center justify-center gap-1 whitespace-nowrap">
                  {telemetry.isSinging ? (
                    <>
                      <span>{telemetry.noteName}</span>
                      {liveSwaraCode && (
                        <span className="text-xs opacity-90">
                          (<SwaraGlyph code={liveSwaraCode} />)
                        </span>
                      )}
                    </>
                  ) : (
                    '—'
                  )}
                </span>
              </div>

              <div className="text-xs text-[var(--ink-muted)] min-w-[215px] h-[44px] flex flex-col justify-center">
                <div className="font-mono-tech text-[var(--ink)] font-medium truncate">
                  {telemetry.smoothedFrequency ? `${telemetry.smoothedFrequency.toFixed(1)} Hz` : 'Ready for voice or song'}
                </div>
                <div className="text-[11px] truncate">
                  {autoDetectRaga
                    ? `Auto-Detected: ${detectedRagaLabel} · Sa=${WESTERN_ROOTS[detectedTonic]}`
                    : `Manual Raga Lock · Sa=${WESTERN_ROOTS[detectedTonic]}`}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setAutoDetectRaga((v) => !v)}
                className={`rounded-full border px-3 py-1 text-xs font-mono-tech transition cursor-pointer ${
                  autoDetectRaga
                    ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]'
                }`}
              >
                Auto-Raga: {autoDetectRaga ? 'ON' : 'OFF'}
              </button>

              <label className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1">
                <span className="text-[var(--ink-muted)]">Raga:</span>
                <select
                  aria-label="Raga Swara Highlight Overlay"
                  value={ragaOverlayId}
                  onChange={(e) => {
                    setAutoDetectRaga(false)
                    setRagaOverlayId(e.target.value)
                  }}
                  className="bg-transparent font-mono-tech font-semibold text-[var(--ink)] focus:outline-none cursor-pointer"
                >
                  <option value="none">Chromatic (All 12)</option>
                  {RAGAS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name.replace('Raag ', '')}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="button"
                onClick={() => setSettings((p) => ({ ...p, autoQuantize: !p.autoQuantize }))}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-mono-tech cursor-pointer ${
                  settings.autoQuantize
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]'
                }`}
              >
                {settings.autoQuantize ? 'Raga Snap' : 'Free Glide'}
              </button>

              <button
                type="button"
                onClick={() => setRagaPakadGrooveOn((g) => !g)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-mono-tech cursor-pointer ${
                  ragaPakadGrooveOn
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]'
                }`}
              >
                {ragaPakadGrooveOn ? 'Stop Pakad' : 'Pakad Groove'}
              </button>

              <label className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-mono-tech text-[var(--ink-muted)]">
                <span>{tempoBpm} BPM</span>
                <input
                  type="range"
                  aria-label="Raga accompaniment tempo BPM"
                  min={55}
                  max={150}
                  value={tempoBpm}
                  onChange={(e) => setTempoBpm(Number(e.target.value))}
                  className="w-16 accent-[var(--accent)] cursor-pointer"
                />
              </label>

              <label
                title="Adjust microphone & song tracking sensitivity (lower = picks up quieter vocals)"
                className="flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-[11px] font-mono-tech text-[var(--ink-muted)]"
              >
                <span>Sens</span>
                <input
                  type="range"
                  aria-label="Tracking sensitivity threshold"
                  min={0.003}
                  max={0.025}
                  step={0.001}
                  value={settings.sensitivity}
                  onChange={(e) => setSettings((p) => ({ ...p, sensitivity: Number(e.target.value) }))}
                  className="w-14 accent-[var(--accent)] cursor-pointer"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
            {INSTRUMENTS.map((inst) => {
              const role = settings.followRoles[inst.id]
              return (
                <div
                  key={inst.id}
                  className={`rounded-xl border px-2 py-1.5 transition ${
                    role !== 'off'
                      ? 'border-emerald-500/50 bg-emerald-500/10'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  <span className="text-[10px] font-semibold text-[var(--ink)] block truncate">{inst.shortName}</span>
                  <select
                    aria-label={`Vocal follow role for ${inst.name}`}
                    value={role}
                    onChange={(e) => {
                      const val = e.target.value as VocalFollowRole
                      if (val === 'off') instrumentsEngine.noteOff(inst.id, 'vocal')
                      setSettings((prev) => ({
                        ...prev,
                        followRoles: { ...prev.followRoles, [inst.id]: val },
                      }))
                    }}
                    className="mt-0.5 w-full bg-transparent text-[10px] font-mono-tech text-[var(--ink-muted)] focus:outline-none cursor-pointer"
                  >
                    <option value="off">Off</option>
                    {inst.id === 'drums' ? (
                      <option value="rhythm">Beat</option>
                    ) : (
                      <>
                        <option value="lead">Lead</option>
                        <option value="harmony-3rd">+3rd</option>
                        <option value="harmony-5th">+5th</option>
                        <option value="bass">Bass</option>
                      </>
                    )}
                  </select>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* 8-Instrument Selector Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
        {INSTRUMENTS.map((inst) => {
          const selected = inst.id === activeInstrument
          return (
            <button
              key={inst.id}
              type="button"
              onClick={() => {
                setActiveInstrument(inst.id)
                onActiveInstrumentChange?.(inst.id)
              }}
              className={`rounded-2xl border p-3 flex flex-col items-center text-center transition cursor-pointer ${
                selected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] shadow-sm'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]/60'
              }`}
            >
              <InstrumentArtwork id={inst.id} className="h-8 w-8" />
              <span className="mt-1.5 text-xs font-semibold leading-tight">{inst.shortName}</span>
              <span className="text-[10px] font-mono-tech opacity-65">{inst.family}</span>
            </button>
          )
        })}
      </div>

      {/* Active Instrument Card */}
      <div className="rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)]">
                {currentMeta.family}
              </span>
              {(() => {
                const st = sampleStates[activeInstrument] ?? instrumentsEngine.getSampleStatus(activeInstrument)
                if (st === 'ready') {
                  return (
                    <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-mono-tech font-semibold text-emerald-700 dark:text-emerald-300">
                      Real Studio Samples Active
                    </span>
                  )
                }
                if (st === 'loading') {
                  return (
                    <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[9px] font-mono-tech text-amber-700 dark:text-amber-300">
                      Loading Studio Samples…
                    </span>
                  )
                }
                return null
              })()}
            </div>
            <h3 className="font-serif-editorial text-2xl text-[var(--ink)]">{currentMeta.name}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-[var(--ink-muted)]">
              <Volume2 className="h-3.5 w-3.5 text-[var(--accent)]" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={masterVolume}
                onChange={(e) => setMasterVolume(Number(e.target.value))}
                className="w-16 accent-[var(--accent)] cursor-pointer"
                aria-label="Master Volume"
              />
            </label>

            <label className="flex items-center gap-1.5 text-[var(--ink-muted)]">
              <Sliders className="h-3.5 w-3.5 text-[var(--accent)]" />
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={reverbMix}
                onChange={(e) => setReverbMix(Number(e.target.value))}
                className="w-16 accent-[var(--accent)] cursor-pointer"
                aria-label="Concert Reverb"
              />
            </label>

            <div className="flex items-center gap-1 font-mono-tech">
              <button
                type="button"
                onClick={() => setBaseOctave((o) => Math.max(2, o - 1))}
                className="h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] cursor-pointer"
              >
                -
              </button>
              <span className="px-1.5 text-[11px] font-semibold">C{baseOctave}</span>
              <button
                type="button"
                onClick={() => setBaseOctave((o) => Math.min(6, o + 1))}
                className="h-6 w-6 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] cursor-pointer"
              >
                +
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                instrumentsEngine.stopAllVoices()
                setManualActiveMidis(new Set())
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] px-2.5 py-1 text-[11px] font-mono-tech text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
            >
              <Square className="h-2.5 w-2.5" />
              Stop
            </button>
          </div>
        </div>

        {activeInstrument === 'piano' && (
          <PianoView
            baseOctave={baseOctave}
            sustain={sustain}
            onToggleSustain={() => setSustain((s) => !s)}
            activeManualMidis={manualActiveMidis}
            activeVocalMidis={activeVocalForSelected}
            highlightedSwaras={highlightedSwaras}
            tonicSemitone={detectedTonic}
            onNoteOn={(m) => handleManualNoteOn(m, 'piano')}
            onNoteOff={(m) => handleManualNoteOff(m, 'piano')}
          />
        )}
        {activeInstrument === 'violin' && (
          <ViolinView
            baseOctave={baseOctave}
            activeManualMidis={manualActiveMidis}
            activeVocalMidis={activeVocalForSelected}
            highlightedSwaras={highlightedSwaras}
            tonicSemitone={detectedTonic}
            onNoteOn={(m) => handleManualNoteOn(m, 'violin')}
            onNoteOff={(m) => handleManualNoteOff(m, 'violin')}
          />
        )}
        {activeInstrument === 'harp' && (
          <HarpView
            baseOctave={baseOctave}
            activeManualMidis={manualActiveMidis}
            activeVocalMidis={activeVocalForSelected}
            onNoteOn={(m) => handleManualNoteOn(m, 'harp')}
            onNoteOff={(m) => handleManualNoteOff(m, 'harp')}
          />
        )}
        {activeInstrument === 'guitar' && (
          <GuitarView
            baseOctave={baseOctave}
            activeManualMidis={manualActiveMidis}
            activeVocalMidis={activeVocalForSelected}
            onNoteOn={(m) => handleManualNoteOn(m, 'guitar')}
            onNoteOff={(m) => handleManualNoteOff(m, 'guitar')}
          />
        )}
        {activeInstrument === 'flute' && (
          <FluteView
            baseOctave={baseOctave}
            activeManualMidis={manualActiveMidis}
            activeVocalMidis={activeVocalForSelected}
            onNoteOn={(m) => handleManualNoteOn(m, 'flute')}
            onNoteOff={(m) => handleManualNoteOff(m, 'flute')}
          />
        )}
        {activeInstrument === 'saxophone' && (
          <SaxophoneView
            baseOctave={baseOctave}
            activeManualMidis={manualActiveMidis}
            activeVocalMidis={activeVocalForSelected}
            onNoteOn={(m) => handleManualNoteOn(m, 'saxophone')}
            onNoteOff={(m) => handleManualNoteOff(m, 'saxophone')}
          />
        )}
        {activeInstrument === 'harmonium' && (
          <HarmoniumView
            baseOctave={baseOctave}
            coupler={coupler}
            onToggleCoupler={() => setCoupler((c) => !c)}
            bellowsPressure={bellowsPressure}
            onChangeBellows={setBellowsPressure}
            drones={drones}
            onToggleDrone={toggleDrone}
            activeManualMidis={manualActiveMidis}
            activeVocalMidis={activeVocalForSelected}
            highlightedSwaras={highlightedSwaras}
            tonicSemitone={detectedTonic}
            onNoteOn={(m) => handleManualNoteOn(m, 'harmonium')}
            onNoteOff={(m) => handleManualNoteOff(m, 'harmonium')}
          />
        )}
        {activeInstrument === 'drums' && (
          <DrumsView onHitDrum={(p) => handleHitDrum(p, 0.92)} recentHits={recentDrumHits} />
        )}

        {/* Real-Time Audio Waveform & Harmonic Spectrum */}
        <LiveWaveformCanvas
          getAnalyser={() => instrumentsEngine.getOutputAnalyser()}
          accentColor={currentMeta.accent}
          height={68}
          label={`${currentMeta.name} · Live Waveform`}
        />

        {/* Subtle Keyboard Legend */}
        <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5 text-[var(--accent)]" />
            {activeInstrument === 'drums'
              ? 'SPACE/B Kick · S/J Snare · H/F Hat · O Open · T/Y/U Toms · C/R Cymbals'
              : "Keys A–' White · W/E/T/Y/U/O/P Black · Z/X Octave · Shift Sustain"}
          </span>
          <span className="font-mono-tech">
            <span className="text-[var(--accent)]">●</span> Manual ·{' '}
            <span className="text-emerald-500">●</span> Vocal / Song Tracked
          </span>
        </div>
      </div>
    </div>
  )
}
