import { useEffect, useState } from 'react'
import { AudioLines, BookOpen, Compass, Moon, Music, Piano, Sun } from 'lucide-react'
import { swaraAudio } from './audio/swaraAudioEngine'
import { IdentifyView } from './components/IdentifyView'
import { LearnSwarasView } from './components/LearnSwarasView'
import { MoodTimeView } from './components/MoodTimeView'
import { RagaDetailPanel } from './components/RagaDetailPanel'
import { RagaExplorerView } from './components/RagaExplorerView'
import { InstrumentsStudioView } from './components/studio/InstrumentsStudioView'
import type { RagaDefinition } from './types/raga'

type TabId = 'identify' | 'instruments' | 'ragas' | 'mood' | 'learn'

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('identify')
  const [selectedRaga, setSelectedRaga] = useState<RagaDefinition | null>(null)
  const [tonicMode, setTonicMode] = useState<number | 'auto'>('auto')
  const [detectedTonic, setDetectedTonic] = useState<number>(0)
  const [tanpuraOn, setTanpuraOn] = useState<boolean>(false)
  const [darkMode, setDarkMode] = useState<boolean>(false)
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() => new Set(['yaman', 'bhairav']))

  useEffect(() => {
    const root = document.documentElement
    if (darkMode) root.classList.add('dark')
    else root.classList.remove('dark')
  }, [darkMode])

  const effectiveTonic = tonicMode === 'auto' ? detectedTonic : tonicMode

  useEffect(() => {
    swaraAudio.toggleTanpura(tanpuraOn, effectiveTonic)
  }, [tanpuraOn, effectiveTonic])

  useEffect(() => {
    return () => {
      swaraAudio.toggleTanpura(false, 0)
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

  return (
    <div className="min-h-screen flex flex-col pb-24 md:pb-10">
      {/* Minimal Sticky Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--bg)]/85 backdrop-blur-xl">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => {
              setSelectedRaga(null)
              setActiveTab('identify')
            }}
            className="flex items-center gap-2.5 text-left cursor-pointer focus:outline-none"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[var(--accent)] text-white font-serif-editorial text-xl">
              स
            </div>
            <div>
              <h1 className="font-serif-editorial text-2xl leading-none text-[var(--ink)]">SWARA</h1>
              <span className="text-[10px] font-mono-tech uppercase tracking-[0.18em] text-[var(--ink-muted)]">
                Raga &amp; Studio Intelligence
              </span>
            </div>
          </button>

          {/* Desktop Navigation Pills */}
          <nav className="hidden md:flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface)] p-1">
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
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </button>
              )
            })}
          </nav>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--accent)] transition cursor-pointer"
          >
            {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-6">
        {activeTab === 'identify' && (
          <IdentifyView
            tonicMode={tonicMode}
            onChangeTonicMode={setTonicMode}
            onSelectRaga={(r, tonic) => openRagaDetail(r, tonic)}
          />
        )}

        {activeTab === 'instruments' && (
          <InstrumentsStudioView tonicSemitone={effectiveTonic} />
        )}

        {activeTab === 'ragas' &&
          (selectedRaga ? (
            <RagaDetailPanel
              raga={selectedRaga}
              tonicSemitone={effectiveTonic}
              onBack={() => setSelectedRaga(null)}
              isFavorite={favoriteIds.has(selectedRaga.id)}
              onToggleFavorite={() => toggleFavorite(selectedRaga.id)}
            />
          ) : (
            <RagaExplorerView
              favoriteIds={favoriteIds}
              onSelectRaga={(r) => setSelectedRaga(r)}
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
