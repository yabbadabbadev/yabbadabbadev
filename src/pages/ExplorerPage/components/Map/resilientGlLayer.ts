import L from 'leaflet'
import type { StyleSpecification } from 'maplibre-gl'

import { attachMapResilience } from '../../../../hooks/useMapResilience'
import {
  isVintageFallbackStyle,
  loadVintageMapStyle,
  type MapLibreStyleLike,
} from './vintageMapStyle'

export interface ResilientGlLayerOptions {
  attribution: string
  pixelRatio: number
  updateInterval?: number
}

export function mountResilientMapLibreLayer(
  map: L.Map,
  { attribution, pixelRatio, updateInterval = 16 }: ResilientGlLayerOptions,
): () => void {
  let active = true
  let glLayer: L.MaplibreGL | null = null
  let currentStyle: MapLibreStyleLike | null = null
  let usingFallbackStyle = false
  let isLoadingStyle = false
  let retryPending = false

  const mountLayer = (style: MapLibreStyleLike): void => {
    if (!active) return
    if (glLayer) map.removeLayer(glLayer)
    glLayer = L.maplibreGL({
      style: style as unknown as StyleSpecification,
      attribution,
      updateInterval,
      pixelRatio,
    }).addTo(map)
    resilience.bindCanvas(glLayer.getCanvas())
  }

  const requestStyle = (isInitial: boolean): void => {
    if (!active || isLoadingStyle) return
    isLoadingStyle = true
    void loadVintageMapStyle()
      .then((nextStyle) => {
        if (!active) return
        const isFallback = isVintageFallbackStyle(nextStyle)
        usingFallbackStyle = isFallback
        if (isInitial) {
          currentStyle = nextStyle
          mountLayer(nextStyle)
        } else if (!isFallback) {
          currentStyle = nextStyle
          glLayer
            ?.getMaplibreMap()
            ?.setStyle(nextStyle as unknown as StyleSpecification)
          map.attributionControl?.addAttribution(attribution)
        }
        if (!isFallback) retryPending = false
      })
      .finally(() => {
        isLoadingStyle = false
        if (active && usingFallbackStyle && retryPending) {
          retryPending = false
          requestStyle(false)
        }
      })
  }

  const resilience = attachMapResilience({
    map,
    getGlLayer: () => glLayer,
    onContextLostRecovery: () => currentStyle && mountLayer(currentStyle),
    onRetryStyle: () => {
      if (!active) return
      if (isLoadingStyle) {
        retryPending = true
        return
      }
      if (usingFallbackStyle) requestStyle(false)
    },
  })

  // DEC-005: Load API-key-free OpenFreeMap Positron style recolored in memory
  requestStyle(true)

  return () => {
    active = false
    resilience.cleanup()
    glLayer = null
  }
}
