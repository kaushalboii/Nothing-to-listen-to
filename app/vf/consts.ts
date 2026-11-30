export enum VOROFORCE_MODE {
  preview = 0,
  select = 1,
  intro = 2,
}

export const DEFAULT_VOROFORCE_MODE: VOROFORCE_MODE = VOROFORCE_MODE.preview

export enum VOROFORCE_PRESET {
  mobile = 'mobile',
  minimal = 'minimal',
  contours = 'contours',
  depth = 'depth',
  chaos = 'chaos',
}

export const DEFAULT_VOROFORCE_PRESET: VOROFORCE_PRESET =
  VOROFORCE_PRESET.minimal

export enum DEVICE_CLASS {
  mobile = 0,
  low = 1,
  mid = 2,
  high = 3,
}

export type PresetItem = {
  id: VOROFORCE_PRESET
  name: string
  videoSrc?: string
  imgSrc?: string
  recommendedDeviceClass?: DEVICE_CLASS
  wip?: boolean
  disabled?: boolean
}

export type PresetItems = Array<PresetItem | Array<PresetItem>>

export const PRESET_ITEMS: PresetItems = [
  {
    id: VOROFORCE_PRESET.mobile,
    name: 'Mobile',
  },
  {
    id: VOROFORCE_PRESET.depth,
    name: 'Depth',
    recommendedDeviceClass: DEVICE_CLASS.high,
  },
  {
    id: VOROFORCE_PRESET.minimal,
    name: 'Minimal',
    recommendedDeviceClass: DEVICE_CLASS.low,
  },
  [
    {
      id: VOROFORCE_PRESET.chaos,
      name: 'Chaos',
      recommendedDeviceClass: DEVICE_CLASS.mid,
      wip: true,
    },
    {
      id: VOROFORCE_PRESET.contours,
      name: 'Contours',
      recommendedDeviceClass: DEVICE_CLASS.mid,
      wip: true,
      disabled: true,
    },
  ],
]

export enum CELL_LIMIT {
  min = 216,
  xxs = 1000,
  xs = 5000,
  full = 10000,
  sm = 25000,
  md = 50000,
  lg = 100000,
}

export const CELL_LIMIT_ITEMS = [
  {
    value: CELL_LIMIT.full,
    label: '10,000 (Full Real Catalog • 100% Unique)',
    recommendedDeviceClass: DEVICE_CLASS.high,
  },
  {
    value: CELL_LIMIT.xs,
    label: '5,000 (Galaxy • 100% Real Songs)',
    recommendedDeviceClass: DEVICE_CLASS.mid,
  },
  {
    value: CELL_LIMIT.xxs,
    label: '1,000 (100% Unique Songs • No Repeats)',
    recommendedDeviceClass: DEVICE_CLASS.mobile,
  },
  {
    value: CELL_LIMIT.min,
    label: '216 (Compact • Curated)',
  },
  {
    value: CELL_LIMIT.sm,
    label: '25,000 (Deep Space • 100% Unique)',
  },
  {
    value: CELL_LIMIT.md,
    label: '50,000 (Cosmos • 100% Unique)',
  },
  {
    value: CELL_LIMIT.lg,
    label: '100,000 (Infinite Galaxy • 100% Unique)',
    doNotRecommend: true,
  },
]

export const DEVICE_CLASS_ITEMS = [
  {
    id: DEVICE_CLASS.mobile,
    name: '📱Mobile',
  },
  {
    id: DEVICE_CLASS.low,
    name: '🥔 Potato',
  },
  {
    id: DEVICE_CLASS.mid,
    name: '😐 Mid-range',
  },
  {
    id: DEVICE_CLASS.high,
    name: '💪 High-end',
  },
]

export const OBSCURE_VISUAL_DEFECTS = true
