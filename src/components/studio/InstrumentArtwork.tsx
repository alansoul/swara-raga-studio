import type { InstrumentId } from '../../types/studio'

const IMAGE_MAP: Record<InstrumentId, string> = {
  piano: '/images/instruments/piano.jpg',
  violin: '/images/instruments/violin.jpg',
  harp: '/images/instruments/harp.jpg',
  guitar: '/images/instruments/guitar.jpg',
  flute: '/images/instruments/flute.jpg',
  saxophone: '/images/instruments/saxophone.jpg',
  harmonium: '/images/instruments/harmonium.jpg',
  drums: '/images/instruments/drums.jpg',
}

export function InstrumentArtwork({ id, className = 'w-10 h-10' }: { id: InstrumentId; className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface-soft)] shadow-sm ${className}`}
    >
      <img
        src={IMAGE_MAP[id]}
        alt=""
        loading="lazy"
        className="h-full w-full object-cover"
      />
    </div>
  )
}
