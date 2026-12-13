import type * as L from 'leaflet'
import type {
  Map as MapLibreMap,
  MapOptions as LibreGLMapOptions,
} from 'maplibre-gl'

declare module 'leaflet' {
  interface MaplibreGL extends L.Layer {
    getMaplibreMap(): MapLibreMap | null
    getCanvas(): HTMLCanvasElement
  }

  function maplibreGL(
    options: Omit<LibreGLMapOptions, 'container'> &
      L.LayerOptions & {
        updateInterval?: number
      },
  ): MaplibreGL
}
