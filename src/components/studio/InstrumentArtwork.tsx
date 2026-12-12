import type { InstrumentId } from '../../types/studio'

export function InstrumentArtwork({ id, className = 'w-10 h-10' }: { id: InstrumentId; className?: string }) {
  switch (id) {
    case 'piano':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path
            d="M12 42V22C12 13 20 8 30 8C42 8 52 14 52 24C52 30 45 32 45 37V42H12Z"
            fill="#1D1B22"
            stroke="#C88A2B"
            strokeWidth="2"
          />
          <path d="M16 14L44 26" stroke="#E5B75B" strokeWidth="1.5" />
          <rect x="10" y="42" width="44" height="10" rx="2" fill="#FFF8EE" stroke="#C88A2B" strokeWidth="1.6" />
          <rect x="16" y="42" width="4" height="6" fill="#1D1B22" />
          <rect x="23" y="42" width="4" height="6" fill="#1D1B22" />
          <rect x="34" y="42" width="4" height="6" fill="#1D1B22" />
          <rect x="41" y="42" width="4" height="6" fill="#1D1B22" />
          <path d="M16 52V57M48 52V57M32 52V57" stroke="#C88A2B" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )
    case 'violin':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path
            d="M32 18C27 18 24 22 25 26C26 29 24 31 21 33C17 36 17 44 22 48C26 51 38 51 42 48C47 44 47 36 43 33C40 31 38 29 39 26C40 22 37 18 32 18Z"
            fill="#EEDFD1"
            stroke="#9E6B4B"
            strokeWidth="2"
          />
          <path d="M26 37C25 39 25 41 26 42M38 37C39 39 39 41 38 42" stroke="#5B3D2C" strokeWidth="1.6" strokeLinecap="round" />
          <rect x="30" y="7" width="4" height="22" rx="1.5" fill="#8C593B" />
          <circle cx="32" cy="7" r="2.8" fill="#D4AF37" />
          <path d="M31 10V47M33 10V47" stroke="#B68B4C" strokeWidth="1" />
          <path d="M14 52L50 16" stroke="#C86428" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case 'harp':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path
            d="M18 54L18 14C18 10 24 8 29 12C35 17 43 17 48 12C50 18 46 28 43 54H18Z"
            fill="#E3F5F2"
            stroke="#2B7A6B"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M24 14V54M29 15V54M34 17V54M39 17V54" stroke="#C88A2B" strokeWidth="1.2" />
          <rect x="14" y="53" width="34" height="4.5" rx="2" fill="#2B7A6B" />
        </svg>
      )
    case 'guitar':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path
            d="M32 24C26 24 23 28 24 32C24 35 19 37 19 44C19 51 25 56 32 56C39 56 45 51 45 44C45 38 41 35 40 32C40 29 43 26 38 24H32Z"
            fill="#1D1A20"
            stroke="#C86428"
            strokeWidth="2"
          />
          <circle cx="32" cy="36" r="4.5" fill="#0C0A0E" stroke="#F4EFE6" strokeWidth="1.5" />
          <rect x="29.5" y="7" width="5" height="24" rx="1" fill="#2E2623" stroke="#C86428" strokeWidth="1.2" />
          <rect x="27" y="13" width="10" height="2.4" rx="1" fill="#F4EFE6" />
          <path d="M27 48C30 45 34 45 37 48" stroke="#F4EFE6" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )
    case 'flute':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <rect
            x="7"
            y="29"
            width="50"
            height="6.5"
            rx="3.2"
            transform="rotate(-18 32 32)"
            fill="#D8E6F5"
            stroke="#2D6B8E"
            strokeWidth="1.8"
          />
          <circle cx="23" cy="35" r="2" fill="#1D3D52" />
          <circle cx="30" cy="32.7" r="2" fill="#1D3D52" />
          <circle cx="37" cy="30.4" r="2" fill="#1D3D52" />
          <circle cx="44" cy="28.1" r="2" fill="#1D3D52" />
        </svg>
      )
    case 'saxophone':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path
            d="M22 10L28 12L35 38C36 44 41 46 44 42L46 35L53 38L49 48C45 55 32 56 29 45L23 15L17 13L22 10Z"
            fill="#EAB949"
            stroke="#9C6A12"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="29" cy="24" r="2" fill="#FFFDF7" />
          <circle cx="31" cy="31" r="2" fill="#FFFDF7" />
          <circle cx="33" cy="38" r="2" fill="#FFFDF7" />
          <ellipse cx="49.5" cy="36.5" rx="4.5" ry="2.5" transform="rotate(20 49.5 36.5)" fill="#7A4E0D" stroke="#FFE9A3" />
        </svg>
      )
    case 'harmonium':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <path d="M12 22L22 14H50L44 22H12Z" fill="#2F377D" stroke="#A64B2A" strokeWidth="1.5" />
          <rect x="10" y="22" width="44" height="28" rx="3" fill="#42221A" stroke="#A64B2A" strokeWidth="1.8" />
          <rect x="15" y="27" width="34" height="10" rx="1" fill="#FFF8EE" />
          <rect x="19" y="27" width="3" height="5.5" fill="#1D1614" />
          <rect x="25" y="27" width="3" height="5.5" fill="#1D1614" />
          <rect x="35" y="27" width="3" height="5.5" fill="#1D1614" />
          <rect x="41" y="27" width="3" height="5.5" fill="#1D1614" />
          <circle cx="20" cy="44" r="2" fill="#F4DFC8" />
          <circle cx="28" cy="44" r="2" fill="#F4DFC8" />
          <circle cx="36" cy="44" r="2" fill="#F4DFC8" />
          <circle cx="44" cy="44" r="2" fill="#F4DFC8" />
        </svg>
      )
    case 'drums':
      return (
        <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
          <ellipse cx="16" cy="22" rx="8" ry="3.5" fill="#E9C46A" stroke="#9C721A" strokeWidth="1.5" />
          <ellipse cx="48" cy="19" rx="9" ry="3.5" fill="#E9C46A" stroke="#9C721A" strokeWidth="1.5" />
          <circle cx="32" cy="41" r="12" fill="#6F1D29" stroke="#C86428" strokeWidth="2" />
          <circle cx="32" cy="41" r="8.5" fill="#1D181C" stroke="#F4EFE6" strokeWidth="1.3" />
          <circle cx="24" cy="27" r="5" fill="#8C2637" stroke="#F4EFE6" strokeWidth="1.4" />
          <circle cx="40" cy="27" r="5" fill="#8C2637" stroke="#F4EFE6" strokeWidth="1.4" />
          <circle cx="15" cy="37" r="5.5" fill="#8C2637" stroke="#F4EFE6" strokeWidth="1.3" />
          <circle cx="49" cy="36" r="5.5" fill="#8C2637" stroke="#F4EFE6" strokeWidth="1.3" />
        </svg>
      )
  }
}
