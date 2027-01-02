export const OPENFREEMAP_BASE_STYLE_URL =
  'https://tiles.openfreemap.org/styles/positron'

export interface MapLibreLayerLike {
  id: string
  type: string
  'source-layer'?: string
  paint?: Record<string, unknown>
  [key: string]: unknown
}

export interface MapLibreStyleLike {
  version: 8
  sources: Record<string, unknown>
  layers: MapLibreLayerLike[]
  [key: string]: unknown
}

const VINTAGE_COLORS = {
  background: '#e6cfa0',
  waterFill: '#8db6b2',
  waterLine: '#7aa5a1',
  landcover: '#dcc089',
  park: '#cfb076',
  boundary: '#6e4b2a',
  transportation: '#b38e5d',
  text: '#362211',
  textHalo: 'rgba(244, 232, 204, 0.85)',
} as const

interface LayerRecolorRule {
  types?: readonly string[]
  sourceLayers?: readonly string[]
  idKeywords?: readonly string[]
  apply: (layer: MapLibreLayerLike, paint: Record<string, unknown>) => void
}

const LAYER_RECOLOR_RULES: readonly LayerRecolorRule[] = [
  {
    types: ['background'],
    apply: (_layer, paint) => {
      paint['background-color'] = VINTAGE_COLORS.background
    },
  },
  {
    sourceLayers: ['water', 'waterway'],
    idKeywords: ['water'],
    apply: (layer, paint) => {
      if (layer.type === 'fill') {
        paint['fill-color'] = VINTAGE_COLORS.waterFill
      } else if (layer.type === 'line') {
        paint['line-color'] = VINTAGE_COLORS.waterLine
      }
    },
  },
  {
    types: ['fill'],
    sourceLayers: ['park'],
    idKeywords: ['park', 'wood', 'forest'],
    apply: (_layer, paint) => {
      paint['fill-color'] = VINTAGE_COLORS.park
    },
  },
  {
    types: ['fill'],
    sourceLayers: ['landcover', 'landuse'],
    idKeywords: ['landcover', 'landuse'],
    apply: (_layer, paint) => {
      paint['fill-color'] = VINTAGE_COLORS.landcover
    },
  },
  {
    types: ['line'],
    sourceLayers: ['boundary'],
    idKeywords: ['boundary'],
    apply: (_layer, paint) => {
      paint['line-color'] = VINTAGE_COLORS.boundary
      paint['line-opacity'] = 0.72
    },
  },
  {
    types: ['line'],
    sourceLayers: ['transportation'],
    idKeywords: ['road', 'highway', 'tunnel', 'bridge'],
    apply: (_layer, paint) => {
      paint['line-color'] = VINTAGE_COLORS.transportation
    },
  },
  {
    types: ['symbol'],
    apply: (_layer, paint) => {
      paint['text-color'] = VINTAGE_COLORS.text
      paint['text-halo-color'] = VINTAGE_COLORS.textHalo
      paint['text-halo-width'] = 1.2
    },
  },
]

const matchesLayer = (
  layer: MapLibreLayerLike,
  rule: LayerRecolorRule,
): boolean => {
  if (rule.types && !rule.types.includes(layer.type)) {
    return false
  }
  if (!rule.sourceLayers && !rule.idKeywords) {
    return true
  }
  const sourceLayer = layer['source-layer'] ?? ''
  const id = layer.id.toLowerCase()
  const matchesSource = rule.sourceLayers?.includes(sourceLayer) ?? false
  const matchesKeyword =
    rule.idKeywords?.some((keyword) => id.includes(keyword)) ?? false
  return matchesSource || matchesKeyword
}

function recolorLayer(layer: MapLibreLayerLike): MapLibreLayerLike {
  const nextPaint: Record<string, unknown> = layer.paint
    ? { ...layer.paint }
    : {}
  const rule = LAYER_RECOLOR_RULES.find((candidate) =>
    matchesLayer(layer, candidate),
  )

  if (!rule) {
    return layer.paint ? { ...layer, paint: nextPaint } : { ...layer }
  }

  rule.apply(layer, nextPaint)
  return { ...layer, paint: nextPaint }
}

function isMapLibreStyleLike(value: unknown): value is MapLibreStyleLike {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    candidate.version === 8 &&
    typeof candidate.sources === 'object' &&
    candidate.sources !== null &&
    !Array.isArray(candidate.sources) &&
    Array.isArray(candidate.layers)
  )
}

export const DEFAULT_STYLE_TIMEOUT_MS = 6000
const VINTAGE_STYLE_CACHE_KEY = 'vintage-map-style-v1'

export interface LoadVintageStyleOptions {
  timeoutMs?: number
}

export const VINTAGE_FALLBACK_STYLE: MapLibreStyleLike = {
  version: 8,
  sources: {},
  layers: [
    {
      id: 'background',
      type: 'background',
      paint: { 'background-color': VINTAGE_COLORS.background },
    },
  ],
}

export function isVintageFallbackStyle(style: MapLibreStyleLike): boolean {
  return style === VINTAGE_FALLBACK_STYLE
}

function readCachedVintageStyle(): MapLibreStyleLike | null {
  if (import.meta.env.MODE === 'test' || typeof window === 'undefined') {
    return null
  }
  try {
    const raw = window.sessionStorage.getItem(VINTAGE_STYLE_CACHE_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    if (isMapLibreStyleLike(parsed)) {
      return parsed
    }
    window.sessionStorage.removeItem(VINTAGE_STYLE_CACHE_KEY)
    return null
  } catch {
    return null
  }
}

function safelyWriteCache(style: MapLibreStyleLike): void {
  if (import.meta.env.MODE === 'test' || typeof window === 'undefined') {
    return
  }
  try {
    window.sessionStorage.setItem(
      VINTAGE_STYLE_CACHE_KEY,
      JSON.stringify(style),
    )
  } catch {
    return
  }
}

export function applyVintageThemeToStyle(
  rawStyle: MapLibreStyleLike,
): MapLibreStyleLike {
  return {
    ...rawStyle,
    layers: rawStyle.layers.map(recolorLayer),
  }
}

export async function loadVintageMapStyle(
  options?: LoadVintageStyleOptions,
): Promise<MapLibreStyleLike> {
  const cached = readCachedVintageStyle()
  if (cached) {
    return cached
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_STYLE_TIMEOUT_MS
  const controller = new AbortController()
  const timeoutId = globalThis.setTimeout(() => {
    controller.abort()
  }, timeoutMs)

  try {
    const response = await fetch(OPENFREEMAP_BASE_STYLE_URL, {
      signal: controller.signal,
    })
    if (!response.ok) {
      return VINTAGE_FALLBACK_STYLE
    }

    const rawStyle: unknown = await response.json()
    if (!isMapLibreStyleLike(rawStyle)) {
      return VINTAGE_FALLBACK_STYLE
    }

    const vintageStyle = applyVintageThemeToStyle(rawStyle)
    safelyWriteCache(vintageStyle)
    return vintageStyle
  } catch {
    return VINTAGE_FALLBACK_STYLE
  } finally {
    globalThis.clearTimeout(timeoutId)
  }
}
