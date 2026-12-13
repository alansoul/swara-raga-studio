import type { TimedPitchFrame } from '../audio/ragaClassifier'
import type { SpectralProfile } from '../audio/spectralAnalyzer'

export interface WikiRagaVerification {
  title: string
  url: string
  summary: string
  thaat?: string
  aaroh?: string
  avroh?: string
  vadi?: string
  samvadi?: string
  pakad?: string
  time?: string
  tradition?: string
}

export interface LiveSongReference {
  source: 'audd' | 'musicbrainz' | 'itunes' | 'wikipedia'
  title: string
  artist: string
  album?: string
  releaseDate?: string
  url?: string
  previewUrl?: string
  documentedRagas?: string[]
  summary?: string
}

export interface LiveVerificationResponse {
  ok: boolean
  verifiedAt?: string
  auddConfigured?: boolean
  aiBackendConfigured?: boolean
  recognizedSong?: LiveSongReference | null
  wikiRaga?: WikiRagaVerification | null
  songRagaReference?: WikiRagaVerification | null
  songReferences: LiveSongReference[]
  sourceMode: 'vercel-api' | 'direct-online' | 'ai-backend'
}

export interface BackendAIAnalysisResult {
  ok: boolean
  engine: string
  acoustic: {
    tonicSemitone: number
    tonicName: string
    tuneCents: number
    durationSec: number
    hopSec: number
    yinYield: number
    frames: TimedPitchFrame[]
    histogram: number[]
    pcMel: number[]
    pcDrone: number[]
    acousticMatches: Array<{
      id: string
      name: string
      thaat: string
      confidence: number
      aaroh: string
      avroh: string
      tonalFit: number
    }>
  }
  neuralAI?: {
    model: string
    topPredictions: Array<{ raga: string; confidence: number }>
  } | null
  recognizedSong?: LiveSongReference | null
  onlineVerification?: {
    wikiRaga?: WikiRagaVerification | null
    songReferences?: LiveSongReference[]
  }
}

const STORAGE_AI_URL = 'swara_ai_backend_url_v1'
const STORAGE_AUDD_TOKEN = 'swara_audd_token_v1'

export function normalizeBackendUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '')
  if (!trimmed) return ''
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function getSavedAIBackendUrl(): string {
  try {
    const stored = localStorage.getItem(STORAGE_AI_URL)
    if (stored !== null) return normalizeBackendUrl(stored)
  } catch {
    // ignore storage restrictions
  }
  const envUrl = (import.meta.env.VITE_AI_BACKEND_URL as string | undefined) ?? ''
  return normalizeBackendUrl(envUrl)
}

export function saveAIBackendUrl(url: string): string {
  const norm = normalizeBackendUrl(url)
  try {
    localStorage.setItem(STORAGE_AI_URL, norm)
  } catch {
    // ignore
  }
  return norm
}

export function getSavedAudDToken(): string {
  try {
    return (localStorage.getItem(STORAGE_AUDD_TOKEN) ?? '').trim()
  } catch {
    return ''
  }
}

export function saveAudDToken(token: string): void {
  try {
    localStorage.setItem(STORAGE_AUDD_TOKEN, token.trim())
  } catch {
    // ignore
  }
}

function cleanWikitext(raw: string): string {
  return raw
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, '')
    .replace(/<ref[^/>]*\/>/gi, '')
    .replace(/<br\s*\/?>/gi, ' · ')
    .replace(/<[^>]+>/g, '')
    .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, '$2')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\{\{[^|}]+\|([^}]+)\}\}/g, '$1')
    .replace(/\{\{[^}]+\}\}/g, '')
    .replace(/'''?/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function extractField(wikitext: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const re = new RegExp(`^\\|\\s*${key}\\s*=\\s*(.+)$`, 'im')
    const m = wikitext.match(re)
    if (m?.[1]) {
      const cleaned = cleanWikitext(m[1])
      if (cleaned.length > 0 && cleaned.length < 220) return cleaned
    }
  }
  return undefined
}

/**
 * Direct CORS-enabled browser verification fallback (used during local `vite dev` when
 * Vercel `/api/verify-music` serverless function isn't mounted locally).
 */
async function directOnlineVerify(ragaQuery: string, songQuery: string): Promise<LiveVerificationResponse> {
  let wikiRaga: WikiRagaVerification | null = null
  const songReferences: LiveSongReference[] = []

  const cleanRaga = ragaQuery.replace(/^raag\s+/i, '').replace(/^raga\s+/i, '').trim()
  if (cleanRaga) {
    try {
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${cleanRaga} (raga)`)}&srlimit=4&format=json&origin=*`
      const sr = await fetch(searchUrl)
      if (sr.ok) {
        const sj = (await sr.json()) as { query?: { search?: Array<{ title: string; snippet: string }> } }
        const hit = (sj.query?.search ?? []).find(
          (h) =>
            /raga|raag|thaat|hindustani|carnatic|melakarta|swara/i.test(`${h.title} ${h.snippet}`) &&
            h.title.toLowerCase().includes(cleanRaga.toLowerCase().split(' ')[0]),
        )
        if (hit) {
          const [sumRes, revRes] = await Promise.all([
            fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`),
            fetch(
              `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(hit.title)}&format=json&origin=*`,
            ),
          ])
          let summary = ''
          let url = `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/\s+/g, '_'))}`
          if (sumRes.ok) {
            const sm = (await sumRes.json()) as { extract?: string; content_urls?: { desktop?: { page?: string } } }
            summary = sm.extract ?? ''
            if (sm.content_urls?.desktop?.page) url = sm.content_urls.desktop.page
          }
          let wikitext = ''
          if (revRes.ok) {
            const rv = (await revRes.json()) as {
              query?: { pages?: Record<string, { revisions?: Array<{ slots?: { main?: { '*'?: string } } }> }> }
            }
            const pages = rv.query?.pages ? Object.values(rv.query.pages) : []
            wikitext = pages[0]?.revisions?.[0]?.slots?.main?.['*'] ?? ''
          }
          wikiRaga = {
            title: hit.title,
            url,
            summary: summary.slice(0, 480),
            thaat: extractField(wikitext, ['thaat', 'melakarta', 'parent']),
            aaroh: extractField(wikitext, ['arohana', 'aaroh', 'aroha', 'ascending']),
            avroh: extractField(wikitext, ['avarohana', 'avroh', 'avaroha', 'descending']),
            vadi: extractField(wikitext, ['vadi', 'vaadi']),
            samvadi: extractField(wikitext, ['samvadi', 'samvaadi']),
            pakad: extractField(wikitext, ['pakad', 'chalan']),
            time: extractField(wikitext, ['samay', 'time', 'prahar']),
            tradition: /carnatic/i.test(summary) ? 'Hindustani / Carnatic' : 'Hindustani Classical',
          }
        }
      }
    } catch {
      // ignore offline error
    }
  }

  const cleanSong = songQuery
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/whatsapp audio.*$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim()

  if (cleanSong.length >= 3) {
    try {
      const wr = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${cleanSong} song raga`)}&srlimit=2&format=json&origin=*`,
      )
      if (wr.ok) {
        const wj = (await wr.json()) as { query?: { search?: Array<{ title: string; snippet: string }> } }
        const h = wj.query?.search?.[0]
        if (h) {
          const plain = h.snippet.replace(/<[^>]+>/g, '')
          const mentions = Array.from(
            new Set(
              [...plain.matchAll(/\b(?:raag|raga)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/gi)].map((m) =>
                m[1].trim(),
              ),
            ),
          )
          songReferences.push({
            source: 'wikipedia',
            title: h.title,
            artist: 'Wikipedia Classical Music Reference',
            url: `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/\s+/g, '_'))}`,
            summary: plain,
            documentedRagas: mentions.length > 0 ? mentions : undefined,
          })
        }
      }
    } catch {
      // ignore
    }
  }

  return {
    ok: true,
    verifiedAt: new Date().toISOString(),
    wikiRaga,
    songReferences,
    sourceMode: 'direct-online',
  }
}

async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const str = String(reader.result || '')
      const comma = str.indexOf(',')
      resolve(comma >= 0 ? str.slice(comma + 1) : str)
    }
    reader.onerror = () => reject(new Error('Failed to encode audio clip'))
    reader.readAsDataURL(blob)
  })
}

export async function verifyMusicOnline(params: {
  raga?: string
  song?: string
  audioClip?: Blob | null
}): Promise<LiveVerificationResponse> {
  const auddToken = getSavedAudDToken()
  let audioBase64: string | undefined
  if (params.audioClip && params.audioClip.size > 0 && params.audioClip.size <= 2_500_000) {
    try {
      audioBase64 = await blobToBase64(params.audioClip)
    } catch {
      audioBase64 = undefined
    }
  }

  // On Vercel production (or when audio fingerprinting is requested), query our server-side /api/verify-music endpoint
  if (!import.meta.env.DEV || Boolean(audioBase64 && auddToken)) {
    try {
      const res = await fetch('/api/verify-music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          raga: params.raga ?? '',
          song: params.song ?? '',
          ...(audioBase64 ? { audioBase64 } : {}),
          ...(auddToken ? { auddToken } : {}),
        }),
      })
      if (res.ok) {
        const contentType = res.headers.get('content-type') ?? ''
        if (contentType.includes('application/json')) {
          const json = (await res.json()) as Omit<LiveVerificationResponse, 'sourceMode'>
          if (json.ok) {
            return { ...json, sourceMode: 'vercel-api' }
          }
        }
      }
    } catch {
      // Fall back to direct CORS Wikipedia lookup
    }
  }

  return directOnlineVerify(params.raga ?? '', params.song ?? '')
}

export async function checkAIBackendHealth(backendUrl = getSavedAIBackendUrl()): Promise<{
  reachable: boolean
  mertLoaded?: boolean
  mertEnabled?: boolean
  ffmpegAvailable?: boolean
  service?: string
}> {
  const url = normalizeBackendUrl(backendUrl)
  if (!url) return { reachable: false }
  try {
    const res = await fetch(`${url}/health`)
    if (!res.ok) return { reachable: false }
    const data = (await res.json()) as {
      status?: string
      mertLoaded?: boolean
      mertEnabled?: boolean
      ffmpegAvailable?: boolean
      service?: string
    }
    return {
      reachable: data.status === 'ok',
      mertLoaded: data.mertLoaded,
      mertEnabled: data.mertEnabled,
      ffmpegAvailable: data.ffmpegAvailable,
      service: data.service,
    }
  } catch {
    return { reachable: false }
  }
}

export async function analyzeAudioWithAIBackend(
  fileOrBlob: File | Blob,
  filename: string,
  songHint = '',
  backendUrl = getSavedAIBackendUrl(),
): Promise<{
  raw: BackendAIAnalysisResult
  spectralProfile: SpectralProfile
}> {
  const url = normalizeBackendUrl(backendUrl)
  if (!url) {
    throw new Error('No AI backend URL configured (Render or Hugging Face Space).')
  }
  const fd = new FormData()
  fd.append('file', fileOrBlob, filename)
  if (songHint) fd.append('song_hint', songHint)
  const auddToken = getSavedAudDToken()
  if (auddToken) fd.append('audd_token', auddToken)

  const res = await fetch(`${url}/analyze`, {
    method: 'POST',
    body: fd,
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`AI server error (${res.status}): ${text.slice(0, 160)}`)
  }
  const data = (await res.json()) as BackendAIAnalysisResult
  return {
    raw: data,
    spectralProfile: {
      pcMel: data.acoustic.pcMel,
      pcDrone: data.acoustic.pcDrone,
      tuneCents: data.acoustic.tuneCents,
      tuneSemis: data.acoustic.tuneCents / 100,
    },
  }
}
