import { audioCache } from '../../../services/audio-cache'

// Live CORS-enabled streaming mirrors inspired by SoulSync (https://github.com/itslokeshx/SoulSync)
const SAAVN_API_ENDPOINTS = [
  'https://saavn.sumit.co/api/search/songs',
  'https://jiosaavn-api-privatecvc2.vercel.app/search/songs',
]
const AUDIUS_SEARCH_ENDPOINT =
  'https://discoveryprovider.audius.co/v1/tracks/search'
const ITUNES_SEARCH_ENDPOINT = 'https://itunes.apple.com/search'

const PERSISTENT_STREAM_CACHE_KEY = 'ntlt-stream-cache-v3'
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000 // 7 days

const memoryStreamCache = new Map<string, string | null>()
const inflightResolutions = new Map<string, Promise<string | null>>()

function getPersistentCache(): Record<
  string,
  { url: string; timestamp: number }
> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(PERSISTENT_STREAM_CACHE_KEY)
    return raw ? JSON.parse(raw) : {}
  } catch {
    return {}
  }
}

function setPersistentCache(key: string, url: string) {
  if (typeof localStorage === 'undefined') return
  try {
    const cache = getPersistentCache()
    cache[key] = { url, timestamp: Date.now() }
    localStorage.setItem(PERSISTENT_STREAM_CACHE_KEY, JSON.stringify(cache))
  } catch {}
}

const NOISE_WORDS = [
  'cover',
  'karaoke',
  'ringtone',
  'instrumental',
  'lofi',
  'lo-fi',
  'slowed',
  'reverb',
  '8d',
  'mashup',
  'remix',
]

function cleanText(value: string): string {
  return value
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s*\([^)]*\)/g, ' ')
    .replace(/\s*\[[^\]]*\]/g, ' ')
    .replace(
      /\s*[-–|]\s*(original motion picture soundtrack|soundtrack|telugu|tamil|hindi|malayalam|kannada|punjabi|official|ep|single|album|the 2nd album|part\.\d+).*$/i,
      '',
    )
    .replace(/\s*[-–|]\s*.*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function tokenize(value: string): string[] {
  return cleanText(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 1)
}

interface SaavnSongResult {
  name?: string
  title?: string
  duration?: number
  primaryArtists?: string
  artist?: string
  artists?: {
    primary?: Array<{ name?: string }>
    all?: Array<{ name?: string }>
  }
  downloadUrl?: Array<{ quality?: string; url?: string; link?: string }>
  download_url?: Array<{ quality?: string; url?: string; link?: string }>
  media_url?: Array<{ quality?: string; url?: string; link?: string }>
}

function pickBestAudioUrl(
  results: SaavnSongResult[],
  title: string,
  artist: string,
  preferLowData = false,
): string | null {
  const cleanTitleLower = cleanText(title).toLowerCase()
  const titleTokens = tokenize(title)
  const artistTokens = tokenize(artist)

  if (titleTokens.length === 0) return null

  let bestScore = -1
  let bestUrl: string | null = null

  for (const item of results) {
    const downloads = item.downloadUrl ?? item.download_url ?? item.media_url
    if (!downloads || downloads.length === 0) continue

    const rawName = item.name || item.title || ''
    const candidateRawTitle = cleanText(rawName)
    const candidateTitleLower = candidateRawTitle.toLowerCase()
    const candidateTitleTokens = tokenize(rawName)

    const candidateArtists = [
      item.primaryArtists || '',
      item.artist || '',
      ...(item.artists?.primary ?? []).map((a) => a.name || ''),
      ...(item.artists?.all ?? []).map((a) => a.name || ''),
    ].join(' ')
    const candidateArtistTokens = tokenize(candidateArtists)

    let titleOverlap = 0
    for (const token of titleTokens) {
      if (candidateTitleTokens.includes(token)) titleOverlap++
    }
    if (titleOverlap === 0) continue

    let artistOverlap = 0
    for (const token of artistTokens) {
      if (candidateArtistTokens.includes(token)) artistOverlap++
    }

    // Generic single-word track titles like "Intro" require artist confirmation
    if (
      titleTokens.length === 1 &&
      artistTokens.length > 0 &&
      artistOverlap === 0
    ) {
      continue
    }

    let score = titleOverlap * 2 + artistOverlap * 3
    if (candidateTitleLower === cleanTitleLower) {
      score += 5
    } else if (
      candidateTitleLower.includes(cleanTitleLower) ||
      cleanTitleLower.includes(candidateTitleLower)
    ) {
      score += 2
    }

    // Penalize covers / karaoke / remixes unless specifically requested
    for (const noise of NOISE_WORDS) {
      if (
        candidateTitleLower.includes(noise) &&
        !cleanTitleLower.includes(noise)
      ) {
        score -= 4
      }
    }

    // Require strong match if short track or missing artist
    const minRequiredScore =
      artistTokens.length > 0 && artistOverlap === 0 ? 4 : 2
    if (score < minRequiredScore) continue

    // Quality selection:
    // If preferLowData: prefer 160kbps for 50% data savings on 2G/3G/spotty networks.
    // Otherwise: prefer 320kbps for pristine lossless fidelity.
    let bestDownload:
      | { quality?: string; url?: string; link?: string }
      | undefined
    if (preferLowData) {
      bestDownload =
        downloads.find((d) => d.quality === '160kbps') ??
        downloads.find((d) => d.quality === '96kbps') ??
        downloads.find((d) => d.quality === '320kbps') ??
        downloads[0]
    } else {
      bestDownload =
        downloads.find((d) => d.quality === '320kbps') ??
        downloads.find((d) => d.quality === '160kbps') ??
        downloads[downloads.length - 1]
    }

    const rawUrl = (bestDownload?.url || bestDownload?.link || '').replace(
      /&amp;/g,
      '&',
    )
    if (!rawUrl) continue

    const normalizedUrl = rawUrl.replace(/^http:\/\//i, 'https://')
    if (score > bestScore) {
      bestScore = score
      bestUrl = normalizedUrl
    }
  }

  return bestUrl
}

async function querySaavnEndpoint(
  endpoint: string,
  query: string,
  signal?: AbortSignal,
): Promise<SaavnSongResult[]> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 5000)

  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const url = `${endpoint}?limit=8&query=${encodeURIComponent(query)}`
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) return []
    const json = await resp.json()
    return Array.isArray(json?.data?.results) ? json.data.results : []
  } catch {
    return []
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function queryAudiusFallback(
  query: string,
  title: string,
  artist: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 3500)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const url = `${AUDIUS_SEARCH_ENDPOINT}?query=${encodeURIComponent(query)}&app_name=nothingtolistento`
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) return null
    const json = await resp.json()
    const items = Array.isArray(json?.data) ? json.data : []
    const titleTokens = tokenize(title)
    const artistTokens = tokenize(artist)

    for (const item of items) {
      if (!item?.id || !item?.is_streamable) continue
      const tTok = tokenize(item.title || '')
      const aTok = tokenize(item.user?.name || '')
      const tMatch =
        titleTokens.length > 0 &&
        titleTokens.every((t) => tTok.includes(t))
      const aMatch =
        artistTokens.length === 0 ||
        artistTokens.some((a) => aTok.includes(a))
      if (tMatch && aMatch) {
        return `https://discoveryprovider.audius.co/v1/tracks/${item.id}/stream?app_name=nothingtolistento`
      }
    }
    return null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}

async function queryItunesFallback(
  query: string,
  title: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 3500)
  const onAbort = () => controller.abort()
  signal?.addEventListener('abort', onAbort, { once: true })

  try {
    const url = `${ITUNES_SEARCH_ENDPOINT}?term=${encodeURIComponent(query)}&media=music&entity=song&limit=5`
    const resp = await fetch(url, { signal: controller.signal })
    if (!resp.ok) return null
    const json = await resp.json()
    const results = Array.isArray(json?.results) ? json.results : []
    const titleTokens = tokenize(title)
    for (const r of results) {
      const preview = r?.previewUrl
      if (!preview || typeof preview !== 'string') continue
      const candTok = tokenize(r.trackName || '')
      if (titleTokens.some((t) => candTok.includes(t))) {
        return preview
      }
    }
    return results[0]?.previewUrl ?? null
  } catch {
    return null
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', onAbort)
  }
}

/**
 * Resolves high-fidelity, ad-free direct audio stream for a track.
 * 1. Checks memory cache & persistent localStorage cache (0ms latency).
 * 2. Queries SoulSync-compatible JioSaavn 320kbps lossless mirrors.
 * 3. Falls back cleanly through open-source Audius streams & iTunes CDN preview before YouTube.
 */
export async function resolveAdFreeAudioStream(
  track: {
    title: string
    artist: string
    albumTitle?: string
    videoId?: string
  },
  signal?: AbortSignal,
  options?: { bypassCache?: boolean },
): Promise<string | null> {
  const bypassCache = options?.bypassCache === true
  const baseKey = `${track.title}::${track.artist}`.toLowerCase()
  const inflightKey = bypassCache ? `${baseKey}::fresh` : baseKey

  // 1. In-memory check
  if (!bypassCache && memoryStreamCache.has(baseKey)) {
    return memoryStreamCache.get(baseKey) ?? null
  }

  // 2. Persistent localStorage check (preserves resolution across visits)
  if (!bypassCache) {
    const persistent = getPersistentCache()
    const cachedEntry = persistent[baseKey]
    if (cachedEntry && Date.now() - cachedEntry.timestamp < CACHE_TTL_MS) {
      memoryStreamCache.set(baseKey, cachedEntry.url)
      return cachedEntry.url
    }
  }

  // Deduplicate concurrent resolutions for the same track
  const existingInflight = inflightResolutions.get(inflightKey)
  if (existingInflight) {
    return existingInflight
  }

  const resolvePromise = (async (): Promise<string | null> => {
    const preferLowData = audioCache.isDataSaverActive()
    const cleanedTitle = cleanText(track.title)
    const primaryArtist = cleanText((track.artist || '').split(/[,&]/)[0] || '')
    const searchQueries = [
      `${cleanedTitle} ${primaryArtist}`.trim(),
      cleanedTitle,
    ].filter((q, idx, arr) => q.length > 0 && arr.indexOf(q) === idx)

    // 3. Tier 1: JioSaavn 320kbps / 160kbps lossless mirrors (SoulSync engine)
    for (const endpoint of SAAVN_API_ENDPOINTS) {
      for (const query of searchQueries) {
        if (signal?.aborted) return null
        const results = await querySaavnEndpoint(endpoint, query, signal)
        if (results.length > 0) {
          const audioUrl = pickBestAudioUrl(
            results,
            track.title,
            track.artist,
            preferLowData,
          )
          if (audioUrl) {
            memoryStreamCache.set(baseKey, audioUrl)
            setPersistentCache(baseKey, audioUrl)
            return audioUrl
          }
        }
      }
    }

    // 4. Tier 2: Open-source Audius full-length stream -> iTunes CDN preview
    const primaryQuery = searchQueries[0] || track.title
    if (!signal?.aborted) {
      const audiusUrl = await queryAudiusFallback(
        primaryQuery,
        track.title,
        track.artist,
        signal,
      )
      if (audiusUrl) {
        memoryStreamCache.set(baseKey, audiusUrl)
        setPersistentCache(baseKey, audiusUrl)
        return audiusUrl
      }
    }

    // Only use 30s iTunes preview if no full-length YouTube videoId fallback exists
    if (!signal?.aborted && !track.videoId) {
      const itunesUrl = await queryItunesFallback(
        primaryQuery,
        track.title,
        signal,
      )
      if (itunesUrl) {
        memoryStreamCache.set(baseKey, itunesUrl)
        setPersistentCache(baseKey, itunesUrl)
        return itunesUrl
      }
    }

    memoryStreamCache.set(baseKey, null)
    return null
  })().finally(() => {
    inflightResolutions.delete(inflightKey)
  })

  inflightResolutions.set(inflightKey, resolvePromise)
  return resolvePromise
}

/**
 * Background pre-caching of the next track to eliminate buffering and enable seamless
 * transition in spotty reception areas.
 */
export async function preloadNextTrackAudio(track: {
  title: string
  artist: string
  albumTitle?: string
}): Promise<void> {
  try {
    const url = await resolveAdFreeAudioStream(track)
    if (url) {
      await audioCache.cacheAudio(url, track.title)
    }
  } catch {
    // Non-blocking background prefetch
  }
}
