import type * as L from 'leaflet'
import type { MapOptions as LibreGLMapOptions } from 'maplibre-gl'

declare module 'leaflet' {
  function maplibreGL(
    options: Omit<LibreGLMapOptions, 'container'> &
      L.LayerOptions & {
        updateInterval?: number
      },
  ): MaplibreGL
}
