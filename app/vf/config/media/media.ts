const rawBase = import.meta.env.BASE_URL || '/'
const normalizedBase = rawBase.endsWith('/') ? rawBase.slice(0, -1) : rawBase
// Dynamic cache-buster per session / deployment ensuring fresh textures are loaded without stale HTTP caching
const CACHE_BUST = `?v=${Date.now().toString(36)}`

const mediaConfig = {
  enabled: true,
  baseUrl: import.meta.env.VITE_TEXTURES_BASE_URL ?? `${normalizedBase}/media`,
  preload: 'first', // 'v0', 'first' or false
  compressionFormat: 'dds',
  versions: [
    {
      cols: 18,
      rows: 12,
      width: 1980,
      height: 1980,
      layers: 1,
      layerSrcFormat: `/low/{EXT}/0.{EXT}${CACHE_BUST}`,
      type: 'compressed-grid',
    },
    {
      cols: 18,
      rows: 12,
      width: 1980,
      height: 1980,
      layers: 1,
      layerSrcFormat: `/mid/{EXT}/0.{EXT}${CACHE_BUST}`,
      type: 'compressed-grid',
    },
    {
      cols: 18,
      rows: 12,
      width: 1980,
      height: 1980,
      layers: 1,
      layerSrcFormat: `/high/{EXT}/0.{EXT}${CACHE_BUST}`,
      type: 'compressed-grid',
    },
  ],
}

export default mediaConfig

export const uncompressedSingleMediaVersionConfig = {
  cols: 1,
  rows: 1,
  virtualCols: 18,
  virtualRows: 12,
  tileWidth: 110,
  tileHeight: 165,
  width: 1980,
  height: 1980,
  layers: 216,
  virtualLayers: 1,
  layerIndexStart: 0,
  layerSrcFormat: `/single/{INDEX}.jpg${CACHE_BUST}`,
  type: 'uncompressed-single',
}

export const mediaConfigWithUncompressedSingleVersion = {
  ...mediaConfig,
  versions: [
    ...mediaConfig.versions,
    uncompressedSingleMediaVersionConfig, // always included for mobile fallback
  ],
}
