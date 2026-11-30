const rawBase = import.meta.env.BASE_URL || '/'
const normalizedBase = rawBase.endsWith('/') ? rawBase.slice(0, -1) : rawBase

const mediaConfig = {
  enabled: true,
  baseUrl: import.meta.env.VITE_TEXTURES_BASE_URL ?? `${normalizedBase}/media`,
  preload: 'v0', // 'v0' reveals layer 0 instantly and streams all 47 layers in background so all 10,000 cells display real album art without blocking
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
