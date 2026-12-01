import {
  type LiveStreamRecord,
  resolveLiveCellRecord,
} from '../../services/live-catalog'
import type { VoroforceCell } from '../types'

export interface TrackItem {
  number: number
  title: string
  duration: string
  videoId?: string
  audioUrl?: string
}

export type FilmData = Record<string, any>
export type FilmBatch = FilmData[]
export type FilmBatches = Map<number, FilmBatch>

export class Film {
  tmdbId: number
  imdbId?: string
  title: string
  artist: string
  tagline?: string
  overview?: string
  genres?: string[]
  year: number
  rating: number
  popularity: number
  poster: string
  backdrop: string
  tracks: TrackItem[]
  spotifyId?: string
  appleMusicId?: string
  youtubeId?: string
  audioUrl?: string
  language?: string
  era?: string

  constructor(data: FilmData) {
    this.tmdbId = Number(data.id)
    this.imdbId = data.imdb_id ? String(data.imdb_id) : undefined
    this.title = String(data.title)
    this.artist = data.artist ? String(data.artist) : 'Various Artists'
    const yearSuffix = data.release_year ? ` (${data.release_year})` : ''
    this.tagline = data.tagline
      ? String(data.tagline)
      : data.language
        ? `🔥 ${data.language} Curated Track${yearSuffix}`
        : `🔥 Verified Release${yearSuffix}`
    this.overview = data.overview
      ? String(data.overview)
      : `Official multi-platform stream for '${this.title}' by ${this.artist}. Verified available on Spotify, Apple Music, and YouTube.`
    const rawGenres = data.genres
      ? Array.isArray(data.genres)
        ? data.genres
        : String(data.genres).split(/,\s*/)
      : []
    const lang = data.language ? String(data.language).toLowerCase() : ''
    const uniqueGenres = Array.from(
      new Set(rawGenres.map((g) => String(g).trim()).filter(Boolean)),
    ).filter((g) => g.toLowerCase() !== lang)
    this.genres = uniqueGenres.length > 0 ? uniqueGenres : undefined
    this.year = Number(data.release_year)
    this.rating = Number(data.vote_average) * 10
    this.popularity = Number(data.popularity)
    this.poster = String(data.poster_path)
    this.backdrop = String(data.backdrop_path ?? data.poster_path)
    this.tracks = Array.isArray(data.tracks) ? data.tracks : []
    this.spotifyId = data.spotify_id ? String(data.spotify_id) : undefined
    this.appleMusicId = data.apple_music_id
      ? String(data.apple_music_id)
      : undefined
    this.youtubeId = data.youtube_id ? String(data.youtube_id) : undefined
    this.audioUrl = data.audio_url ? String(data.audio_url) : undefined
    this.language = data.language ? String(data.language) : undefined
    this.era = data.era ? String(data.era) : undefined
  }
}

export const Album = Film
export type AlbumData = FilmData
export type AlbumBatch = FilmBatch
export type AlbumBatches = FilmBatches

const batchLoadPromises = new Map<number, Promise<FilmData[] | undefined>>()
const cachedBatches = new Map<number, FilmData[]>()

export const loadCellFilmBatch = async (
  batchIndex: number,
): Promise<FilmData[] | undefined> => {
  const existing = cachedBatches.get(batchIndex)
  if (existing && existing.length > 0) {
    return existing
  }
  if (batchLoadPromises.has(batchIndex)) {
    return batchLoadPromises.get(batchIndex)
  }
  const promise = (async () => {
    const rawBase = import.meta.env.BASE_URL || '/'
    const normalizedBase = rawBase.endsWith('/') ? rawBase.slice(0, -1) : rawBase
    const baseUrl =
      import.meta.env.VITE_MUSIC_INFO_BASE_URL ??
      import.meta.env.VITE_FILM_INFO_BASE_URL ??
      `${normalizedBase}/json`
    const url = `${baseUrl}/${batchIndex}.json`
    try {
      const response = await fetch(url)
      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`)
      }
      const data = (await response.json()) as FilmData[]
      if (Array.isArray(data) && data.length > 0) {
        cachedBatches.set(batchIndex, data)
      }
      return data
    } catch (error) {
      console.log('batchIndex', batchIndex)
      console.error('Error loading JSON:', error)
    } finally {
      batchLoadPromises.delete(batchIndex)
    }
  })()
  batchLoadPromises.set(batchIndex, promise)
  return promise
}

export function hashCellId(cellId: number): number {
  let h = ((cellId ^ 61) ^ (cellId >>> 16)) >>> 0
  h = (h + ((h << 3) >>> 0)) >>> 0
  h = (h ^ (h >>> 4)) >>> 0
  h = Math.imul(h, 0x27d4eb2d) >>> 0
  h = (h ^ (h >>> 15)) >>> 0
  return h >>> 0
}

/**
 * Mirrors the exact GLSL mapping in `main.frag` (`mediaColor`):
 * cells 0..(totalSlots-1) map 1:1, while outer cells in 25k/50k galaxies
 * hash deterministically into [0, totalSlots) so sphere artwork and
 * hovered/clicked songs always match 1:1 with zero jumbled previews.
 */
export function resolveCatalogIndex(
  rawId: number,
  totalSlots = 10000,
): number {
  if (rawId < 0 || totalSlots <= 0) return 0
  if (rawId < totalSlots) return rawId
  return hashCellId(rawId) % totalSlots
}

function hslToHex(h: number, s: number, l: number): string {
  l /= 100
  const a = (s * Math.min(l, 1 - l)) / 100
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1)
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

const COSMIC_PREFIXES = [
  'Supernova',
  'Starlight',
  'Nebula',
  'Solar',
  'Quantum',
  'Cosmic',
  'Lunar',
  'Astral',
  'Orion',
  'Celestial',
  'Galaxy',
  'Aurora',
  'Velvet',
  'Midnight',
  'Echo',
  'Neon',
  'Infinite',
  'Horizon',
  'Voyager',
  'Pulse',
  'Chrono',
  'Hyperion',
  'Eclipse',
  'Zenith',
  'Andromeda',
  'Polaris',
  'Radiance',
  'Vortex',
  'Symphony',
  'Mirage',
  'Apex',
  'Solstice',
  'Equinox',
  'Aether',
  'Gravity',
  'Helios',
  'Obsidian',
  'Prism',
  'Spectra',
  'Nova',
]

const COSMIC_NOUNS = [
  'Echoes',
  'Drifter',
  'Harmony',
  'Odyssey',
  'Frequency',
  'Rhapsody',
  'Lullaby',
  'Groove',
  'Serenade',
  'Resonance',
  'Transmission',
  'Waves',
  'Melody',
  'Horizon',
  'Vibration',
  'Constellation',
  'Reverie',
  'Mirage',
  'Dimension',
  'Interlude',
  'Solitude',
  'Illumination',
  'Cadence',
  'Breeze',
  'Current',
  'Sonata',
  'Nocturne',
  'Pulse',
  'Overture',
  'Ascent',
  'Parallax',
  'Beacon',
  'Wavelength',
  'Miracle',
  'Whisper',
  'Euphoria',
]

const COSMIC_ARTISTS = [
  'Astra Project',
  'Nova Collective',
  'Cosmo Sonics',
  'Quantum Ensemble',
  'Drift Syndicate',
  'Solar Echoes',
  'Starlight Symphony',
  'Vortex Mind',
  'Lofi Voyager',
  'Nebula Band',
  'Orbital Beats',
  'Midnight Pulsar',
  'Chronos Trio',
  'Hyperion Sound',
  'Aurora Drift',
  'Echoes of Andromeda',
  'The Stargazers',
  'Celestial Drift',
  'Deep Space Quartet',
  'The Solar Wind',
  'Zero Gravity Sound',
  'Luna Phase',
  'Polaris Express',
  'Aether Lab',
  'Stellar Groove',
  'Obsidian Wave',
  'Prismatic Echo',
  'Singularity Jazz',
]

const COSMIC_GENRES = [
  'Cosmic Lo-Fi',
  'Ambient Space',
  'Synthwave',
  'Electronic',
  'Post-Rock',
  'Dream Pop',
  'Chillwave',
  'Neo-Classical',
  'Instrumental',
  'Deep House',
  'Atmospheric',
  'Space Rock',
  'Downtempo',
  'IDM',
]

const COSMIC_TAGLINES = [
  'A sonic journey through uncharted stellar frequencies.',
  'Transcending light-years through deep cosmic resonance.',
  'Analog warmth drifting through the infinite digital void.',
  'Recorded on the edge of the galactic rim.',
  'Pure cosmic vinyl vibrations for deep listening.',
  'An ethereal transmission from distant star systems.',
  'Harmonics captured amidst the silence of the cosmos.',
  'Where celestial gravity meets acoustic warmth.',
]

export function generateCosmicVinylSvg(
  rawId: number,
  title: string,
  artist: string,
  labelColor: string,
  accentColor: string,
): string {
  const safeTitle = title.replace(/[<>&'"]/g, '')
  const safeArtist = artist.replace(/[<>&'"]/g, '')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">
  <defs>
    <radialGradient id="v" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#0e0e11" />
      <stop offset="65%" stop-color="#141418" />
      <stop offset="85%" stop-color="#0a0a0c" />
      <stop offset="100%" stop-color="#030304" />
    </radialGradient>
    <radialGradient id="lbl" cx="45%" cy="45%" r="55%">
      <stop offset="0%" stop-color="${accentColor}" />
      <stop offset="100%" stop-color="${labelColor}" />
    </radialGradient>
    <linearGradient id="sh" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="rgba(255,255,255,0.15)" />
      <stop offset="50%" stop-color="rgba(255,255,255,0.0)" />
      <stop offset="100%" stop-color="rgba(255,255,255,0.08)" />
    </linearGradient>
  </defs>
  <rect width="500" height="500" fill="#08080a" />
  <circle cx="250" cy="250" r="236" fill="url(#v)" stroke="#222226" stroke-width="2" />
  <circle cx="250" cy="250" r="218" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="1.2" />
  <circle cx="250" cy="250" r="198" fill="none" stroke="rgba(255,255,255,0.04)" stroke-width="1.0" />
  <circle cx="250" cy="250" r="178" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1.4" />
  <circle cx="250" cy="250" r="158" fill="none" stroke="rgba(255,255,255,0.03)" stroke-width="1.0" />
  <circle cx="250" cy="250" r="138" fill="none" stroke="rgba(255,255,255,0.05)" stroke-width="1.2" />
  <path d="M 250 250 L 50 120 A 236 236 0 0 1 120 50 Z" fill="url(#sh)" />
  <path d="M 250 250 L 450 380 A 236 236 0 0 1 380 450 Z" fill="url(#sh)" />
  <circle cx="250" cy="250" r="102" fill="url(#lbl)" stroke="#ffffff" stroke-width="1.5" stroke-opacity="0.35" />
  <circle cx="250" cy="250" r="84" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="1" stroke-dasharray="3,3" />
  <text x="250" y="205" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle" letter-spacing="1.5">NOTHING TO LISTEN TO • #${rawId}</text>
  <text x="250" y="235" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="800" fill="#ffffff" text-anchor="middle">${safeTitle}</text>
  <text x="250" y="278" font-family="system-ui, -apple-system, sans-serif" font-size="12" font-weight="600" fill="rgba(255,255,255,0.9)" text-anchor="middle">${safeArtist}</text>
  <circle cx="250" cy="250" r="18" fill="#18181b" stroke="#71717a" stroke-width="2" />
  <circle cx="250" cy="250" r="8" fill="#000000" />
</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export function createProceduralCosmicFilm(rawId: number): Film {
  const h1 = hashCellId(rawId)
  const h2 = hashCellId(h1 ^ 0x9e3779b9)
  const h3 = hashCellId(h2 ^ 0x85ebca6b)
  const h4 = hashCellId(h3 ^ 0xc2b2ae35)
  const h5 = hashCellId(h4 ^ 0x27d4eb2d)

  const hue = Math.round(((h1 % 10000) / 10000) * 360)
  const labelColor = hslToHex(hue, 75, 45)
  const accentColor = hslToHex((hue + 45) % 360, 85, 60)

  const prefix = COSMIC_PREFIXES[h1 % COSMIC_PREFIXES.length]
  const noun = COSMIC_NOUNS[h2 % COSMIC_NOUNS.length]
  const title = `${prefix} ${noun} (Opus ${rawId})`
  const artist = COSMIC_ARTISTS[h3 % COSMIC_ARTISTS.length]
  const genre = COSMIC_GENRES[h4 % COSMIC_GENRES.length]
  const year = 1975 + (h5 % 51)
  const rating = 8.5 + (h4 % 14) / 10
  const popularity = 70 + (h5 % 30)
  const tagline = COSMIC_TAGLINES[h2 % COSMIC_TAGLINES.length]
  const overview = `Procedurally synthesized cosmic vinyl track for cell #${rawId}. Features authentic analog groove textures and celestial frequencies.`

  const posterSvg = generateCosmicVinylSvg(
    rawId,
    title,
    artist,
    labelColor,
    accentColor,
  )

  return new Film({
    id: rawId,
    title,
    artist,
    genres: [genre, 'Cosmic Vinyl'],
    release_year: year,
    vote_average: rating,
    popularity,
    tagline,
    overview,
    poster_path: posterSvg,
    backdrop_path: posterSvg,
    language: 'Instrumental',
    era: `${Math.floor(year / 10) * 10}s`,
    tracks: [
      {
        number: 1,
        title,
        duration: '3:45',
      },
    ],
  })
}

export const getCellFilm = async (
  cell: VoroforceCell,
  filmBatches: FilmBatches,
) => {
  if (!cell) return
  // In Nothing to Listen to, all curated commercial songs are stored in batch 0
  const subgrid = 0
  // Primary lookup is cell.id because that is the exact ID sampled by main.frag in uCellIdMapTexture
  const rawId =
    (typeof cell.id === 'number' && !Number.isNaN(cell.id) && cell.id >= 0
      ? cell.id
      : undefined) ??
    (typeof cell.subgridIndex === 'number' &&
    !Number.isNaN(cell.subgridIndex) &&
    cell.subgridIndex >= 0
      ? cell.subgridIndex
      : undefined) ??
    (typeof cell.index === 'number' &&
    !Number.isNaN(cell.index) &&
    cell.index >= 0
      ? cell.index
      : 0)
  let filmBatch = filmBatches.get(subgrid)
  if (!filmBatch || filmBatch.length === 0) {
    filmBatch = await loadCellFilmBatch(subgrid)
    if (filmBatch) {
      filmBatches.set(subgrid, filmBatch)
    }
  }

  // 1. Resolve deterministically into the verified 10,000-song catalog matching main.frag 1:1
  const batchLen = filmBatch && filmBatch.length > 0 ? filmBatch.length : 0
  if (batchLen > 0) {
    const mappedId = resolveCatalogIndex(rawId, Math.min(10000, batchLen))
    if (filmBatch?.[mappedId]) {
      return new Film(filmBatch[mappedId])
    }
  }

  // 2. Live streaming fallback if catalog batch is unavailable
  const liveRecord = await resolveLiveCellRecord(
    rawId,
    filmBatch as LiveStreamRecord[] | undefined,
  )
  if (liveRecord) {
    return new Film(liveRecord)
  }

  // 3. Final fallback only if offline with zero batch data
  return createProceduralCosmicFilm(rawId)
}

export const getCellAlbum = getCellFilm
