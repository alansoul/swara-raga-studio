import type { InstrumentId } from '../../types/studio'

export type SideThemeKind = InstrumentId | 'classical'

interface SideInstrumentThemeProps {
  theme: SideThemeKind
}

const THEME_PALETTE: Record<SideThemeKind, { accent: string; glow: string; label: string; sub: string }> = {
  classical: { accent: '#C86428', label: 'Tanpura & Swara', glow: 'rgba(200, 100, 40, 0.22)', sub: 'Classical Resonance' },
  piano: { accent: '#C88A2B', glow: 'rgba(200, 138, 43, 0.22)', label: 'Concert Grand', sub: '88-Key Acoustic' },
  violin: { accent: '#9E6B4B', glow: 'rgba(158, 107, 75, 0.24)', label: 'Baroque Violin', sub: 'Bowed Strings' },
  harp: { accent: '#2B7A6B', glow: 'rgba(43, 122, 107, 0.22)', label: 'Celestial Harp', sub: 'Plucked Arpeggios' },
  guitar: { accent: '#B55B38', glow: 'rgba(181, 91, 56, 0.22)', label: 'Noir Guitar', sub: 'Mahogany Cutaway' },
  flute: { accent: '#2D6B8E', glow: 'rgba(45, 107, 142, 0.22)', label: 'Concert Flute', sub: 'Silver Boehm Bore' },
  saxophone: { accent: '#C48A2B', glow: 'rgba(196, 138, 43, 0.24)', label: 'Alto Saxophone', sub: 'Conical Brass Reed' },
  harmonium: { accent: '#A64B2A', glow: 'rgba(166, 75, 42, 0.24)', label: 'Reed Harmonium', sub: 'Bellows & Drones' },
  drums: { accent: '#8D3B56', glow: 'rgba(141, 59, 86, 0.24)', label: 'Acoustic Drums', sub: '5-Piece Kit' },
}

function RichInstrumentIllustration({ theme }: { theme: SideThemeKind }) {
  switch (theme) {
    case 'piano':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <defs>
            <linearGradient id="pianoLid" x1="0" y1="60" x2="180" y2="380" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#26232D" />
              <stop offset="55%" stopColor="#17151B" />
              <stop offset="100%" stopColor="#0D0C10" />
            </linearGradient>
            <linearGradient id="pianoGold" x1="0" y1="100" x2="160" y2="300" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5D57A" />
              <stop offset="100%" stopColor="#B88424" />
            </linearGradient>
          </defs>
          <path d="M-10 75 C108 75, 195 142, 182 232 C174 302, 118 318, 118 392 L-10 392 Z" fill="url(#pianoLid)" stroke="url(#pianoGold)" strokeWidth="3" />
          {/* Gold Soundboard Harp */}
          <path d="M12 118 C85 122, 145 168, 140 232 C135 280, 96 296, 96 360 L12 360 Z" fill="url(#pianoGold)" opacity="0.28" stroke="#E8BE5E" strokeWidth="1.5" />
          {Array.from({ length: 10 }).map((_, i) => (
            <line key={i} x1={20 + i * 11} y1={130 + i * 5} x2={20 + i * 8} y2="360" stroke="#F0CC74" strokeWidth="1" opacity="0.7" />
          ))}
          {/* Ivory & Ebony Keyboard */}
          <rect x="-4" y="388" width="212" height="72" rx="6" fill="#FAF2E4" stroke="#B88424" strokeWidth="2.5" />
          {Array.from({ length: 13 }).map((_, i) => (
            <line key={i} x1={12 + i * 16} y1="388" x2={12 + i * 16} y2="460" stroke="#C9BFA9" strokeWidth="1" />
          ))}
          {[6, 22, 54, 70, 86, 118, 134, 166, 182].map((x) => (
            <rect key={x} x={x} y="388" width="10" height="44" rx="2" fill="#1B1920" />
          ))}
        </svg>
      )

    case 'violin':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <defs>
            <linearGradient id="violinIvory" x1="30" y1="100" x2="210" y2="380" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FAF2EA" />
              <stop offset="55%" stopColor="#E9D6C5" />
              <stop offset="100%" stopColor="#C8AD99" />
            </linearGradient>
          </defs>
          {/* Neck & Scroll */}
          <rect x="108" y="32" width="18" height="108" rx="6" fill="#B68B70" stroke="#7A523B" strokeWidth="2" />
          <circle cx="117" cy="30" r="13" fill="#EFE2D6" stroke="#8C624A" strokeWidth="2" />
          {[42, 60].map((y) => (
            <g key={y}>
              <circle cx="96" cy={y} r="5" fill="#F7EFE6" stroke="#8C624A" strokeWidth="1.5" />
              <circle cx="138" cy={y} r="5" fill="#F7EFE6" stroke="#8C624A" strokeWidth="1.5" />
            </g>
          ))}
          {/* Ornate Baroque Body */}
          <path
            d="M117 112 C78 112, 55 147, 67 182 C74 202, 63 214, 45 238 C21 268, 28 344, 73 370 C99 384, 135 384, 161 370 C206 344, 213 268, 189 238 C171 214, 160 202, 167 182 C179 147, 156 112, 117 112 Z"
            fill="url(#violinIvory)"
            stroke="#9B7761"
            strokeWidth="3"
          />
          {/* Carved Filigree Flourishes */}
          <path d="M76 144 C84 166, 94 176, 96 196 M158 144 C150 166, 140 176, 138 196" stroke="#9B7761" strokeWidth="2.5" opacity="0.7" />
          <path d="M56 306 C65 336, 84 352, 98 354 M178 306 C169 336, 150 352, 136 354" stroke="#9B7761" strokeWidth="2.8" opacity="0.7" />
          {/* F-holes */}
          <path d="M84 235 C76 254, 88 272, 80 290" stroke="#36241B" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M150 235 C158 254, 146 272, 154 290" stroke="#36241B" strokeWidth="3.2" strokeLinecap="round" />
          {/* Bridge & Tailpiece */}
          <rect x="97" y="256" width="40" height="6" rx="2" fill="#A67E65" />
          <path d="M108 296 L126 296 L122 360 L112 360 Z" fill="#C9CDD8" stroke="#6E7485" strokeWidth="1.8" />
          {/* 4 Strings */}
          {[110, 114.5, 119, 123.5].map((x) => (
            <line key={x} x1={x} y1="42" x2={x} y2="305" stroke="#C88A2B" strokeWidth="1.2" />
          ))}
          {/* Bow */}
          <line x1="6" y1="302" x2="232" y2="196" stroke="#8E4E24" strokeWidth="3.2" strokeLinecap="round" />
          <line x1="8" y1="306" x2="234" y2="200" stroke="#FFFDF8" strokeWidth="1.2" />
        </svg>
      )

    case 'harp':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <defs>
            <linearGradient id="harpFrame" x1="30" y1="60" x2="220" y2="460" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#94E2D5" />
              <stop offset="50%" stopColor="#2E8B7A" />
              <stop offset="100%" stopColor="#1B574C" />
            </linearGradient>
          </defs>
          <path
            d="M42 456 L42 92 C42 62, 84 50, 116 80 C156 116, 200 116, 226 78 C236 130, 208 232, 192 456 H42 Z"
            fill="rgba(43, 122, 107, 0.14)"
            stroke="url(#harpFrame)"
            strokeWidth="7"
            strokeLinejoin="round"
          />
          {Array.from({ length: 14 }).map((_, i) => (
            <line
              key={i}
              x1={60 + i * 10}
              y1={84 + (i < 6 ? i * 3 : (14 - i) * 3)}
              x2={60 + i * 10}
              y2="452"
              stroke={i % 4 === 0 ? '#D94F62' : '#D4AF37'}
              strokeWidth="1.4"
            />
          ))}
          <rect x="30" y="452" width="176" height="16" rx="6" fill="url(#harpFrame)" />
        </svg>
      )

    case 'guitar':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          {/* Neck + Capo */}
          <rect x="106" y="22" width="22" height="190" rx="4" fill="#231D22" stroke="#C86428" strokeWidth="1.8" />
          <rect x="96" y="74" width="42" height="9" rx="4" fill="#EAE4DB" stroke="#574D47" strokeWidth="1.5" />
          {/* Matte Black Body */}
          <path
            d="M117 166 C74 166, 52 200, 64 234 C68 252, 32 278, 32 336 C32 404, 74 448, 120 448 C166 448, 208 404, 208 336 C208 280, 176 254, 170 234 C166 210, 196 194, 178 170 C164 158, 136 166, 117 166 Z"
            fill="#17151B"
            stroke="#D47438"
            strokeWidth="2.8"
          />
          {/* White Tribal Accent & Soundhole */}
          <path d="M62 292 C52 324, 62 362, 82 378 M174 300 C184 328, 172 362, 156 378" stroke="#F4EFE6" strokeWidth="2.5" strokeLinecap="round" opacity="0.8" />
          <circle cx="118" cy="268" r="31" fill="#09080C" stroke="#F4EFE6" strokeWidth="2.2" />
          <rect x="92" y="346" width="52" height="14" rx="3" fill="#322927" stroke="#D47438" strokeWidth="1.4" />
          {[110, 113.5, 117, 120.5, 124].map((x) => (
            <line key={x} x1={x} y1="26" x2={x} y2="352" stroke="#E5C17B" strokeWidth="1.1" />
          ))}
        </svg>
      )

    case 'flute':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <defs>
            <linearGradient id="silverFlute" x1="80" y1="60" x2="155" y2="480" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F5FAFF" />
              <stop offset="50%" stopColor="#A6BED4" />
              <stop offset="100%" stopColor="#657D96" />
            </linearGradient>
          </defs>
          <rect x="98" y="42" width="26" height="450" rx="13" transform="rotate(14 111 267)" fill="url(#silverFlute)" stroke="#486178" strokeWidth="2" />
          {[140, 185, 230, 275, 320, 365, 410].map((y, idx) => (
            <circle key={y} cx={128 - idx * 7} cy={y} r="7.5" fill="#EFF6FC" stroke="#364C61" strokeWidth="2" />
          ))}
        </svg>
      )

    case 'saxophone':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <defs>
            <linearGradient id="saxBrass" x1="40" y1="80" x2="220" y2="420" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FFE8A3" />
              <stop offset="48%" stopColor="#D6992C" />
              <stop offset="100%" stopColor="#7C510B" />
            </linearGradient>
          </defs>
          <path d="M40 94 L66 104 L74 118 L48 110 Z" fill="#1A181D" />
          <path
            d="M66 96 L96 106 L126 312 C133 366, 168 376, 186 342 L198 288 L236 304 L212 386 C186 446, 100 448, 86 364 L64 116 Z"
            fill="url(#saxBrass)"
            stroke="#FFF2C7"
            strokeWidth="2.2"
          />
          <ellipse cx="216" cy="296" rx="22" ry="9" transform="rotate(20 216 296)" fill="#633F06" stroke="#FFE9A8" strokeWidth="2.5" />
          {[168, 200, 232, 264, 296].map((y, idx) => (
            <circle key={y} cx={92 + idx * 5} cy={y} r="7" fill="#FFFDF7" stroke="#784E0D" strokeWidth="1.6" />
          ))}
        </svg>
      )

    case 'harmonium':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <path d="M26 184 L76 122 L226 122 L190 184 Z" fill="#2A3170" stroke="#A64B2A" strokeWidth="2.2" />
          <path d="M52 152 L208 152 M64 136 L218 136 M40 168 L198 168" stroke="#B6C0FF" strokeWidth="1.4" opacity="0.6" />
          <rect x="20" y="184" width="190" height="154" rx="10" fill="#3B1D16" stroke="#C86428" strokeWidth="2.5" />
          <rect x="38" y="206" width="154" height="46" rx="4" fill="#FAF2E4" stroke="#8C4828" strokeWidth="1.5" />
          {[52, 74, 104, 126, 148].map((x) => (
            <rect key={x} x={x} y="206" width="10" height="26" rx="1" fill="#181312" />
          ))}
          {[54, 84, 114, 144, 174].map((cx) => (
            <circle key={cx} cx={cx} cy="294" r="8" fill="#F2DEC7" stroke="#C86428" strokeWidth="1.8" />
          ))}
        </svg>
      )

    case 'drums':
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <ellipse cx="62" cy="140" rx="42" ry="16" fill="#E8C266" stroke="#8F6715" strokeWidth="2.2" />
          <ellipse cx="192" cy="150" rx="46" ry="17" fill="#E8C266" stroke="#8F6715" strokeWidth="2.2" />
          <circle cx="118" cy="310" r="84" fill="#5D1622" stroke="#C86428" strokeWidth="3.5" />
          <circle cx="118" cy="310" r="64" fill="#191518" stroke="#FAF2E4" strokeWidth="2.2" />
          <circle cx="72" cy="208" r="32" fill="#7D202F" stroke="#FAF2E4" strokeWidth="2.5" />
          <circle cx="164" cy="208" r="32" fill="#7D202F" stroke="#FAF2E4" strokeWidth="2.5" />
          <circle cx="48" cy="288" r="30" fill="#ECE4D8" stroke="#7D202F" strokeWidth="3" />
          <circle cx="192" cy="294" r="34" fill="#7D202F" stroke="#FAF2E4" strokeWidth="2.5" />
        </svg>
      )

    default:
      return (
        <svg viewBox="0 0 260 540" fill="none" className="w-full h-full drop-shadow-xl">
          <defs>
            <linearGradient id="tanpuraBody" x1="40" y1="220" x2="180" y2="430" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#DF8A4E" />
              <stop offset="55%" stopColor="#A64B24" />
              <stop offset="100%" stopColor="#5C2410" />
            </linearGradient>
          </defs>
          <circle cx="114" cy="338" r="76" fill="url(#tanpuraBody)" stroke="#E3B36E" strokeWidth="3" />
          <circle cx="114" cy="338" r="64" fill="none" stroke="#F4DFC1" strokeWidth="1.2" opacity="0.55" />
          <rect x="103" y="42" width="22" height="225" rx="8" fill="#8C3E1C" stroke="#E3B36E" strokeWidth="2" />
          <rect x="94" y="348" width="40" height="8" rx="3" fill="#FAF2E4" />
          {[108, 112, 116, 120].map((x) => (
            <line key={x} x1={x} y1="54" x2={x} y2="352" stroke="#F5DDA0" strokeWidth="1.2" />
          ))}
        </svg>
      )
  }
}

export function SideInstrumentTheme({ theme }: SideInstrumentThemeProps) {
  const palette = THEME_PALETTE[theme]

  return (
    <>
      {/* Left Side Instrument Showcase */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 left-0 z-0 hidden xl:flex w-44 2xl:w-64 flex-col justify-center overflow-hidden select-none"
      >
        <div
          className="absolute inset-0 transition-colors duration-700"
          style={{
            background: `radial-gradient(circle at 30% 50%, ${palette.glow}, transparent 75%)`,
          }}
        />
        <div
          className="relative h-[420px] w-full px-1.5 opacity-85 dark:opacity-90 transition-all duration-500"
          style={{
            maskImage: 'linear-gradient(to right, rgba(0,0,0,1) 66%, rgba(0,0,0,0.45) 92%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to right, rgba(0,0,0,1) 66%, rgba(0,0,0,0.45) 92%, transparent 100%)',
          }}
        >
          <RichInstrumentIllustration theme={theme} />
        </div>
        <div className="relative px-3 -mt-3">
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

      {/* Right Side Instrument Showcase */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-y-0 right-0 z-0 hidden xl:flex w-44 2xl:w-64 flex-col justify-center overflow-hidden select-none"
      >
        <div
          className="absolute inset-0 transition-colors duration-700"
          style={{
            background: `radial-gradient(circle at 70% 50%, ${palette.glow}, transparent 75%)`,
          }}
        />
        <div
          className="relative h-[420px] w-full px-1.5 opacity-85 dark:opacity-90 scale-x-[-1] transition-all duration-500"
          style={{
            maskImage: 'linear-gradient(to right, rgba(0,0,0,1) 66%, rgba(0,0,0,0.45) 92%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to right, rgba(0,0,0,1) 66%, rgba(0,0,0,0.45) 92%, transparent 100%)',
          }}
        >
          <RichInstrumentIllustration theme={theme} />
        </div>
        <div className="relative px-3 -mt-3 text-right">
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
    </>
  )
}
