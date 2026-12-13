# Modo Vuelo v3: Ritmo Cinemático, Zoom Continuo Adaptativo y Avión Vintage DC-3 — Plan de Implementación

> **For agentic workers:** En este repositorio la ejecución multi-slice se realiza mediante **orquestación en Orca** (`orca orchestration`: 1 slice = 1 subissue = 1 subworktree = 1 PR), siguiendo `AGENTS.md`. Cada subworktree nace sin `node_modules/`, por lo que debe ejecutar `npm ci` antes de correr tests o build.

**Goal:** Mejorar la experiencia del Modo Vuelo con un ritmo cinemático más pausado (`3.5s–5.5s` + pausa de `1.3s`), zoom continuo y adaptativo a los límites (`bounds`) de origen y destino (evitando solapes en tramos cercanos), y un avión vintage de expedición DC-3 con sombra proyectada dinámica según la altitud.

**Architecture:** Se separa la matemática pura de vuelo (`routeGeometry.ts`), el renderizado visual del avión y su sombra (`routeLayers.ts` + `Map.css`) y la orquestación de cámara continua en el mapa (`Map.tsx` + `useRouteAnimation.ts`). Slice 1 y Slice 2 son independientes entre sí y mantienen compatibilidad temporal con los exports existentes (`computeLegZoom`, `updatePlaneRotation`) para compilar y pasar CI por separado; Slice 3 integra ambos en el motor de animación y añade pruebas de flujo en navegador real con `@yabbadabbadev/pepito` + QA visual.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Slice 1: Geometría y Zoom (Node-tested)"
        RG["src/utils/routeGeometry.ts"]
        RGT["src/pages/__tests__/routeGeometry.test.ts"]
        RG --> RGT
    end

    subgraph "Slice 2: Avión Vintage DC-3 y Sombra"
        RL["src/hooks/routeLayers.ts"]
        MC["src/pages/ExplorerPage/components/Map/Map.css"]
        RL --> MC
    end

    subgraph "Slice 3: Cámara Fluida e Integración"
        MAP["src/pages/ExplorerPage/components/Map/Map.tsx"]
        URA["src/hooks/useRouteAnimation.ts"]
        FBT["src/tests/flows/flight-mode.browser.test.tsx"]
        RG --> URA
        RL --> URA
        MAP --> URA
        URA --> FBT
    end
```

**Tech Stack:** React 19, TypeScript 7, Leaflet 1.9, MapLibre GL (`@maplibre/maplibre-gl-leaflet`), Vitest (Node + Browser Mode Chromium con `@yabbadabbadev/pepito`), Oxlint, Oxfmt.

---

## Slice 1: Motor de Geometría, Pacing Cinemático y Perfil de Zoom Adaptativo

**Base branch:** `master` (independiente, paralelizable con Slice 2)  
**Files:**

- Modify: `src/utils/routeGeometry.ts`
- Modify: `src/pages/__tests__/routeGeometry.test.ts`

### Task 1.1: Actualizar `computeLegDurationMs` y añadir tipos y funciones de zoom/muestreo continuo (TDD)

- [ ] **Step 1: Escribir tests unitarios en `src/pages/__tests__/routeGeometry.test.ts`**

Actualizar el test existente de `computeLegDurationMs` al nuevo rango `3500–5500 ms` y añadir suites para `computeFlightZoomProfile`, `sampleArcPoint` y `evaluateFlightFrame`:

```ts
import {
  haversineKm,
  buildChronologicalStops,
  buildRouteLegs,
  computeLegZoom,
  computeLegDurationMs,
  computeFlightZoomProfile,
  sampleArcPoint,
  evaluateFlightFrame,
  interpolateRouteArc,
  calculateBearing,
} from '../../utils/routeGeometry'
```

Añadir dentro de `describe('routeGeometry', ...)`:

```ts
describe('computeLegDurationMs', () => {
  it('scales duration smoothly between 3500ms and 5500ms', () => {
    expect(computeLegDurationMs(20)).toBeGreaterThanOrEqual(3500)
    expect(computeLegDurationMs(20)).toBeLessThanOrEqual(3600)
    expect(computeLegDurationMs(12000)).toBe(5500)
    expect(computeLegDurationMs(2000)).toBeGreaterThan(
      computeLegDurationMs(100),
    )
    expect(computeLegDurationMs(2000)).toBeLessThan(computeLegDurationMs(10000))
  })
})

describe('computeFlightZoomProfile', () => {
  it('keeps short hops framed tightly around fitZoom with minimal zoom-out', () => {
    const tenerifeHop = computeFlightZoomProfile({
      distanceKm: 7.4,
      minZoom: 2,
      fitZoom: 12.8,
    })

    expect(tenerifeHop.isShortHop).toBe(true)
    expect(tenerifeHop.endpointZoom).toBeCloseTo(12.8, 2)
    expect(tenerifeHop.cruiseZoom).toBeCloseTo(12.45, 2)
    expect(
      tenerifeHop.endpointZoom - tenerifeHop.cruiseZoom,
    ).toBeLessThanOrEqual(0.4)
  })

  it('caps short hop zoom at MAX_FIT_ZOOM (13.5) and respects minZoom', () => {
    const ultraClose = computeFlightZoomProfile({
      distanceKm: 1.5,
      minZoom: 2,
      fitZoom: 16,
    })
    expect(ultraClose.endpointZoom).toBe(13.5)
    expect(ultraClose.cruiseZoom).toBe(13.15)
  })

  it('zooms in at endpoints and pulls back smoothly for medium and intercontinental legs', () => {
    const regional = computeFlightZoomProfile({
      distanceKm: 1350,
      minZoom: 2,
      fitZoom: 5.5,
    })
    expect(regional.isShortHop).toBe(false)
    expect(regional.endpointZoom).toBeGreaterThanOrEqual(8.8)
    expect(regional.endpointZoom).toBeLessThanOrEqual(10.2)
    expect(regional.cruiseZoom).toBeLessThan(regional.endpointZoom - 1)
    expect(regional.cruiseZoom).toBeGreaterThanOrEqual(2)

    const intercontinental = computeFlightZoomProfile({
      distanceKm: 11000,
      minZoom: 2,
      fitZoom: 2.5,
    })
    expect(intercontinental.isShortHop).toBe(false)
    expect(
      intercontinental.endpointZoom - intercontinental.cruiseZoom,
    ).toBeLessThanOrEqual(4.01)
    expect(intercontinental.cruiseZoom).toBeGreaterThanOrEqual(2)
  })
})

describe('sampleArcPoint', () => {
  it('interpolates continuously between arc vertices and returns smooth drawn points', () => {
    const arc: [number, number][] = [
      [0, 0],
      [0, 10],
      [10, 10],
    ]

    const mid = sampleArcPoint(arc, 0.25)
    expect(mid.point[0]).toBeCloseTo(0, 5)
    expect(mid.point[1]).toBeCloseTo(5, 5)
    expect(mid.drawnPoints).toHaveLength(2)
    expect(mid.drawnPoints[1]).toEqual(mid.point)
    expect(mid.bearing).toBeCloseTo(90, 1)

    const end = sampleArcPoint(arc, 1)
    expect(end.point).toEqual([10, 10])
    expect(end.drawnPoints).toHaveLength(3)
  })
})

describe('evaluateFlightFrame', () => {
  it('peaks altitude at midpoint and smoothly blends startZoom during initial handoff', () => {
    const profile = computeFlightZoomProfile({
      distanceKm: 1350,
      minZoom: 2,
      fitZoom: 5.5,
    })

    const atStart = evaluateFlightFrame({
      progress: 0,
      profile,
      startZoom: 12,
      minZoom: 2,
    })
    const atMid = evaluateFlightFrame({
      progress: 0.5,
      profile,
      startZoom: 12,
      minZoom: 2,
    })
    const atEnd = evaluateFlightFrame({
      progress: 1,
      profile,
      startZoom: 12,
      minZoom: 2,
    })

    expect(atStart.altitude).toBeCloseTo(0, 5)
    expect(atStart.zoom).toBeCloseTo(12, 3)
    expect(atMid.altitude).toBeCloseTo(1, 5)
    expect(atMid.zoom).toBeCloseTo(profile.cruiseZoom, 3)
    expect(atEnd.altitude).toBeCloseTo(0, 5)
    expect(atEnd.zoom).toBeCloseTo(profile.endpointZoom, 3)
  })
})
```

- [ ] **Step 2: Ejecutar los tests para verificar que fallan (RED)**

Run: `npm test -- --run --project node src/pages/__tests__/routeGeometry.test.ts`  
Expected: FAIL because `computeFlightZoomProfile`, `sampleArcPoint`, `evaluateFlightFrame` are not exported yet and `computeLegDurationMs` returns `1600–2600`.

- [ ] **Step 3: Implementar los nuevos helpers en `src/utils/routeGeometry.ts`**

Mantener `computeLegZoom` exportado por compatibilidad temporal (se eliminará o mantendrá en Slice 3) y añadir:

```ts
export interface FlightZoomProfileInput {
  distanceKm: number
  minZoom: number
  fitZoom: number
}

export interface FlightZoomProfile {
  endpointZoom: number
  cruiseZoom: number
  isShortHop: boolean
}

export interface ArcSample {
  point: [number, number]
  drawnPoints: [number, number][]
  bearing: number
  bankDeg: number
}

export interface FlightFrameInput {
  progress: number
  profile: FlightZoomProfile
  startZoom: number
  minZoom: number
}

export interface FlightFrameState {
  altitude: number
  zoom: number
}

const SHORT_HOP_KM = 120
const MAX_FIT_ZOOM = 13.5
const SHORT_HOP_MIN_ENDPOINT_ZOOM = 8.5
const SHORT_HOP_CRUISE_DROP = 0.35
const LONG_HOP_MIN_ENDPOINT_ZOOM = 8.8
const LONG_HOP_MAX_ENDPOINT_ZOOM = 10.2
const LONG_HOP_MIN_CRUISE_DROP = 1.2
const LONG_HOP_MAX_CRUISE_DROP = 4.0
const HANDOFF_PORTION = 0.25

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

const shortestAngleDelta = (fromDeg: number, toDeg: number): number =>
  ((toDeg - fromDeg + 540) % 360) - 180

export const computeLegDurationMs = (distanceKm: number): number => {
  const MIN_MS = 3500
  const MAX_MS = 5500
  const clampedRatio = clamp(distanceKm / 10000, 0, 1)
  return Math.round(MIN_MS + clampedRatio * (MAX_MS - MIN_MS))
}

export const computeFlightZoomProfile = ({
  distanceKm,
  minZoom,
  fitZoom,
}: FlightZoomProfileInput): FlightZoomProfile => {
  const safeFitZoom = clamp(
    Number.isFinite(fitZoom) ? fitZoom : minZoom,
    minZoom,
    MAX_FIT_ZOOM,
  )

  if (distanceKm < SHORT_HOP_KM) {
    const endpointZoom = clamp(
      safeFitZoom,
      Math.max(minZoom, SHORT_HOP_MIN_ENDPOINT_ZOOM),
      MAX_FIT_ZOOM,
    )
    const cruiseZoom = Math.max(minZoom, endpointZoom - SHORT_HOP_CRUISE_DROP)
    return { endpointZoom, cruiseZoom, isShortHop: true }
  }

  const endpointZoom = clamp(
    Math.max(safeFitZoom + 2.2, LONG_HOP_MIN_ENDPOINT_ZOOM),
    Math.max(minZoom, LONG_HOP_MIN_ENDPOINT_ZOOM),
    LONG_HOP_MAX_ENDPOINT_ZOOM,
  )
  const desiredCruise = Math.min(
    endpointZoom - LONG_HOP_MIN_CRUISE_DROP,
    safeFitZoom + 0.4,
  )
  const cruiseZoom = Math.max(
    minZoom,
    Math.max(endpointZoom - LONG_HOP_MAX_CRUISE_DROP, desiredCruise),
  )

  return { endpointZoom, cruiseZoom, isShortHop: false }
}

export const sampleArcPoint = (
  arc: [number, number][],
  easedProgress: number,
): ArcSample => {
  if (arc.length === 0) {
    return { point: [0, 0], drawnPoints: [], bearing: 0, bankDeg: 0 }
  }
  if (arc.length === 1) {
    return { point: arc[0], drawnPoints: [arc[0]], bearing: 0, bankDeg: 0 }
  }

  const t = clamp(easedProgress, 0, 1)
  const scaled = t * (arc.length - 1)
  const lowerIdx = Math.min(arc.length - 2, Math.floor(scaled))
  const frac = scaled - lowerIdx

  const p0 = arc[lowerIdx]
  const p1 = arc[lowerIdx + 1]
  const point: [number, number] = [
    p0[0] + (p1[0] - p0[0]) * frac,
    p0[1] + (p1[1] - p0[1]) * frac,
  ]

  const drawnPoints =
    t >= 1 ? arc.slice() : [...arc.slice(0, lowerIdx + 1), point]

  const bearing = calculateBearing(
    { lat: p0[0], lon: p0[1] },
    { lat: p1[0], lon: p1[1] },
  )

  const nextIdx = Math.min(arc.length - 1, lowerIdx + 2)
  const prevIdx = Math.max(0, lowerIdx - 1)
  const prevBearing = calculateBearing(
    { lat: arc[prevIdx][0], lon: arc[prevIdx][1] },
    { lat: p0[0], lon: p0[1] },
  )
  const nextBearing = calculateBearing(
    { lat: p1[0], lon: p1[1] },
    { lat: arc[nextIdx][0], lon: arc[nextIdx][1] },
  )
  const turnDelta = shortestAngleDelta(prevBearing, nextBearing)
  const envelope = Math.sin(Math.PI * t)
  const bankDeg = clamp(turnDelta * 0.45 * envelope, -8, 8)

  return { point, drawnPoints, bearing, bankDeg }
}

export const evaluateFlightFrame = ({
  progress,
  profile,
  startZoom,
  minZoom,
}: FlightFrameInput): FlightFrameState => {
  const t = clamp(progress, 0, 1)
  const altitude = Math.pow(Math.sin(Math.PI * t), 1.35)
  const idealZoom =
    profile.endpointZoom -
    altitude * (profile.endpointZoom - profile.cruiseZoom)
  const safeStart = Number.isFinite(startZoom)
    ? startZoom
    : profile.endpointZoom
  const handoff = smoothstep(0, HANDOFF_PORTION, t)
  const blendedZoom = safeStart + (idealZoom - safeStart) * handoff

  return {
    altitude,
    zoom: Math.max(minZoom, blendedZoom),
  }
}
```

- [ ] **Step 4: Verificar tests, lint, format y build**

Run:

```bash
npm test -- --run
npm run lint && npm run format:check && npm run build
```

Expected: All tests pass, 0 lint/format/build errors.

- [ ] **Step 5: Commit y PR para Slice 1**

Commit con `feat(route): add cinematic pacing, adaptive zoom profile, and smooth arc sampling` y abrir PR contra `master` referenciando la subissue de Slice 1 (`Closes #<slice1>`).

---

## Slice 2: Avión Vintage de Expedición DC-3 y Sombra Dinámica de Altitud

**Base branch:** `master` (independiente, paralelizable con Slice 1)  
**Files:**

- Modify: `src/hooks/routeLayers.ts`
- Modify: `src/pages/ExplorerPage/components/Map/Map.css`

### Task 2.1: Diseñar el marcador SVG DC-3 con sombra proyectada y `updatePlaneTransform`

- [ ] **Step 1: Actualizar `src/hooks/routeLayers.ts`**

Añadir interfaz `PlaneTransformState` y función `updatePlaneTransform`, manteniendo `updatePlaneRotation` delegando en `updatePlaneTransform` para no romper `useRouteAnimation.ts` antes de Slice 3:

```ts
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
    html: `<div class="route-plane-stage">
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
```

- [ ] **Step 2: Actualizar los estilos del avión en `src/pages/ExplorerPage/components/Map/Map.css`**

Reemplazar el bloque `.route-plane-*` existente por:

```css
/* Vintage DC-3 expedition plane marker with dynamic altitude shadow */
.route-plane-icon {
  background: none;
  border: none;
}

.route-plane-stage {
  position: relative;
  width: 56px;
  height: 56px;
}

.route-plane-shadow,
.route-plane-rotator {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  transform-origin: center center;
  will-change: transform;
}

.route-plane-shadow {
  opacity: 0.34;
  filter: blur(2.2px);
  pointer-events: none;
}

.route-plane-svg {
  filter: drop-shadow(0 1px 2px rgba(28, 16, 8, 0.35));
}

.route-plane-prop {
  animation: route-prop-pulse 0.12s linear infinite alternate;
}

@keyframes route-prop-pulse {
  from {
    opacity: 0.95;
  }
  to {
    opacity: 0.38;
  }
}
```

Y dentro de `@media (prefers-reduced-motion: reduce)` añadir:

```css
.route-plane-prop {
  animation: none;
}
```

- [ ] **Step 3: Verificar tests, lint, format y build**

Run:

```bash
npm test -- --run
npm run lint && npm run format:check && npm run build
```

Expected: All tests pass, 0 lint/format/build errors.

- [ ] **Step 4: Commit y PR para Slice 2**

Commit con `feat(route): upgrade flight marker to vintage DC-3 plane with altitude shadow` y abrir PR contra `master` referenciando la subissue de Slice 2 (`Closes #<slice2>`).

---

## Slice 3: Cámara Continua en `Map.tsx` y `useRouteAnimation.ts`, Tests Browser Pepito y QA Visual

**Base branch:** `master` (una vez mergeadas Slice 1 y Slice 2, o apilada sobre ambas si se prepara antes)  
**Files:**

- Modify: `src/pages/ExplorerPage/components/Map/Map.tsx`
- Modify: `src/hooks/useRouteAnimation.ts`
- Modify: `src/tests/flows/flight-mode.browser.test.tsx`

### Task 3.1: Habilitar zoom continuo en `Map.tsx`

- [ ] **Step 1: Cambiar `zoomSnap: 0` y `updateInterval: 16` en `src/pages/ExplorerPage/components/Map/Map.tsx`**

```diff
     const map = L.map(container, {
       zoomControl: false,
-      zoomSnap: 0.25,
+      zoomSnap: 0,
       zoomDelta: 0.5,
       minZoom: initialMinZoom,
```

```diff
       L.maplibreGL({
         style: vintageStyle as unknown as StyleSpecification | string,
         attribution: MAP_ATTRIBUTION,
+        updateInterval: 16,
       }).addTo(map)
```

### Task 3.2: Conectar `useRouteAnimation.ts` al perfil de zoom adaptativo y cámara fluida

- [ ] **Step 1: Actualizar `src/hooks/useRouteAnimation.ts`**

Cambios clave:

1. `ARC_STEPS = 96`, `LANDING_PAUSE_MS = 1300`.
2. Calcular `legBounds = L.latLngBounds(leg.arc)` y padding responsive:
   - Si el ancho del contenedor `< 640`: `paddingTopLeft: [48, 84]`, `paddingBottomRight: [48, 148]` (padding simétrico aproximado `L.point(96, 232)` para `getBoundsZoom`).
   - En desktop: `L.point(160, 220)`.
3. Obtener `fitZoom = map.getBoundsZoom(legBounds, false, boundsPadding)` (con fallback seguro si `getBoundsZoom` no devuelve número finito).
4. Calcular `profile = computeFlightZoomProfile({ distanceKm: leg.distanceKm, minZoom, fitZoom })`.
5. Capturar `startZoom = map.getZoom()` al iniciar el tramo (sin `map.setView` brusco a otro zoom antes del primer frame; si el usuario acaba de entrar en modo vuelo desde la vista mundial o salta con el slider, el handoff del 25% interpola suavemente).
6. En `prefersReducedMotion`:
   - Dibuja arco completo, puntos `A` y `B`, destaca pin `B`, y encuadra con `map.fitBounds(legBounds, { paddingTopLeft: ..., paddingBottomRight: ..., maxZoom: 13.5, animate: false })`.
7. En cada frame de `requestAnimationFrame`:
   - `rawProgress = Math.min(1, (timestamp - startTime) / durationMs)`
   - `eased = easeInOutCubic(rawProgress)`
   - `sample = sampleArcPoint(leg.arc, eased)`
   - `frame = evaluateFlightFrame({ progress: rawProgress, profile, startZoom, minZoom })`
   - `polyline.setLatLngs(sample.drawnPoints)`
   - `planeMarker.setLatLng(sample.point)`
   - `updatePlaneTransform(planeMarker, { bearing: sample.bearing, altitude: frame.altitude, bankDeg: sample.bankDeg })`
   - Centro de cámara:
     - Si `profile.isShortHop`: `cameraLat = boundsCenter.lat * 0.7 + sample.point[0] * 0.3`, `cameraLon = boundsCenter.lng * 0.7 + sample.point[1] * 0.3` (mantiene ambos pines siempre encuadrados y separados).
     - Si no: `cameraLat = sample.point[0]`, `cameraLon = sample.point[1]`.
   - `map.setView([cameraLat, cameraLon], frame.zoom, { animate: false })`.

### Task 3.3: Ampliar pruebas de navegador con `@yabbadabbadev/pepito`

- [ ] **Step 1: Añadir verificaciones en `src/tests/flows/flight-mode.browser.test.tsx`**

Añadir test en navegador real (Chromium) verificando:

1. Que el marcador del avión DC-3 (`.route-plane-stage`, `.route-plane-shadow`, `.route-plane-rotator`) se renderiza en el DOM al abrir el Modo Vuelo.
2. Que al saltar con el slider a un tramo muy corto (Tenerife Taganana → Roque de las Bodegas), los pines y el avión se renderizan sin errores y el badge muestra el tramo correcto.
3. Que en `prefers-reduced-motion: reduce` (o flujo completo de reproducción y cierre) no hay errores de consola ni estado bloqueado.

- [ ] **Step 2: Ejecutar suite completa, lint, format y build**

Run:

```bash
npm test -- --run
npm run lint && npm run format:check && npm run build
```

Expected: All Node + Browser tests pass, 0 errors.

- [ ] **Step 3: QA en navegador real e informe visual HTML**

Verificar en Chrome DevTools (desktop `1440×900` e iPhone `390×844`):

- 0 errores de consola y teselas vectoriales visibles.
- Capturas y/o comparativa antes (`master`) vs después (rama PR):
  - Tramo corto (Tenerife `7.4 km`): pines claramente separados, sin zoom out molesto.
  - Tramo largo en despegue, crucero y aterrizaje: zoom fluido, avión DC-3 nítido con sombra proyectada.
- Generar el informe en `visual-tests/2026-12-13-flight-mode-v3/index.html` con `node scripts/generate-visual-report.mjs`.

- [ ] **Step 4: Commit y PR para Slice 3**

Commit con `feat(route): wire smooth continuous zoom camera and adaptive bounds in flight mode` y abrir PR contra `master` referenciando la subissue de Slice 3 (`Closes #<slice3>`).
