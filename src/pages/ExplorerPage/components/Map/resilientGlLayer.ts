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

const supportsWebGL2 = (): boolean =>
  typeof WebGL2RenderingContext !== 'undefined'

const cancelPendingTransitionFrame = (instance: MaplibreGLInternal): void => {
  if (instance._pendingTransitionFrame !== null) {
    L.Util.cancelAnimFrame(instance._pendingTransitionFrame)
    instance._pendingTransitionFrame = null
  }
}

const removeDetachedLayer = (map: L.Map, layer: L.MaplibreGL): void => {
  if (map.hasLayer(layer)) {
    map.removeLayer(layer)
  }
}

// DEC-009: Subclass avoids uncancellable rAF and null _map/_glMap errors on unmount.
const SafeMaplibreGL = L.MaplibreGL.extend({
  _pendingTransitionFrame: null as number | null,
  _transitionEnd: function (this: MaplibreGLInternal): void {
    cancelPendingTransitionFrame(this)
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
    cancelPendingTransitionFrame(this)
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
  // DEC-010: Skip style fetch and GL init when WebGL2 is unavailable.
  if (!supportsWebGL2()) {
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
      removeDetachedLayer(map, nextLayer)
      // DEC-010: Degrade silently to parchment map if WebGL2 context creation fails.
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

  requestStyle(true)

  return () => {
    active = false
    resilience.cleanup()
    glLayer = null
  }
}
