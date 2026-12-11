import { useMemo, useRef } from 'react'
import { KEYBOARD_NOTE_MAP, midiToNoteName } from '../../audio/noteUtils'
import { SWARA_TABLE } from '../../data/ragas'

interface StudioPianoKeyboardProps {
  baseOctave: number
  octaves?: number
  activeManualMidis: Set<number>
  activeVocalMidis: Set<number>
  highlightedSwaras?: Set<number> // semitone offsets 0..11 in selected Raga
  tonicSemitone?: number
  onNoteOn: (midi: number) => void
  onNoteOff: (midi: number) => void
}

export function StudioPianoKeyboard({
  baseOctave,
  octaves = 2,
  activeManualMidis,
  activeVocalMidis,
  highlightedSwaras,
  tonicSemitone = 0,
  onNoteOn,
  onNoteOff,
}: StudioPianoKeyboardProps) {
  const isPointerDownRef = useRef(false)
  const startMidi = (baseOctave + 1) * 12
  const totalSemitones = octaves * 12 + 5

  const keycapByOffset = useMemo(() => {
    const map = new Map<number, string>()
    Object.values(KEYBOARD_NOTE_MAP).forEach(({ offset, label }) => {
      map.set(offset, label)
    })
    return map
  }, [])

  const keys = useMemo(() => {
    const list: Array<{
      midi: number
      offset: number
      isBlack: boolean
      noteName: string
      swaraCode: string
      inRaga: boolean
      keycap?: string
      whiteIndex: number
    }> = []
    let whiteCounter = 0
    for (let i = 0; i < totalSemitones; i++) {
      const midi = startMidi + i
      const pc = midi % 12
      const isBlack = [1, 3, 6, 8, 10].includes(pc)
      const swaraIdx = (((pc - tonicSemitone) % 12) + 12) % 12
      const inRaga = highlightedSwaras ? highlightedSwaras.has(swaraIdx) : false
      list.push({
        midi,
        offset: i,
        isBlack,
        noteName: midiToNoteName(midi),
        swaraCode: SWARA_TABLE[swaraIdx].code,
        inRaga,
        keycap: keycapByOffset.get(i),
        whiteIndex: isBlack ? whiteCounter - 1 : whiteCounter,
      })
      if (!isBlack) whiteCounter++
    }
    return { list, whiteCount: whiteCounter }
  }, [startMidi, totalSemitones, keycapByOffset, highlightedSwaras, tonicSemitone])

  const whiteKeys = keys.list.filter((k) => !k.isBlack)
  const blackKeys = keys.list.filter((k) => k.isBlack)
  const whiteWidthPct = 100 / keys.whiteCount

  return (
    <div
      className="relative w-full select-none overflow-x-auto pb-1"
      onPointerUp={() => {
        isPointerDownRef.current = false
      }}
      onPointerLeave={() => {
        isPointerDownRef.current = false
      }}
    >
      <div className="relative mx-auto min-w-[600px] rounded-2xl border border-[var(--border)] bg-[var(--surface-soft)] p-2.5">
        <div className="relative h-44 sm:h-48 w-full flex">
          {whiteKeys.map((k) => {
            const isManual = activeManualMidis.has(k.midi)
            const isVocal = activeVocalMidis.has(k.midi)
            return (
              <button
                key={k.midi}
                type="button"
                aria-label={`Play ${k.noteName} (${k.swaraCode})`}
                onPointerDown={(e) => {
                  e.preventDefault()
                  isPointerDownRef.current = true
                  onNoteOn(k.midi)
                }}
                onPointerEnter={() => {
                  if (isPointerDownRef.current) onNoteOn(k.midi)
                }}
                onPointerUp={() => onNoteOff(k.midi)}
                onPointerLeave={() => {
                  if (isManual) onNoteOff(k.midi)
                }}
                style={{ width: `${whiteWidthPct}%` }}
                className={`relative h-full border-r border-[var(--border)] first:rounded-l-xl last:rounded-r-xl last:border-r-0 transition-all duration-75 flex flex-col items-center justify-end pb-2.5 cursor-pointer focus:outline-none ${
                  isVocal
                    ? 'bg-emerald-400 text-emerald-950 translate-y-[2px]'
                    : isManual
                      ? 'bg-[var(--accent)] text-white translate-y-[2px]'
                      : 'bg-white dark:bg-[#f4efe6] text-[#2a2520] hover:bg-[#faf4ea]'
                }`}
              >
                {k.inRaga && !isManual && !isVocal && (
                  <span className="mb-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" title="In selected Raga" />
                )}
                <span className="text-[10px] font-mono-tech font-bold opacity-85">
                  {highlightedSwaras ? k.swaraCode : k.noteName}
                </span>
                {k.keycap && (
                  <span className="mt-0.5 text-[9px] font-mono-tech opacity-55">{k.keycap}</span>
                )}
              </button>
            )
          })}

          {blackKeys.map((k) => {
            const leftPct = (k.whiteIndex + 0.68) * whiteWidthPct
            const widthPct = whiteWidthPct * 0.62
            const isManual = activeManualMidis.has(k.midi)
            const isVocal = activeVocalMidis.has(k.midi)
            return (
              <button
                key={k.midi}
                type="button"
                aria-label={`Play ${k.noteName} (${k.swaraCode})`}
                onPointerDown={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  isPointerDownRef.current = true
                  onNoteOn(k.midi)
                }}
                onPointerEnter={(e) => {
                  e.stopPropagation()
                  if (isPointerDownRef.current) onNoteOn(k.midi)
                }}
                onPointerUp={(e) => {
                  e.stopPropagation()
                  onNoteOff(k.midi)
                }}
                onPointerLeave={() => {
                  if (isManual) onNoteOff(k.midi)
                }}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                className={`absolute top-0 z-10 h-[61%] rounded-b-lg border border-black/40 transition-all duration-75 flex flex-col items-center justify-end pb-2 cursor-pointer focus:outline-none ${
                  isVocal
                    ? 'bg-emerald-500 text-white translate-y-[2px]'
                    : isManual
                      ? 'bg-[var(--accent)] text-white translate-y-[2px]'
                      : 'bg-[#1c1a1e] text-[#eae4db] hover:bg-[#2d2930] shadow-md'
                }`}
              >
                {k.inRaga && !isManual && !isVocal && (
                  <span className="mb-1 h-1.5 w-1.5 rounded-full bg-[var(--accent)]" />
                )}
                <span className="text-[9px] font-mono-tech font-semibold opacity-85">
                  {highlightedSwaras ? k.swaraCode : k.keycap ?? ''}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
