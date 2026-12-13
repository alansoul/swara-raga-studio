import { useEffect, useMemo, useState } from 'react'
import { AudioLines, BookOpen, Compass, Moon, Music, Piano, Sun, Volume2, VolumeX } from 'lucide-react'
import { swaraAudio } from './audio/swaraAudioEngine'
import { IdentifyView } from './components/IdentifyView'
import { LearnSwarasView } from './components/LearnSwarasView'
import { MoodTimeView } from './components/MoodTimeView'
import { RagaDetailPanel } from './components/RagaDetailPanel'
import { RagaExplorerView } from './components/RagaExplorerView'
import { InstrumentsStudioView } from './components/studio/InstrumentsStudioView'
import { SideInstrumentTheme, type SideThemeKind } from './components/studio/SideInstrumentTheme'
import { PRAHAR_INFO, RAGAS, getCurrentPrahar } from './data/ragas'
import type { RagaDefinition } from './types/raga'
import type { InstrumentId } from './types/studio'

type TabId = 'identify' | 'instruments' | 'ragas' | 'mood' | 'learn'

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('identify')
  const [studioInstrument, setStudioInstrument] = useState<InstrumentId>('piano')
  const [selectedRaga, setSelectedRaga] = useState<RagaDefinition | null>(null)
  const [queuedAudioUrl, setQueuedAudioUrl] = useState<string | null>(null)
  const [tonicMode, setTonicMode] = useState<number | 'auto'>('auto')
  const [detectedTonic, setDetectedTonic] = useState<number>(0)
  const [tanpuraOn, setTanpuraOn] = useState<boolean>(false)
  const [ambientThemeOn, setAmbientThemeOn] = useState<boolean>(false)
  const [darkMode, setDarkMode] = useState<boolean>(false)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(['yaman', 'bhairav']))

  useEffect(() => {
    const root = document.documentElement
    if (darkMode) root.classList.add('dark')
    else root.classList.remove('dark')
  }, [darkMode])

  const effectiveTonic = tonicMode === 'auto' ? detectedTonic : tonicMode

  const ambientRaga = useMemo(() => {
    if (selectedRaga) return selectedRaga
    const prahar = getCurrentPrahar()
    return RAGAS.find((r) => r.prahars.includes(prahar)) ?? RAGAS[0]
  }, [selectedRaga])

  useEffect(() => {
    swaraAudio.toggleTanpura(tanpuraOn, effectiveTonic)
  }, [tanpuraOn, effectiveTonic])

  useEffect(() => {
    swaraAudio.toggleAmbientTheme(ambientThemeOn, ambientRaga, effectiveTonic, 0.22)
  }, [ambientThemeOn, ambientRaga, effectiveTonic])

  useEffect(() => {
    return () => {
      swaraAudio.toggleTanpura(false, 0)
      swaraAudio.toggleAmbientTheme(false, RAGAS[0], 0)
      swaraAudio.stopSequence()
      swaraAudio.stopListening()
    }
  }, [])

  const openRagaDetail = (raga: RagaDefinition, tonicHint?: number) => {
    if (tonicHint !== undefined) setDetectedTonic(tonicHint)
    setSelectedRaga(raga)
    setActiveTab('ragas')
  }

  const toggleFavorite = (id: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const navItems: Array<{ id: TabId; label: string; shortLabel: string; icon: typeof AudioLines }> = [
    { id: 'identify', label: 'Identify', shortLabel: 'Identify', icon: AudioLines },
    { id: 'instruments', label: 'Instruments', shortLabel: 'Play', icon: Piano },
    { id: 'ragas', label: 'Raga Atlas', shortLabel: 'Ragas', icon: BookOpen },
    { id: 'mood', label: 'Mood & Time', shortLabel: 'Mood', icon: Compass },
    { id: 'learn', label: 'Learn Swaras', shortLabel: 'Swaras', icon: Music },
  ]

  const sideThemes: { left: SideThemeKind; right: SideThemeKind } =
    activeTab === 'instruments'
      ? { left: studioInstrument, right: studioInstrument }
      : activeTab === 'ragas'
        ? { left: 'veena', right: 'classical' }
        : activeTab === 'mood'
          ? { left: 'tabla', right: 'veena' }
          : activeTab === 'learn'
            ? { left: 'veena', right: 'harp' }
            : { left: 'classical', right: 'tabla' }

  const activePraharLabel = PRAHAR_INFO[getCurrentPrahar()].label

  return (
    <div className="relative min-h-screen flex flex-col pb-24 md:pb-10">
      {/* Subtle Top Stage Canopy Glow behind Header & Upper Main Area */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-80 z-0"
        style={{
          background:
            'radial-gradient(ellipse 68% 72% at 50% -12%, rgba(200, 100, 40, 0.13), transparent 72%)',
        }}
      />

      {/* Full-Height Instrument-Adaptive Blended Side Artwork */}
      <SideInstrumentTheme theme={sideThemes.left} rightTheme={sideThemes.right} />

      {/* Balanced Frosted Studio Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)]/80 bg-[var(--bg)]/72 backdrop-blur-2xl shadow-[0_1px_20px_rgba(120,75,35,0.05)]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={() => {
              setSelectedRaga(null)
              setActiveTab('identify')
            }}
            className="flex shrink-0 items-center gap-2.5 text-left cursor-pointer focus:outline-none"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent)] text-white font-serif-editorial text-xl">
              स
            </div>
            <div className="whitespace-nowrap">
              <h1 className="font-serif-editorial text-2xl leading-none text-[var(--ink)]">SWARA</h1>
              <span className="block text-[9.5px] font-mono-tech uppercase tracking-[0.15em] text-[var(--ink-muted)] mt-0.5">
                Raga &amp; Studio Intelligence
              </span>
            </div>
          </button>

          {/* Desktop Navigation Pills */}
          <nav className="hidden md:flex shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
            {navItems.map((item) => {
              const Icon = item.icon
              const active = activeTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id !== 'ragas') setSelectedRaga(null)
                    setActiveTab(item.id)
                  }}
                  className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  {item.label}
                </button>
              )
            })}
          </nav>

          {/* Live Prahar + Classical Ambient Theme + Light/Dark Toggle */}
          <div className="flex shrink-0 items-center gap-2">
            <span
              title={`${activePraharLabel} · Concert Pitch A4 = 440Hz`}
              className="hidden xl:inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)]/80 px-3 py-1.5 text-[11px] font-mono-tech text-[var(--ink-muted)]"
            >
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--accent)]" />
              {activePraharLabel} · 440Hz
            </span>

            <button
              type="button"
              onClick={() => setAmbientThemeOn((a) => !a)}
              title={`Classical Ambient Theme (${ambientRaga.name})`}
              className={`inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                ambientThemeOn
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {ambientThemeOn ? <Volume2 className="h-3.5 w-3.5 shrink-0" /> : <VolumeX className="h-3.5 w-3.5 shrink-0" />}
              <span className="hidden sm:inline">
                {ambientThemeOn ? `${ambientRaga.name.replace('Raag ', '')} Theme` : 'Classical Theme'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-6">
        {activeTab === 'identify' && (
          <IdentifyView
            tonicMode={tonicMode}
            onChangeTonicMode={setTonicMode}
            onSelectRaga={(r, tonic) => openRagaDetail(r, tonic)}
            queuedAudioUrl={queuedAudioUrl}
            onClearQueuedAudio={() => setQueuedAudioUrl(null)}
          />
        )}

        {activeTab === 'instruments' && (
          <InstrumentsStudioView
            tonicSemitone={effectiveTonic}
            onActiveInstrumentChange={setStudioInstrument}
          />
        )}

        {activeTab === 'ragas' &&
          (selectedRaga ? (
            <RagaDetailPanel
              raga={selectedRaga}
              tonicSemitone={effectiveTonic}
              onBack={() => setSelectedRaga(null)}
              onSelectRaga={(r) => setSelectedRaga(r)}
              onPlayRecording={(audioUrl) => {
                setQueuedAudioUrl(audioUrl)
                setSelectedRaga(null)
                setActiveTab('identify')
              }}
              isFavorite={favoriteIds.has(selectedRaga.id)}
              onToggleFavorite={() => toggleFavorite(selectedRaga.id)}
            />
          ) : (
            <RagaExplorerView
              favoriteIds={favoriteIds}
              onSelectRaga={(r) => setSelectedRaga(r)}
              onPlayRecording={(audioUrl) => {
                setQueuedAudioUrl(audioUrl)
                setActiveTab('identify')
              }}
            />
          ))}

        {activeTab === 'mood' && (
          <MoodTimeView onSelectRaga={(r) => openRagaDetail(r)} />
        )}

        {activeTab === 'learn' && (
          <LearnSwarasView
            tonicSemitone={effectiveTonic}
            onChangeTonic={(semi) => {
              setTonicMode(semi)
              setDetectedTonic(semi)
            }}
            tanpuraOn={tanpuraOn}
            onToggleTanpura={() => setTanpuraOn((t) => !t)}
            onSelectRaga={(r) => openRagaDetail(r)}
          />
        )}
      </main>

      {/* Mobile Floating Bottom App Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-4 left-3 right-3 z-40 rounded-full border border-[var(--border)] bg-[var(--surface)]/95 backdrop-blur-xl p-1.5 shadow-[0_12px_36px_rgba(0,0,0,0.16)] grid grid-cols-5 gap-1"
      >
        {navItems.map((item) => {
          const Icon = item.icon
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id !== 'ragas') setSelectedRaga(null)
                setActiveTab(item.id)
              }}
              className={`flex flex-col items-center justify-center rounded-full py-2 text-[10px] font-medium transition cursor-pointer ${
                active ? 'bg-[var(--accent)] text-white' : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="h-4 w-4 mb-0.5" />
              <span>{item.shortLabel}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}

export default App
