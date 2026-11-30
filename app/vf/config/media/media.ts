const rawBase = import.meta.env.BASE_URL || '/'
const normalizedBase = rawBase.endsWith('/') ? rawBase.slice(0, -1) : rawBase

const mediaConfig = {
  enabled: true,
  baseUrl: import.meta.env.VITE_TEXTURES_BASE_URL ?? `${normalizedBase}/media`,
  preload: 'first', // 'first' preloads layer 0 instantly for sub-second startup, streaming subsequent layers progressively
  compressionFormat: 'dds',
  versions: [
    {
      cols: 18,
      rows: 12,
      width: 1980,
      height: 1980,
      layers: 47,
      layerSrcFormat: '/low/{EXT}/{INDEX}.{EXT}',
      type: 'compressed-grid',
    },
    {
      cols: 18,
      rows: 12,
      width: 1980,
      height: 1980,
      layers: 47,
      layerSrcFormat: '/mid/{EXT}/{INDEX}.{EXT}',
      type: 'compressed-grid',
    },
    {
      cols: 18,
      rows: 12,
      width: 1980,
      height: 1980,
      layers: 47,
      layerSrcFormat: '/high/{EXT}/{INDEX}.{EXT}',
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
  layers: 10152,
  virtualLayers: 47,
  layerIndexStart: 0,
  layerSrcFormat: '/single/{INDEX}.jpg',
  type: 'uncompressed-single',
}

export const mediaConfigWithUncompressedSingleVersion = {
  ...mediaConfig,
  versions: [
    ...mediaConfig.versions,
    uncompressedSingleMediaVersionConfig, // always included for mobile fallback
  ],
}
