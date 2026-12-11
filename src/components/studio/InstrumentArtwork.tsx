import type { InstrumentId } from '../../types/studio'

export function InstrumentArtwork({ id, className = 'w-9 h-9' }: { id: InstrumentId; className?: string }) {
  switch (id) {
    case 'piano':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M9 31V17C9 10 15 6 23 6C32 6 39 11 39 19C39 24 34 25 34 29V31H9Z" stroke="currentColor" strokeWidth="1.8" />
          <rect x="8" y="31" width="32" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
          <path d="M14 31V35M19 31V35M26 31V35M31 31V35M35 31V35" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case 'violin':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M24 14C20 14 18 17 19 20C20 22 18 24 16 26C13 28 13 35 17 38C20 40 28 40 31 38C35 35 35 28 32 26C30 24 28 22 29 20C30 17 28 14 24 14Z"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path d="M24 6V38" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M11 39L37 13" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      )
    case 'harp':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M14 40V11C14 8 18 6 22 9C27 13 33 13 37 9C38 14 35 22 33 40H14Z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M19 11V40M23 12V40M27 13V40M31 13V40" stroke="currentColor" strokeWidth="1.2" opacity="0.65" />
        </svg>
      )
    case 'guitar':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M24 18C20 18 18 21 19 24C19 26 15 28 15 33C15 38 19 42 24 42C29 42 33 38 33 33C33 28 30 26 29 24C29 21 31 19 28 18H24Z"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <circle cx="24" cy="28" r="3" stroke="currentColor" strokeWidth="1.4" />
          <path d="M24 5V24M21 9H27" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case 'flute':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <rect x="6" y="21" width="36" height="5" rx="2.5" transform="rotate(-20 24 24)" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="19" cy="26" r="1.4" fill="currentColor" />
          <circle cx="24" cy="24" r="1.4" fill="currentColor" />
          <circle cx="29" cy="22" r="1.4" fill="currentColor" />
          <circle cx="34" cy="20" r="1.4" fill="currentColor" />
        </svg>
      )
    case 'saxophone':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path
            d="M15 8L21 10L26 30C27 35 31 36 33 33L35 28L40 30L37 37C34 42 24 43 22 35L17 12L12 10"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="22" cy="18" r="1.3" fill="currentColor" />
          <circle cx="24" cy="24" r="1.3" fill="currentColor" />
        </svg>
      )
    case 'harmonium':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <path d="M9 17L17 11H38L33 17H9Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
          <rect x="8" y="17" width="32" height="21" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
          <rect x="12" y="21" width="24" height="7" rx="1" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="15" cy="33" r="1.5" fill="currentColor" />
          <circle cx="21" cy="33" r="1.5" fill="currentColor" />
          <circle cx="27" cy="33" r="1.5" fill="currentColor" />
          <circle cx="33" cy="33" r="1.5" fill="currentColor" />
        </svg>
      )
    case 'drums':
      return (
        <svg viewBox="0 0 48 48" fill="none" className={className} aria-hidden="true">
          <ellipse cx="12" cy="16" rx="6" ry="2.5" stroke="currentColor" strokeWidth="1.6" />
          <ellipse cx="36" cy="14" rx="6.5" ry="2.5" stroke="currentColor" strokeWidth="1.6" />
          <circle cx="24" cy="31" r="9" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="18" cy="21" r="3.8" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="30" cy="21" r="3.8" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="11" cy="29" r="4" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="37" cy="28" r="4" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      )
  }
}
