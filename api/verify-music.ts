// Vercel Serverless API: Live Song Recognition & Authoritative Online Raga Verification
// Queries Wikipedia (CC BY-SA 4.0), MusicBrainz, iTunes Search API, and optional AudD / Render / HF AI Backend

interface VercelRequestLike {
  method?: string
  query?: Record<string, string | string[] | undefined>
  body?: unknown
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike
  json: (data: unknown) => void
  setHeader: (name: string, value: string) => void
  end: (body?: string) => void
}

interface WikiRagaInfo {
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

interface SongVerification {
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

const UA = 'SWARA-Raga-Studio/2.0 (https://swara-raga-studio.vercel.app; contact: swara-music-intelligence)'

function cleanWikitextValue(raw: string): string {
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

function extractInfoboxField(wikitext: string, keys: string[]): string | undefined {
  for (const key of keys) {
    const re = new RegExp(`^\\|\\s*${key}\\s*=\\s*(.+)$`, 'im')
    const match = wikitext.match(re)
    if (match && match[1]) {
      const cleaned = cleanWikitextValue(match[1])
      if (cleaned.length > 0 && cleaned.length < 240) {
        return cleaned
      }
    }
  }
  return undefined
}

async function fetchWikipediaRaga(ragaQuery: string): Promise<WikiRagaInfo | null> {
  const cleanName = ragaQuery.replace(/^raag\s+/i, '').replace(/^raga\s+/i, '').trim()
  if (!cleanName) return null

  const searchTerms = [`${cleanName} (raga)`, `${cleanName} raga`, `${cleanName} (Hindustani)`]
  let pageTitle: string | null = null

  for (const term of searchTerms) {
    try {
      const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(term)}&srlimit=4&format=json`
      const res = await fetch(url, { headers: { 'User-Agent': UA } })
      if (!res.ok) continue
      const data = (await res.json()) as {
        query?: { search?: Array<{ title: string; snippet: string }> }
      }
      const hits = data.query?.search ?? []
      const matched = hits.find(
        (h) =>
          /raga|raag|thaat|hindustani|carnatic|melakarta|swara/i.test(`${h.title} ${h.snippet}`) &&
          h.title.toLowerCase().includes(cleanName.toLowerCase().split(' ')[0]),
      )
      if (matched) {
        pageTitle = matched.title
        break
      }
    } catch {
      // continue to next search term
    }
  }

  if (!pageTitle) return null

  try {
    const [summaryRes, wikiRes] = await Promise.all([
      fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(pageTitle)}`, {
        headers: { 'User-Agent': UA },
      }),
      fetch(
        `https://en.wikipedia.org/w/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&titles=${encodeURIComponent(pageTitle)}&format=json`,
        { headers: { 'User-Agent': UA } },
      ),
    ])

    let summary = ''
    let canonicalUrl = `https://en.wikipedia.org/wiki/${encodeURIComponent(pageTitle.replace(/\s+/g, '_'))}`
    if (summaryRes.ok) {
      const sJson = (await summaryRes.json()) as {
        extract?: string
        content_urls?: { desktop?: { page?: string } }
      }
      summary = sJson.extract ?? ''
      if (sJson.content_urls?.desktop?.page) canonicalUrl = sJson.content_urls.desktop.page
    }

    let wikitext = ''
    if (wikiRes.ok) {
      const wJson = (await wikiRes.json()) as {
        query?: {
          pages?: Record<string, { revisions?: Array<{ slots?: { main?: { '*'?: string } } }> }>
        }
      }
      const pages = wJson.query?.pages ? Object.values(wJson.query.pages) : []
      wikitext = pages[0]?.revisions?.[0]?.slots?.main?.['*'] ?? ''
    }

    const thaat = extractInfoboxField(wikitext, ['thaat', 'melakarta', 'parent'])
    const aaroh = extractInfoboxField(wikitext, ['arohana', 'aaroh', 'aroha', 'ascending'])
    const avroh = extractInfoboxField(wikitext, ['avarohana', 'avroh', 'avaroha', 'descending'])
    const vadi = extractInfoboxField(wikitext, ['vadi', 'vaadi'])
    const samvadi = extractInfoboxField(wikitext, ['samvadi', 'samvaadi'])
    const pakad = extractInfoboxField(wikitext, ['pakad', 'chalan'])
    const time = extractInfoboxField(wikitext, ['samay', 'time', 'prahar'])
    const tradition = /carnatic/i.test(`${summary} ${wikitext.slice(0, 1500)}`)
      ? /hindustani/i.test(`${summary} ${wikitext.slice(0, 1500)}`)
        ? 'Hindustani & Carnatic'
        : 'Carnatic Classical'
      : 'Hindustani Classical'

    return {
      title: pageTitle,
      url: canonicalUrl,
      summary: summary.slice(0, 520),
      thaat,
      aaroh,
      avroh,
      vadi,
      samvadi,
      pakad,
      time,
      tradition,
    }
  } catch {
    return null
  }
}

async function fetchSongReferences(songQuery: string): Promise<SongVerification[]> {
  const cleaned = songQuery
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/whatsapp audio.*$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (cleaned.length < 3) return []

  const results: SongVerification[] = []

  const [itunesRes, mbRes, wikiRes] = await Promise.allSettled([
    fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(cleaned)}&entity=song&limit=3`),
    fetch(`https://musicbrainz.org/ws/2/recording/?query=${encodeURIComponent(cleaned)}&limit=3&fmt=json`, {
      headers: { 'User-Agent': UA },
    }),
    fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(`${cleaned} song raga`)}&srlimit=2&format=json`,
      { headers: { 'User-Agent': UA } },
    ),
  ])

  if (itunesRes.status === 'fulfilled' && itunesRes.value.ok) {
    try {
      const data = (await itunesRes.value.json()) as {
        results?: Array<{
          trackName?: string
          artistName?: string
          collectionName?: string
          releaseDate?: string
          trackViewUrl?: string
          previewUrl?: string
        }>
      }
      const first = data.results?.[0]
      if (first?.trackName && first?.artistName) {
        results.push({
          source: 'itunes',
          title: first.trackName,
          artist: first.artistName,
          album: first.collectionName,
          releaseDate: first.releaseDate?.slice(0, 10),
          url: first.trackViewUrl,
          previewUrl: first.previewUrl,
        })
      }
    } catch {
      // ignore parse failure
    }
  }

  if (mbRes.status === 'fulfilled' && mbRes.value.ok) {
    try {
      const data = (await mbRes.value.json()) as {
        recordings?: Array<{
          id?: string
          title?: string
          'artist-credit'?: Array<{ name?: string }>
          'first-release-date'?: string
        }>
      }
      const rec = data.recordings?.[0]
      if (rec?.title) {
        results.push({
          source: 'musicbrainz',
          title: rec.title,
          artist: rec['artist-credit']?.[0]?.name ?? 'Documented Recording',
          releaseDate: rec['first-release-date'],
          url: rec.id ? `https://musicbrainz.org/recording/${rec.id}` : undefined,
        })
      }
    } catch {
      // ignore
    }
  }

  if (wikiRes.status === 'fulfilled' && wikiRes.value.ok) {
    try {
      const data = (await wikiRes.value.json()) as {
        query?: { search?: Array<{ title: string; snippet: string }> }
      }
      const hit = data.query?.search?.[0]
      if (hit?.title) {
        const plain = hit.snippet.replace(/<[^>]+>/g, '')
        const ragaMentions = Array.from(
          new Set(
            [...plain.matchAll(/\b(?:raag|raga)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/gi)].map(
              (m) => m[1].trim(),
            ),
          ),
        )
        results.push({
          source: 'wikipedia',
          title: hit.title,
          artist: 'Wikipedia Classical Music Reference',
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(hit.title.replace(/\s+/g, '_'))}`,
          summary: plain,
          documentedRagas: ragaMentions.length > 0 ? ragaMentions : undefined,
        })
      }
    } catch {
      // ignore
    }
  }

  return results
}

async function recognizeWithAudD(
  audioBase64: string,
  token: string,
): Promise<SongVerification | null> {
  try {
    const form = new URLSearchParams()
    form.set('api_token', token)
    form.set('audio', audioBase64)
    form.set('return', 'apple_music,spotify')

    const res = await fetch('https://api.audd.io/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    })
    if (!res.ok) return null
    const data = (await res.json()) as {
      status?: string
      result?: {
        title?: string
        artist?: string
        album?: string
        release_date?: string
        song_link?: string
      } | null
    }
    if (data.status === 'success' && data.result?.title) {
      return {
        source: 'audd',
        title: data.result.title,
        artist: data.result.artist ?? 'Unknown Artist',
        album: data.result.album,
        releaseDate: data.result.release_date,
        url: data.result.song_link,
      }
    }
    return null
  } catch {
    return null
  }
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS')
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
  if (req.method === 'OPTIONS') {
    res.status(200).end()
    return
  }

  try {
    const bodyObj =
      req.method === 'POST' && req.body && typeof req.body === 'object'
        ? (req.body as Record<string, unknown>)
        : {}

    const ragaParam = String(
      bodyObj.raga ?? (Array.isArray(req.query?.raga) ? req.query?.raga[0] : req.query?.raga) ?? '',
    ).trim()
    let songParam = String(
      bodyObj.song ?? (Array.isArray(req.query?.song) ? req.query?.song[0] : req.query?.song) ?? '',
    ).trim()
    const audioBase64 = typeof bodyObj.audioBase64 === 'string' ? bodyObj.audioBase64 : ''
    const auddToken = String(bodyObj.auddToken || process.env.AUDD_API_TOKEN || '').trim()

    let recognizedSong: SongVerification | null = null
    if (audioBase64 && auddToken) {
      recognizedSong = await recognizeWithAudD(audioBase64, auddToken)
      if (recognizedSong) {
        songParam = `${recognizedSong.title} ${recognizedSong.artist}`.trim()
      }
    }

    const [wikiRaga, songRefs] = await Promise.all([
      ragaParam ? fetchWikipediaRaga(ragaParam) : Promise.resolve(null),
      songParam ? fetchSongReferences(songParam) : Promise.resolve([]),
    ])

    // If song Wikipedia snippet mentions a specific documented Raga different from ragaParam, fetch that verified Raga too
    const mentionedRaga = songRefs.find((s) => s.documentedRagas && s.documentedRagas.length > 0)?.documentedRagas?.[0]
    const songRagaReference =
      mentionedRaga && mentionedRaga.toLowerCase() !== ragaParam.replace(/^raag\s+/i, '').toLowerCase()
        ? await fetchWikipediaRaga(mentionedRaga)
        : null

    res.status(200).json({
      ok: true,
      verifiedAt: new Date().toISOString(),
      auddConfigured: Boolean(process.env.AUDD_API_TOKEN),
      aiBackendConfigured: Boolean(process.env.SWARA_AI_BACKEND_URL),
      recognizedSong,
      wikiRaga,
      songRagaReference,
      songReferences: recognizedSong ? [recognizedSong, ...songRefs] : songRefs,
    })
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Live verification request failed',
    })
  }
}
