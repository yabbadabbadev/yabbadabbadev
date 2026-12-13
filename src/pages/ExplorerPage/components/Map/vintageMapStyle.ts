// DEC-005: Client-side recoloring of OpenFreeMap Positron vector style (no API key)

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

function isWaterLayer(layer: MapLibreLayerLike): boolean {
  const sourceLayer = layer['source-layer'] ?? ''
  const id = layer.id.toLowerCase()
  return (
    sourceLayer === 'water' ||
    sourceLayer === 'waterway' ||
    id.includes('water')
  )
}

function isParkLayer(layer: MapLibreLayerLike): boolean {
  const sourceLayer = layer['source-layer'] ?? ''
  const id = layer.id.toLowerCase()
  return (
    sourceLayer === 'park' ||
    id.includes('park') ||
    id.includes('wood') ||
    id.includes('forest')
  )
}

function isLandLayer(layer: MapLibreLayerLike): boolean {
  const sourceLayer = layer['source-layer'] ?? ''
  const id = layer.id.toLowerCase()
  return (
    sourceLayer === 'landcover' ||
    sourceLayer === 'landuse' ||
    id.includes('landcover') ||
    id.includes('landuse')
  )
}

function isBoundaryLayer(layer: MapLibreLayerLike): boolean {
  const sourceLayer = layer['source-layer'] ?? ''
  const id = layer.id.toLowerCase()
  return sourceLayer === 'boundary' || id.includes('boundary')
}

function isTransportationLayer(layer: MapLibreLayerLike): boolean {
  const sourceLayer = layer['source-layer'] ?? ''
  const id = layer.id.toLowerCase()
  return (
    sourceLayer === 'transportation' ||
    id.includes('road') ||
    id.includes('highway') ||
    id.includes('tunnel') ||
    id.includes('bridge')
  )
}

function recolorLayer(layer: MapLibreLayerLike): MapLibreLayerLike {
  const nextPaint: Record<string, unknown> = layer.paint
    ? { ...layer.paint }
    : {}

  if (layer.type === 'background') {
    nextPaint['background-color'] = VINTAGE_COLORS.background
    return { ...layer, paint: nextPaint }
  }

  if (isWaterLayer(layer)) {
    if (layer.type === 'fill') {
      nextPaint['fill-color'] = VINTAGE_COLORS.waterFill
    } else if (layer.type === 'line') {
      nextPaint['line-color'] = VINTAGE_COLORS.waterLine
    }
    return { ...layer, paint: nextPaint }
  }

  if (layer.type === 'fill' && isParkLayer(layer)) {
    nextPaint['fill-color'] = VINTAGE_COLORS.park
    return { ...layer, paint: nextPaint }
  }

  if (layer.type === 'fill' && isLandLayer(layer)) {
    nextPaint['fill-color'] = VINTAGE_COLORS.landcover
    return { ...layer, paint: nextPaint }
  }

  if (layer.type === 'line' && isBoundaryLayer(layer)) {
    nextPaint['line-color'] = VINTAGE_COLORS.boundary
    nextPaint['line-opacity'] = 0.72
    return { ...layer, paint: nextPaint }
  }

  if (layer.type === 'line' && isTransportationLayer(layer)) {
    nextPaint['line-color'] = VINTAGE_COLORS.transportation
    return { ...layer, paint: nextPaint }
  }

  if (layer.type === 'symbol') {
    nextPaint['text-color'] = VINTAGE_COLORS.text
    nextPaint['text-halo-color'] = VINTAGE_COLORS.textHalo
    nextPaint['text-halo-width'] = 1.2
    return { ...layer, paint: nextPaint }
  }

  return layer.paint ? { ...layer, paint: nextPaint } : { ...layer }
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

function writeCachedVintageStyle(style: MapLibreStyleLike): void {
  if (import.meta.env.MODE === 'test' || typeof window === 'undefined') {
    return
  }
  try {
    window.sessionStorage.setItem(
      VINTAGE_STYLE_CACHE_KEY,
      JSON.stringify(style),
    )
  } catch {
    // Ignore quota or private-browsing storage errors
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
    writeCachedVintageStyle(vintageStyle)
    return vintageStyle
  } catch {
    return VINTAGE_FALLBACK_STYLE
  } finally {
    globalThis.clearTimeout(timeoutId)
  }
}
