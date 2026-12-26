import L from 'leaflet'

import type { RouteStop } from '../utils/routeGeometry'

export const ROUTE_COLOR = '#c81e1e'

export const ROUTE_POLYLINE_OPTIONS: L.PolylineOptions = {
  color: ROUTE_COLOR,
  weight: 4,
  opacity: 0.94,
  lineCap: 'round',
  lineJoin: 'round',
}

export const createStopDot = (stop: RouteStop): L.CircleMarker =>
  L.circleMarker([stop.lat, stop.lon], {
    radius: 6,
    color: '#faf6ee',
    weight: 2.2,
    fillColor: ROUTE_COLOR,
    fillOpacity: 1,
    interactive: false,
  })

export interface PlaneTransformState {
  bearing: number
  altitude: number
  bankDeg?: number
}

const PLANE_ICON_SIZE = 56
const PLANE_ICON_ANCHOR = 28

const PLANE_SILHOUETTE_PATH =
  'M32 4 C33.8 4 35.1 7.2 35.3 13 L35.6 22.5 L57.5 30.8 C59.1 31.4 59.5 33.4 58.3 34.4 L55.8 36.2 L35.6 33.6 L35.1 47.4 L43.2 52.2 L43.2 55.4 L34.2 53.6 L32 58.2 L29.8 53.6 L20.8 55.4 L20.8 52.2 L28.9 47.4 L28.4 33.6 L8.2 36.2 L5.7 34.4 C4.5 33.4 4.9 31.4 6.5 30.8 L28.4 22.5 L28.7 13 C28.9 7.2 30.2 4 32 4 Z'

export const createPlaneIcon = (bearing: number): L.DivIcon =>
  L.divIcon({
    className: 'route-plane-icon',
    iconSize: [PLANE_ICON_SIZE, PLANE_ICON_SIZE],
    iconAnchor: [PLANE_ICON_ANCHOR, PLANE_ICON_ANCHOR],
    html: `<div class="route-plane-stage" role="img" aria-label="Avión de la ruta">
      <div class="route-plane-shadow" style="transform: translate(2px, 3px) rotate(${bearing.toFixed(1)}deg) scale(0.9)">
        <svg class="route-plane-shadow-svg" viewBox="0 0 64 64" width="${PLANE_ICON_SIZE}" height="${PLANE_ICON_SIZE}" aria-hidden="true">
          <path d="${PLANE_SILHOUETTE_PATH}" fill="#2b1d12" />
        </svg>
      </div>
      <div class="route-plane-rotator" style="transform: rotate(${bearing.toFixed(1)}deg) scale(0.94)">
        <svg class="route-plane-svg" viewBox="0 0 64 64" width="${PLANE_ICON_SIZE}" height="${PLANE_ICON_SIZE}" aria-hidden="true">
          <path d="${PLANE_SILHOUETTE_PATH}" fill="#f7efe0" stroke="#2b1d12" stroke-width="2" stroke-linejoin="round" />
          <path d="M12.5 29.3 L25.5 24.4 L25.5 27.1 L12.5 31.7 Z" fill="${ROUTE_COLOR}" opacity="0.92" />
          <path d="M51.5 29.3 L38.5 24.4 L38.5 27.1 L51.5 31.7 Z" fill="${ROUTE_COLOR}" opacity="0.92" />
          <path d="M23.5 52.3 L29.4 49.4 L29.4 51.4 L23.5 53.9 Z" fill="${ROUTE_COLOR}" opacity="0.88" />
          <path d="M40.5 52.3 L34.6 49.4 L34.6 51.4 L40.5 53.9 Z" fill="${ROUTE_COLOR}" opacity="0.88" />
          <path d="M32 6.8 C33.1 6.8 33.8 9.2 33.9 12.6 L30.1 12.6 C30.2 9.2 30.9 6.8 32 6.8 Z" fill="#3a281a" />
          <line x1="32" y1="15.5" x2="32" y2="54.5" stroke="#2b1d12" stroke-width="1.1" stroke-opacity="0.35" />
          <rect x="20.4" y="21.5" width="3.8" height="7.4" rx="1.6" fill="#2b1d12" />
          <rect x="39.8" y="21.5" width="3.8" height="7.4" rx="1.6" fill="#2b1d12" />
          <line class="route-plane-prop" x1="17.8" y1="20.6" x2="26.8" y2="20.6" stroke="${ROUTE_COLOR}" stroke-width="1.9" stroke-linecap="round" />
          <line class="route-plane-prop" x1="37.2" y1="20.6" x2="46.2" y2="20.6" stroke="${ROUTE_COLOR}" stroke-width="1.9" stroke-linecap="round" />
        </svg>
      </div>
    </div>`,
  })

export const updatePlaneTransform = (
  marker: L.Marker,
  { bearing, altitude, bankDeg = 0 }: PlaneTransformState,
): void => {
  const el = marker.getElement()
  if (!el) return

  const clampedAlt = Math.min(1, Math.max(0, altitude))
  const planeScale = 0.94 + clampedAlt * 0.22
  const skewX = Math.min(8, Math.max(-8, bankDeg))

  const rotator = el.querySelector<HTMLElement>('.route-plane-rotator')
  if (rotator) {
    rotator.style.transform = `rotate(${bearing.toFixed(1)}deg) scale(${planeScale.toFixed(3)}) skewX(${skewX.toFixed(1)}deg)`
  }

  const shadow = el.querySelector<HTMLElement>('.route-plane-shadow')
  if (shadow) {
    const offsetX = 2 + clampedAlt * 9
    const offsetY = 3 + clampedAlt * 12
    const shadowScale = 0.9 - clampedAlt * 0.1
    const shadowOpacity = 0.34 - clampedAlt * 0.16
    shadow.style.transform = `translate(${offsetX.toFixed(1)}px, ${offsetY.toFixed(1)}px) rotate(${bearing.toFixed(1)}deg) scale(${shadowScale.toFixed(3)})`
    shadow.style.opacity = shadowOpacity.toFixed(2)
  }
}

export const updatePlaneRotation = (
  marker: L.Marker,
  bearing: number,
): void => {
  updatePlaneTransform(marker, { bearing, altitude: 0 })
}

export const setActivePinHighlight = (photoId: string | null): void => {
  if (typeof document === 'undefined') return
  document.querySelectorAll('.pin-polaroid.active').forEach((el) => {
    el.classList.remove('active')
  })
  if (photoId) {
    document.getElementById(`pin-${photoId}`)?.classList.add('active')
  }
}
