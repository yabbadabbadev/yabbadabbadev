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

export const createPlaneIcon = (bearing: number): L.DivIcon =>
  L.divIcon({
    className: 'route-plane-icon',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    html: `<div class="route-plane-rotator" style="transform: rotate(${bearing.toFixed(1)}deg)">
      <svg class="route-plane-svg" viewBox="0 0 32 32" width="38" height="38" aria-hidden="true">
        <path d="M16 2 L18.2 10.5 L29 14.5 L29 17.5 L18 15.8 L17.6 24.5 L22 27.2 L22 29.5 L16 28 L10 29.5 L10 27.2 L14.4 24.5 L14 15.8 L3 17.5 L3 14.5 L13.8 10.5 Z" fill="#2b1d12" stroke="#faf6ee" stroke-width="1.4" stroke-linejoin="round" />
        <line x1="11.5" y1="3.4" x2="20.5" y2="3.4" stroke="${ROUTE_COLOR}" stroke-width="1.8" stroke-linecap="round" />
      </svg>
    </div>`,
  })

export const updatePlaneRotation = (
  marker: L.Marker,
  bearing: number,
): void => {
  const rotator = marker
    .getElement()
    ?.querySelector<HTMLElement>('.route-plane-rotator')
  if (rotator) {
    rotator.style.transform = `rotate(${bearing.toFixed(1)}deg)`
  }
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
