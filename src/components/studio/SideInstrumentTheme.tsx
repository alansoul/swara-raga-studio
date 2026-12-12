import type { InstrumentId } from '../../types/studio'

export type SideThemeKind = InstrumentId | 'classical' | 'veena' | 'tabla'

interface SideInstrumentThemeProps {
  theme: SideThemeKind
  rightTheme?: SideThemeKind
}

const THEME_PALETTE: Record<
  SideThemeKind,
  { image: string; accent: string; glow: string; label: string; sub: string; blendWhiteBg?: boolean }
> = {
  classical: {
    image: '/images/instruments/tanpura.jpg',
    accent: '#C86428',
    glow: 'rgba(200, 100, 40, 0.22)',
    label: 'Sitar & Tanpura',
    sub: 'Classical Sanctuary',
  },
  veena: {
    image: '/images/instruments/veena.jpg',
    accent: '#B5632A',
    glow: 'rgba(181, 99, 42, 0.24)',
    label: 'Saraswati Veena',
    sub: 'Heritage Atlas',
  },
  tabla: {
    image: '/images/instruments/tabla_bansuri.jpg',
    accent: '#9E4D2B',
    glow: 'rgba(158, 77, 43, 0.24)',
    label: 'Tabla & Bansuri',
    sub: 'Prahar & Rhythm',
  },
  piano: {
    image: '/images/instruments/piano.jpg',
    accent: '#C88A2B',
    glow: 'rgba(200, 138, 43, 0.22)',
    label: 'Concert Grand',
    sub: 'Fazioli Acoustic',
  },
  violin: {
    image: '/images/instruments/violin.jpg',
    accent: '#9E6B4B',
    glow: 'rgba(158, 107, 75, 0.24)',
    label: 'Baroque Violin',
    sub: 'Carved Ivory Strings',
  },
  harp: {
    image: '/images/instruments/harp.jpg',
    accent: '#B58338',
    glow: 'rgba(181, 131, 56, 0.22)',
    label: 'Celestial Harp',
    sub: 'Gold-Leaf Pedal Harp',
  },
  guitar: {
    image: '/images/instruments/guitar.jpg',
    accent: '#B55B38',
    glow: 'rgba(181, 91, 56, 0.22)',
    label: 'Noir Guitar',
    sub: 'Cutaway & Capo',
  },
  flute: {
    image: '/images/instruments/flute.jpg',
    accent: '#2D6B8E',
    glow: 'rgba(45, 107, 142, 0.22)',
    label: 'Concert Flute',
    sub: 'Silver Boehm Keywork',
  },
  saxophone: {
    image: '/images/instruments/saxophone.jpg',
    accent: '#C48A2B',
    glow: 'rgba(196, 138, 43, 0.24)',
    label: 'Alto Saxophone',
    sub: 'Lacquered Brass Bore',
    blendWhiteBg: true,
  },
  harmonium: {
    image: '/images/instruments/harmonium.jpg',
    accent: '#A64B2A',
    glow: 'rgba(166, 75, 42, 0.24)',
    label: 'Reed Harmonium',
    sub: 'Bellows & Drones',
    blendWhiteBg: true,
  },
  drums: {
    image: '/images/instruments/drums.jpg',
    accent: '#8D3B56',
    glow: 'rgba(141, 59, 86, 0.24)',
    label: 'Acoustic Drums',
    sub: '5-Piece Shell Kit',
  },
}

function SidePhotoCard({
  palette,
  align,
}: {
  palette: (typeof THEME_PALETTE)[SideThemeKind]
  align: 'left' | 'right'
}) {
  const isLeft = align === 'left'
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-y-0 ${
        isLeft ? 'left-0' : 'right-0'
      } z-0 hidden xl:block w-[max(13rem,calc((100vw-60rem)/2))] overflow-hidden select-none`}
    >
      {/* Full-height ambient tonal backdrop from top edge (y=0) to bottom edge */}
      <div
        className="absolute inset-0 transition-all duration-700"
        style={{
          background: isLeft
            ? `linear-gradient(to right, ${palette.glow} 0%, rgba(0,0,0,0) 92%), radial-gradient(circle at 25% 48%, ${palette.glow}, transparent 80%)`
            : `linear-gradient(to left, ${palette.glow} 0%, rgba(0,0,0,0) 92%), radial-gradient(circle at 75% 48%, ${palette.glow}, transparent 80%)`,
        }}
      />

      {/* Edge-to-edge full-viewport photograph dissolving softly toward center main content */}
      <div
        className="relative h-full w-full overflow-hidden"
        style={{
          maskImage: isLeft
            ? 'linear-gradient(to right, rgba(0,0,0,1) 52%, rgba(0,0,0,0.6) 78%, transparent 100%)'
            : 'linear-gradient(to left, rgba(0,0,0,1) 52%, rgba(0,0,0,0.6) 78%, transparent 100%)',
          WebkitMaskImage: isLeft
            ? 'linear-gradient(to right, rgba(0,0,0,1) 52%, rgba(0,0,0,0.6) 78%, transparent 100%)'
            : 'linear-gradient(to left, rgba(0,0,0,1) 52%, rgba(0,0,0,0.6) 78%, transparent 100%)',
        }}
      >
        <img
          src={palette.image}
          alt=""
          className={`h-full w-full object-cover object-center transition-all duration-700 ${
            isLeft ? '' : 'scale-x-[-1]'
          } ${
            palette.blendWhiteBg
              ? 'mix-blend-multiply dark:mix-blend-normal dark:opacity-75'
              : 'opacity-95'
          }`}
        />

        {/* Soft seamless inner-gutter & edge dissolve */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background: isLeft
              ? 'linear-gradient(to right, transparent 46%, var(--bg) 98%), linear-gradient(to bottom, transparent 0%, transparent 90%, var(--bg) 100%)'
              : 'linear-gradient(to left, transparent 46%, var(--bg) 98%), linear-gradient(to bottom, transparent 0%, transparent 90%, var(--bg) 100%)',
          }}
        />
      </div>

      {/* Floating editorial caption anchored cleanly at the lower corner */}
      <div
        className={`absolute bottom-5 ${
          isLeft ? 'left-4 text-left' : 'right-4 text-right'
        } max-w-[11.5rem] rounded-xl border border-[var(--border)]/80 bg-[var(--surface)]/85 px-3 py-1.5 backdrop-blur-md shadow-sm`}
      >
        <span
          className="text-[10px] font-mono-tech uppercase tracking-[0.14em] font-semibold block truncate"
          style={{ color: palette.accent }}
        >
          {palette.label}
        </span>
        <span className="text-[11px] font-serif-editorial italic text-[var(--ink-muted)] block truncate">
          {palette.sub}
        </span>
      </div>
    </div>
  )
}

export function SideInstrumentTheme({ theme, rightTheme }: SideInstrumentThemeProps) {
  const leftPalette = THEME_PALETTE[theme]
  const rightPalette = THEME_PALETTE[rightTheme ?? theme]
  return (
    <>
      <SidePhotoCard palette={leftPalette} align="left" />
      <SidePhotoCard palette={rightPalette} align="right" />
    </>
  )
}
