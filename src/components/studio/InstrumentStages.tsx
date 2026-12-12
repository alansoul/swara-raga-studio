import { useEffect, useMemo, useRef, useState } from 'react'
import { Play, Square } from 'lucide-react'
import { instrumentsEngine } from '../../audio/instrumentsEngine'
import { midiToFrequency, midiToNoteName } from '../../audio/noteUtils'
import { midiToSwara } from '../../audio/ragaClassifier'
import type { DrumPiece } from '../../types/studio'
import { SwaraGlyph } from '../SwaraNotation'
import { StudioPianoKeyboard } from './StudioPianoKeyboard'

interface CommonPitchedProps {
  baseOctave: number
  activeManualMidis: Set<number>
  activeVocalMidis: Set<number>
  highlightedSwaras?: Set<number>
  tonicSemitone?: number
  onNoteOn: (midi: number) => void
  onNoteOff: (midi: number) => void
}

// 1. GRAND PIANO
export function PianoView({
  sustain,
  onToggleSustain,
  ...rest
}: CommonPitchedProps & { sustain: boolean; onToggleSustain: () => void }) {
  const chords = [
    { label: 'Sa Maj7', notes: [60, 64, 67, 71] },
    { label: 'Yaman Feel', notes: [60, 64, 66, 71] },
    { label: 'Bhupali', notes: [60, 62, 64, 67, 69] },
    { label: 'Malkauns', notes: [60, 63, 65, 68, 70] },
  ]

  const triggerChord = (notes: number[]) => {
    notes.forEach((n, idx) => {
      window.setTimeout(() => {
        rest.onNoteOn(n + (rest.tonicSemitone ?? 0))
        window.setTimeout(() => rest.onNoteOff(n + (rest.tonicSemitone ?? 0)), 620)
      }, idx * 35)
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {chords.map((c) => (
            <button
              key={c.label}
              type="button"
              onClick={() => triggerChord(c.notes)}
              className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1.5 text-xs font-medium text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              {c.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onToggleSustain}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-mono-tech transition cursor-pointer ${
            sustain
              ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
              : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink-muted)]'
          }`}
        >
          Sustain [Shift]: {sustain ? 'ON' : 'OFF'}
        </button>
      </div>

      <StudioPianoKeyboard {...rest} />
    </div>
  )
}

// 2. BAROQUE ORNATE VIOLIN (Interactive SVG + Fretless Gamaka Slide + 4-String Fingerboard)
const VIOLIN_STRINGS = [
  { name: 'G3', openMidi: 55, gauge: 3.2 },
  { name: 'D4', openMidi: 62, gauge: 2.6 },
  { name: 'A4', openMidi: 69, gauge: 2.0 },
  { name: 'E5', openMidi: 76, gauge: 1.5 },
]
const VIOLIN_POS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12]

export function ViolinView({
  activeManualMidis,
  activeVocalMidis,
  highlightedSwaras,
  tonicSemitone = 0,
  onNoteOn,
  onNoteOff,
}: CommonPitchedProps) {
  const [bowMidi, setBowMidi] = useState<number | null>(null)
  const [slidePct, setSlidePct] = useState<number | null>(null)
  const activeRef = useRef<number | null>(null)
  const slideRef = useRef<HTMLDivElement | null>(null)

  const startBow = (midi: number) => {
    if (activeRef.current !== null && activeRef.current !== midi) onNoteOff(activeRef.current)
    activeRef.current = midi
    setBowMidi(midi)
    onNoteOn(midi)
  }

  const stopBow = () => {
    if (activeRef.current !== null) {
      onNoteOff(activeRef.current)
      activeRef.current = null
    }
    if (slidePct !== null) {
      instrumentsEngine.noteOff('violin', 'gamaka-slide')
      setSlidePct(null)
    }
    setBowMidi(null)
  }

  const handleSlideMove = (clientX: number) => {
    if (!slideRef.current) return
    const rect = slideRef.current.getBoundingClientRect()
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    setSlidePct(pct)
    // Continuous fretless range from G3 (55) to E6 (88)
    const midiFloat = 55 + pct * 24
    const freq = midiToFrequency(midiFloat)
    instrumentsEngine.updateContinuousVoice('violin', 'gamaka-slide', freq, Math.round(midiFloat), 0.88)
  }

  const isAnyPlaying = activeManualMidis.size > 0 || activeVocalMidis.size > 0 || bowMidi !== null || slidePct !== null

  return (
    <div
      className="grid gap-5 lg:grid-cols-[210px_1fr] items-stretch select-none"
      onPointerUp={stopBow}
      onPointerLeave={stopBow}
    >
      {/* Minimal Ornate Violin Silhouette */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-4 flex flex-col items-center justify-center">
        <svg viewBox="0 0 150 240" className="h-44 w-auto" aria-hidden="true">
          {/* Neck & Scroll */}
          <rect x="69" y="14" width="12" height="82" rx="4" fill="var(--surface)" stroke="var(--border)" strokeWidth="2" />
          <circle cx="75" cy="14" r="8" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.6" />
          {/* Violin Body */}
          <path
            d="M75 74 C52 74, 38 94, 45 114 C49 125, 43 132, 32 146 C18 162, 22 204, 47 218 C62 226, 88 226, 103 218 C128 204, 132 162, 118 146 C107 132, 101 125, 105 114 C112 94, 98 74, 75 74 Z"
            fill="var(--surface)"
            stroke={isAnyPlaying ? 'var(--accent)' : 'var(--border)'}
            strokeWidth="2.4"
          />
          {/* F-holes */}
          <path d="M56 144 C52 154, 59 164, 54 174" stroke="var(--ink-muted)" strokeWidth="2" strokeLinecap="round" fill="none" />
          <path d="M94 144 C98 154, 91 164, 96 174" stroke="var(--ink-muted)" strokeWidth="2" strokeLinecap="round" fill="none" />
          {/* Bridge & Tailpiece */}
          <rect x="63" y="156" width="24" height="3.5" rx="1" fill="var(--accent)" />
          <path d="M70 182 L80 182 L78 214 L72 214 Z" fill="var(--ink)" opacity="0.75" />
          {/* 4 Vibrating Strings */}
          {VIOLIN_STRINGS.map((s, idx) => {
            const x = 70.5 + idx * 3
            const active = Array.from(activeManualMidis)
              .concat(Array.from(activeVocalMidis))
              .some((m) => m >= s.openMidi && m <= s.openMidi + 12)
            return (
              <line
                key={s.name}
                x1={x}
                y1="20"
                x2={x}
                y2="182"
                stroke={active || slidePct !== null ? 'var(--accent)' : 'var(--ink-muted)'}
                strokeWidth={active ? 2 : 1}
              />
            )
          })}
          {/* Animated Bow */}
          <line
            x1={isAnyPlaying ? '18' : '12'}
            y1="146"
            x2={isAnyPlaying ? '136' : '128'}
            y2="132"
            stroke="var(--accent)"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity={isAnyPlaying ? 0.95 : 0.45}
          />
        </svg>
        <p className="mt-2 text-center text-[11px] text-[var(--ink-muted)] leading-snug">
          Slide on the Gamaka ribbon or bow any string position below.
        </p>
      </div>

      {/* Continuous Gamaka Slide + 4-String Swara Fingerboard */}
      <div className="space-y-3">
        {/* Continuous Fretless Meend / Gamaka Ribbon */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono-tech text-[var(--ink-muted)]">
            <span>FRETLESS GAMAKA / MEEND SLIDE (2 OCTAVES)</span>
            <span>{slidePct !== null ? midiToNoteName(Math.round(55 + slidePct * 24)) : 'Drag smoothly'}</span>
          </div>
          <div
            ref={slideRef}
            onPointerDown={(e) => {
              e.preventDefault()
              handleSlideMove(e.clientX)
            }}
            onPointerMove={(e) => {
              if (e.buttons === 1 && slidePct !== null) handleSlideMove(e.clientX)
            }}
            className="relative h-9 w-full rounded-full border border-[var(--border)] bg-[var(--surface-soft)] cursor-ew-resize overflow-hidden flex items-center px-3"
          >
            <div className="pointer-events-none flex w-full justify-between text-[10px] font-mono-tech text-[var(--ink-muted)]/70">
              <span>G3</span>
              <span>C4</span>
              <span>G4</span>
              <span>C5</span>
              <span>G5</span>
            </div>
            {slidePct !== null && (
              <span
                style={{ left: `${slidePct * 100}%` }}
                className="pointer-events-none absolute top-1/2 h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--accent)] shadow-md"
              />
            )}
          </div>
        </div>

        {/* 4 Strings x 12 Chromatic / Raga Positions */}
        <div className="overflow-x-auto pb-1">
          <div className="min-w-[560px] space-y-2">
            {VIOLIN_STRINGS.slice().reverse().map((str) => (
              <div key={str.name} className="flex items-center gap-2">
                <span className="w-9 shrink-0 text-center rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] py-1.5 text-xs font-mono-tech font-semibold text-[var(--ink)]">
                  {str.name}
                </span>
                <div className="relative flex-1 grid grid-cols-12 gap-1">
                  {VIOLIN_POS.map((semi) => {
                    const midi = str.openMidi + semi
                    const isManual = activeManualMidis.has(midi) || bowMidi === midi
                    const isVocal = activeVocalMidis.has(midi)
                    const { semitone, code } = midiToSwara(midi, tonicSemitone)
                    const inRaga = highlightedSwaras ? highlightedSwaras.has(semitone) : true
                    return (
                      <button
                        key={midi}
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault()
                          startBow(midi)
                        }}
                        onPointerEnter={(e) => {
                          if (e.buttons === 1 || bowMidi !== null) startBow(midi)
                        }}
                        className={`h-10 rounded-lg border text-[10px] font-mono-tech transition cursor-pointer flex flex-col items-center justify-center leading-tight ${
                          isVocal
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : isManual
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                              : inRaga
                                ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]'
                                : 'border-[var(--border)]/60 bg-[var(--surface-soft)]/40 text-[var(--ink-muted)]/55 hover:border-[var(--accent)]'
                        }`}
                      >
                        <SwaraGlyph code={code} />
                        <span className="text-[8px] opacity-65">{midiToNoteName(midi)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

// 3. CELESTIAL HARP
const HARP_DIATONIC = [0, 2, 4, 5, 7, 9, 11]

export function HarpView({ activeManualMidis, activeVocalMidis, onNoteOn, onNoteOff }: CommonPitchedProps) {
  const [chromatic, setChromatic] = useState(false)
  const [plucked, setPlucked] = useState<number | null>(null)
  const sweepingRef = useRef(false)

  const strings = useMemo(() => {
    if (chromatic) return Array.from({ length: 21 }, (_, i) => 55 + i)
    const list: number[] = []
    for (let oct = 3; oct <= 5; oct++) {
      for (const s of HARP_DIATONIC) {
        const m = (oct + 1) * 12 + s
        if (m >= 48 && m <= 84) list.push(m)
      }
    }
    return list
  }, [chromatic])

  const pluck = (midi: number) => {
    setPlucked(midi)
    onNoteOn(midi)
    window.setTimeout(() => {
      setPlucked((c) => (c === midi ? null : c))
      onNoteOff(midi)
    }, 300)
  }

  return (
    <div
      className="space-y-3 select-none"
      onPointerUp={() => {
        sweepingRef.current = false
      }}
      onPointerLeave={() => {
        sweepingRef.current = false
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[var(--ink-muted)]">
          Click or sweep cursor horizontally across strings for harp arpeggios.
        </span>
        <button
          type="button"
          onClick={() => setChromatic((v) => !v)}
          className="rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-mono-tech text-[var(--ink)] hover:border-[var(--accent)] cursor-pointer"
        >
          {chromatic ? 'Chromatic (21)' : 'Diatonic C (21)'}
        </button>
      </div>

      <div className="overflow-x-auto pb-1">
        <div className="min-w-[560px] rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 px-4 py-5 flex items-end justify-between gap-1.5 h-52">
          {strings.map((midi, idx) => {
            const name = midiToNoteName(midi)
            const isManual = activeManualMidis.has(midi) || plucked === midi
            const isVocal = activeVocalMidis.has(midi)
            const hPct = 100 - idx * 1.4
            return (
              <button
                key={midi}
                type="button"
                aria-label={`Pluck harp ${name}`}
                onPointerDown={(e) => {
                  e.preventDefault()
                  sweepingRef.current = true
                  pluck(midi)
                }}
                onPointerEnter={() => {
                  if (sweepingRef.current) pluck(midi)
                }}
                className="flex-1 h-full flex flex-col items-center justify-end cursor-pointer focus:outline-none group"
              >
                <span
                  style={{ height: `${hPct}%` }}
                  className={`w-[3px] rounded-full transition-all ${
                    isVocal
                      ? 'bg-emerald-500 scale-x-150'
                      : isManual
                        ? 'bg-[var(--accent)] scale-x-150'
                        : 'bg-[var(--ink-muted)]/45 group-hover:bg-[var(--accent)]'
                  }`}
                />
                <span className="mt-1.5 text-[9px] font-mono-tech text-[var(--ink-muted)]">{name}</span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// 4. NOIR ACOUSTIC GUITAR
const GUITAR_STRINGS = [
  { label: 'E2', baseMidi: 40 },
  { label: 'A2', baseMidi: 45 },
  { label: 'D3', baseMidi: 50 },
  { label: 'G3', baseMidi: 55 },
  { label: 'B3', baseMidi: 59 },
  { label: 'E4', baseMidi: 64 },
]

const CHORDS: Array<{ name: string; offsets: Array<number | null> }> = [
  { name: 'C Maj', offsets: [null, 3, 2, 0, 1, 0] },
  { name: 'G Maj', offsets: [3, 2, 0, 0, 0, 3] },
  { name: 'A Min', offsets: [null, 0, 2, 2, 1, 0] },
  { name: 'F Maj', offsets: [1, 3, 3, 2, 1, 1] },
  { name: 'E Min', offsets: [0, 2, 2, 0, 0, 0] },
  { name: 'D Maj', offsets: [null, null, 0, 2, 3, 2] },
]

export function GuitarView({ activeManualMidis, activeVocalMidis, onNoteOn, onNoteOff }: CommonPitchedProps) {
  const [capo, setCapo] = useState(0)
  const [chordName, setChordName] = useState('E Min')
  const strummingRef = useRef(false)

  const pluck = (strIdx: number, fretOffset: number) => {
    const midi = GUITAR_STRINGS[strIdx].baseMidi + capo + fretOffset
    onNoteOn(midi)
    window.setTimeout(() => onNoteOff(midi), 320)
  }

  const strumChord = (c: (typeof CHORDS)[number]) => {
    setChordName(c.name)
    let delay = 0
    c.offsets.forEach((f, idx) => {
      if (f === null) return
      window.setTimeout(() => pluck(idx, f), delay)
      delay += 38
    })
  }

  const activeShape = CHORDS.find((c) => c.name === chordName) ?? CHORDS[4]

  return (
    <div
      className="space-y-4 select-none"
      onPointerUp={() => {
        strummingRef.current = false
      }}
      onPointerLeave={() => {
        strummingRef.current = false
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {CHORDS.map((c) => (
            <button
              key={c.name}
              type="button"
              onClick={() => strumChord(c)}
              className={`rounded-full border px-3 py-1 text-xs font-mono-tech transition cursor-pointer ${
                chordName === c.name
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink)]'
              }`}
            >
              {c.name}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-3 py-1 text-xs font-mono-tech">
          <span className="text-[var(--ink-muted)]">Capo:</span>
          <input
            type="range"
            min={0}
            max={7}
            value={capo}
            onChange={(e) => setCapo(Number(e.target.value))}
            className="w-20 accent-[var(--accent)] cursor-pointer"
          />
          <span className="font-bold text-[var(--accent)]">{capo}</span>
        </label>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_190px]">
        <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/60 p-3">
          <div className="min-w-[520px] space-y-1.5">
            {GUITAR_STRINGS.slice()
              .reverse()
              .map((str, revIdx) => {
                const strIdx = GUITAR_STRINGS.length - 1 - revIdx
                return (
                  <div key={str.label} className="grid grid-cols-10 gap-1">
                    {Array.from({ length: 10 }, (_, fret) => {
                      const midi = str.baseMidi + capo + fret
                      const isManual = activeManualMidis.has(midi)
                      const isVocal = activeVocalMidis.has(midi)
                      const isChord = activeShape.offsets[strIdx] === fret
                      return (
                        <button
                          key={fret}
                          type="button"
                          onPointerDown={(e) => {
                            e.preventDefault()
                            pluck(strIdx, fret)
                          }}
                          className={`h-8 rounded-lg border text-[10px] font-mono-tech transition cursor-pointer ${
                            isVocal
                              ? 'border-emerald-500 bg-emerald-500 text-white'
                              : isManual
                                ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                                : isChord
                                  ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:border-[var(--accent)]'
                          }`}
                        >
                          {midiToNoteName(midi)}
                        </button>
                      )
                    })}
                  </div>
                )
              })}
          </div>
        </div>

        {/* Strum Zone */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-3 flex flex-col justify-between">
          <span className="text-[10px] font-mono-tech uppercase tracking-wider text-[var(--ink-muted)] text-center">
            Swipe to Strum ({chordName})
          </span>
          <div className="my-2 flex flex-col gap-2">
            {GUITAR_STRINGS.slice()
              .reverse()
              .map((str, revIdx) => {
                const strIdx = GUITAR_STRINGS.length - 1 - revIdx
                const fretOffset = activeShape.offsets[strIdx] ?? 0
                return (
                  <button
                    key={str.label}
                    type="button"
                    aria-label={`Strum ${str.label}`}
                    onPointerDown={(e) => {
                      e.preventDefault()
                      strummingRef.current = true
                      pluck(strIdx, fretOffset)
                    }}
                    onPointerEnter={() => {
                      if (strummingRef.current) pluck(strIdx, fretOffset)
                    }}
                    className="h-4 flex items-center cursor-pointer group focus:outline-none"
                  >
                    <span className="h-[2px] w-full rounded-full bg-[var(--ink-muted)]/45 group-hover:bg-[var(--accent)] transition" />
                  </button>
                )
              })}
          </div>
        </div>
      </div>
    </div>
  )
}

// 5. CONCERT FLUTE
const FLUTE_OFFSETS = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24]

export function FluteView({ baseOctave, activeManualMidis, activeVocalMidis, onNoteOn, onNoteOff }: CommonPitchedProps) {
  const [held, setHeld] = useState<number | null>(null)
  const slidingRef = useRef(false)
  const startMidi = Math.max(60, (baseOctave + 1) * 12)

  const blow = (midi: number) => {
    if (held !== null && held !== midi) onNoteOff(held)
    setHeld(midi)
    onNoteOn(midi)
  }

  const stop = () => {
    if (held !== null) {
      onNoteOff(held)
      setHeld(null)
    }
    slidingRef.current = false
  }

  return (
    <div className="space-y-3 select-none" onPointerUp={stop} onPointerLeave={stop}>
      <p className="text-xs text-[var(--ink-muted)]">
        Hold or slide across silver tone keys for smooth Bansuri / Boehm flute legato.
      </p>
      <div className="overflow-x-auto pb-1">
        <div className="min-w-[600px] rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-5 py-3 flex items-center justify-between gap-2">
          {FLUTE_OFFSETS.map((semi) => {
            const midi = startMidi + semi
            const isManual = activeManualMidis.has(midi) || held === midi
            const isVocal = activeVocalMidis.has(midi)
            return (
              <button
                key={midi}
                type="button"
                onPointerDown={(e) => {
                  e.preventDefault()
                  slidingRef.current = true
                  blow(midi)
                }}
                onPointerEnter={() => {
                  if (slidingRef.current) blow(midi)
                }}
                className={`h-11 w-10 shrink-0 rounded-full border text-[11px] font-mono-tech font-semibold transition cursor-pointer ${
                  isVocal
                    ? 'border-emerald-500 bg-emerald-500 text-white'
                    : isManual
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)]'
                }`}
              >
                {midiToNoteName(midi)}
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// 6. ALTO SAXOPHONE
const SAX_OFFSETS = [0, 2, 3, 4, 5, 7, 9, 10, 11, 12, 14, 15, 16, 17, 19]

export function SaxophoneView({ baseOctave, activeManualMidis, activeVocalMidis, onNoteOn, onNoteOff }: CommonPitchedProps) {
  const [held, setHeld] = useState<number | null>(null)
  const draggingRef = useRef(false)
  const rootMidi = Math.max(48, baseOctave * 12)

  const press = (midi: number) => {
    if (held !== null && held !== midi) onNoteOff(held)
    setHeld(midi)
    onNoteOn(midi)
  }

  const release = () => {
    if (held !== null) {
      onNoteOff(held)
      setHeld(null)
    }
    draggingRef.current = false
  }

  return (
    <div className="space-y-3 select-none" onPointerUp={release} onPointerLeave={release}>
      <p className="text-xs text-[var(--ink-muted)]">
        Hold or slide across brass pearl key pads for warm conical reed saxophone tones.
      </p>
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
        {SAX_OFFSETS.map((semi) => {
          const midi = rootMidi + semi
          const isManual = activeManualMidis.has(midi) || held === midi
          const isVocal = activeVocalMidis.has(midi)
          return (
            <button
              key={midi}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                draggingRef.current = true
                press(midi)
              }}
              onPointerEnter={() => {
                if (draggingRef.current) press(midi)
              }}
              className={`rounded-2xl border py-3.5 text-xs font-mono-tech font-semibold transition cursor-pointer ${
                isVocal
                  ? 'border-emerald-500 bg-emerald-500 text-white'
                  : isManual
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface-soft)]/70 text-[var(--ink)] hover:border-[var(--accent)]'
              }`}
            >
              {midiToNoteName(midi)}
            </button>
          )
        })}
      </div>
    </div>
  )
}

// 7. CLASSICAL REED HARMONIUM
export function HarmoniumView({
  coupler,
  onToggleCoupler,
  bellowsPressure,
  onChangeBellows,
  drones,
  onToggleDrone,
  ...rest
}: CommonPitchedProps & {
  coupler: boolean
  onToggleCoupler: () => void
  bellowsPressure: number
  onChangeBellows: (val: number) => void
  drones: Record<number, boolean>
  onToggleDrone: (midi: number) => void
}) {
  const droneStops = [
    { label: 'Sa Drone', midi: 48 },
    { label: 'Pa Drone', midi: 55 },
    { label: 'High Sa', midi: 60 },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)]/70 p-3">
        <div className="flex flex-wrap items-center gap-2">
          {droneStops.map((d) => {
            const on = !!drones[d.midi]
            return (
              <button
                key={d.midi}
                type="button"
                onClick={() => onToggleDrone(d.midi)}
                className={`rounded-full border px-3 py-1 text-xs font-mono-tech transition cursor-pointer ${
                  on
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                    : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink)]'
                }`}
              >
                {d.label}
              </button>
            )
          })}
          <button
            type="button"
            onClick={onToggleCoupler}
            className={`rounded-full border px-3 py-1 text-xs font-mono-tech transition cursor-pointer ${
              coupler
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)]'
            }`}
          >
            Coupler: {coupler ? 'ON' : 'OFF'}
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs font-mono-tech text-[var(--ink-muted)]">
          <span>Bellows</span>
          <input
            type="range"
            min={0.25}
            max={1.15}
            step={0.05}
            value={bellowsPressure}
            onChange={(e) => onChangeBellows(Number(e.target.value))}
            className="w-24 accent-[var(--accent)] cursor-pointer"
          />
        </label>
      </div>

      <StudioPianoKeyboard {...rest} />
    </div>
  )
}

// 8. ACOUSTIC DRUM KIT
type GrooveId = 'off' | 'rock' | 'lofi' | 'waltz' | 'jazz'

const GROOVES: Record<GrooveId, { label: string; bpm: number; steps: Array<DrumPiece[]> }> = {
  off: { label: 'Off', bpm: 100, steps: [] },
  rock: {
    label: 'Rock',
    bpm: 108,
    steps: [
      ['kick', 'hihat-closed'], [], ['hihat-closed'], [], ['snare', 'hihat-closed'], [], ['hihat-closed'], ['kick'],
      ['kick', 'hihat-closed'], [], ['kick', 'hihat-closed'], [], ['snare', 'hihat-closed'], [], ['hihat-open'], [],
    ],
  },
  lofi: {
    label: 'Chill',
    bpm: 84,
    steps: [
      ['kick', 'hihat-closed'], [], ['hihat-closed'], ['kick'], ['snare', 'hihat-closed'], [], ['hihat-closed'], [],
      ['hihat-closed'], ['kick'], ['kick', 'hihat-closed'], [], ['snare', 'hihat-closed'], [], ['hihat-closed'], [],
    ],
  },
  waltz: {
    label: '3/4 Waltz',
    bpm: 104,
    steps: [
      ['kick', 'ride'], [], ['ride'], ['snare', 'hihat-closed'], ['ride'], [],
      ['snare', 'hihat-closed'], ['ride'], [], ['kick', 'ride'], [], ['ride'],
    ],
  },
  jazz: {
    label: 'Jazz',
    bpm: 122,
    steps: [
      ['ride', 'kick'], [], ['ride'], ['hihat-closed'], ['ride', 'snare'], [],
      ['ride'], ['ride'], ['ride', 'hihat-closed'], [], ['ride'], ['kick'],
    ],
  },
}

const DRUM_PADS: Array<{ piece: DrumPiece; label: string; keyLabel: string; span?: string }> = [
  { piece: 'crash', label: 'Crash', keyLabel: 'C' },
  { piece: 'ride', label: 'Ride', keyLabel: 'R' },
  { piece: 'hihat-closed', label: 'Closed Hat', keyLabel: 'H / F' },
  { piece: 'hihat-open', label: 'Open Hat', keyLabel: 'O' },
  { piece: 'tom-high', label: 'High Tom', keyLabel: 'T' },
  { piece: 'tom-mid', label: 'Mid Tom', keyLabel: 'Y' },
  { piece: 'tom-floor', label: 'Floor Tom', keyLabel: 'U' },
  { piece: 'snare', label: 'Snare', keyLabel: 'S / J' },
  { piece: 'kick', label: 'Bass Kick', keyLabel: 'SPACE / B', span: 'col-span-2 sm:col-span-4' },
]

export function DrumsView({
  onHitDrum,
  recentHits,
}: {
  onHitDrum: (piece: DrumPiece) => void
  recentHits: Partial<Record<DrumPiece, number>>
}) {
  const [groove, setGroove] = useState<GrooveId>('off')
  const [nowTick, setNowTick] = useState(0)

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 60)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (groove === 'off') return
    const cfg = GROOVES[groove]
    const stepMs = Math.round((60 / cfg.bpm / 4) * 1000)
    let step = 0
    const timer = window.setInterval(() => {
      cfg.steps[step % cfg.steps.length]?.forEach((p) => onHitDrum(p))
      step++
    }, stepMs)
    return () => clearInterval(timer)
  }, [groove, onHitDrum])

  return (
    <div className="space-y-4 select-none">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[var(--ink-muted)]">Tap pads or use keyboard hotkeys.</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(GROOVES) as GrooveId[]).map((gId) => (
            <button
              key={gId}
              type="button"
              onClick={() => setGroove(gId)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-mono-tech transition cursor-pointer ${
                groove === gId
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white'
                  : 'border-[var(--border)] bg-[var(--surface-soft)] text-[var(--ink)]'
              }`}
            >
              {gId === 'off' ? <Square className="h-3 w-3" /> : <Play className="h-3 w-3" />}
              {GROOVES[gId].label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {DRUM_PADS.map((pad) => {
          const hit = nowTick - (recentHits[pad.piece] ?? 0) < 200
          return (
            <button
              key={pad.piece}
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                onHitDrum(pad.piece)
              }}
              className={`rounded-2xl border py-4 px-3 flex flex-col items-center justify-center transition cursor-pointer ${
                pad.span ?? ''
              } ${
                hit
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-white scale-[0.97]'
                  : 'border-[var(--border)] bg-[var(--surface-soft)]/70 text-[var(--ink)] hover:border-[var(--accent)]'
              }`}
            >
              <span className="text-xs font-semibold">{pad.label}</span>
              <span className="mt-1 text-[10px] font-mono-tech opacity-70">{pad.keyLabel}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
