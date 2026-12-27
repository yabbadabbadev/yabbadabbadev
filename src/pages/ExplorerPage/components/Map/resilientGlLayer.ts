import L from 'leaflet'
import {
  GPUInitializationError,
  type Map as MapLibreMap,
  type MapOptions as LibreGLMapOptions,
  type StyleSpecification,
} from 'maplibre-gl'
import '@maplibre/maplibre-gl-leaflet'

import { attachMapResilience } from '@/hooks/useMapResilience'

import {
  isVintageFallbackStyle,
  loadVintageMapStyle,
  type MapLibreStyleLike,
} from './vintageMapStyle'

interface MaplibreGLInternal {
  _map: (L.Map & { _proxy?: HTMLElement }) | null
  _glMap: (MapLibreMap & { _actualCanvas?: HTMLCanvasElement }) | null
  _container?: HTMLDivElement
  _pendingTransitionFrame: number | null
  _resizeContainer: () => void
  _transitionEnd: () => void
  _zoomEnd: () => void
}

// DEC-009: Subclass @maplibre/maplibre-gl-leaflet so _transitionEnd cancels its
// pending requestAnimationFrame on remove and guards against detached _map/_glMap.
const SafeMaplibreGL = L.MaplibreGL.extend({
  _pendingTransitionFrame: null as number | null,
  _transitionEnd: function (this: MaplibreGLInternal): void {
    if (this._pendingTransitionFrame !== null) {
      L.Util.cancelAnimFrame(this._pendingTransitionFrame)
    }
    this._pendingTransitionFrame = L.Util.requestAnimFrame(() => {
      this._pendingTransitionFrame = null
      const map = this._map
      const glMap = this._glMap
      if (!map || !glMap) return
      const zoom = map.getZoom()
      const center = map.getCenter()
      const offset = map.latLngToContainerPoint(map.getBounds().getNorthWest())
      this._resizeContainer()
      if (glMap._actualCanvas) {
        L.DomUtil.setTransform(glMap._actualCanvas, offset, 1)
      }
      glMap.once('moveend', () => {
        if (!this._map || !this._glMap) return
        this._zoomEnd()
      })
      glMap.jumpTo({
        center,
        zoom: zoom - 1,
      })
    })
  },
  onRemove: function (this: MaplibreGLInternal, map: L.Map): void {
    if (this._pendingTransitionFrame !== null) {
      L.Util.cancelAnimFrame(this._pendingTransitionFrame)
      this._pendingTransitionFrame = null
    }
    if (!this._glMap) {
      if (this._map?._proxy && this._map.options.zoomAnimation) {
        L.DomEvent.off(
          this._map._proxy,
          L.DomUtil.TRANSITION_END,
          this._transitionEnd,
          this,
        )
      }
      this._container?.remove()
      return
    }
    L.MaplibreGL.prototype.onRemove.call(this, map)
  },
}) as unknown as new (
  options: Omit<LibreGLMapOptions, 'container'> &
    L.LayerOptions & { updateInterval?: number },
) => L.MaplibreGL

export interface ResilientGlLayerOptions {
  attribution: string
  pixelRatio: number
  updateInterval?: number
}

export function mountResilientMapLibreLayer(
  map: L.Map,
  { attribution, pixelRatio, updateInterval = 16 }: ResilientGlLayerOptions,
): () => void {
  // DEC-010: Skip MapLibre style fetch and GL initialization when WebGL2 is unavailable.
  if (typeof WebGL2RenderingContext === 'undefined') {
    return () => {}
  }

  let active = true
  let webglUnavailable = false
  let glLayer: L.MaplibreGL | null = null
  let currentStyle: MapLibreStyleLike | null = null
  let usingFallbackStyle = false
  let isLoadingStyle = false
  let retryPending = false

  const mountLayer = (style: MapLibreStyleLike): void => {
    if (!active || webglUnavailable) return
    if (glLayer) {
      map.removeLayer(glLayer)
      glLayer = null
    }
    const nextLayer = new SafeMaplibreGL({
      style: style as unknown as StyleSpecification,
      attribution,
      updateInterval,
      pixelRatio,
    })
    try {
      nextLayer.addTo(map)
    } catch (error) {
      if (map.hasLayer(nextLayer)) {
        map.removeLayer(nextLayer)
      }
      // DEC-010: Fall back silently to the parchment Leaflet map when WebGL2 context creation fails.
      if (error instanceof GPUInitializationError) {
        webglUnavailable = true
        retryPending = false
        resilience.cleanup()
        return
      }
      throw error
    }
    glLayer = nextLayer
    resilience.bindCanvas(nextLayer.getCanvas())
  }

  const requestStyle = (isInitial: boolean): void => {
    if (!active || isLoadingStyle || webglUnavailable) return
    isLoadingStyle = true
    void loadVintageMapStyle()
      .then((nextStyle) => {
        if (!active || webglUnavailable) return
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
        if (active && !webglUnavailable && usingFallbackStyle && retryPending) {
          retryPending = false
          requestStyle(false)
        }
      })
  }

  const resilience = attachMapResilience({
    map,
    getGlLayer: () => glLayer,
    onContextLostRecovery: () => {
      if (webglUnavailable || !currentStyle) return
      mountLayer(currentStyle)
    },
    onRetryStyle: () => {
      if (!active || webglUnavailable) return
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
