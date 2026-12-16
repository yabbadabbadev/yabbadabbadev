# Diseño: Parada inicial y micro-tramos en Modo Vuelo

**Fecha:** 2026-12-16  
**Estado:** Aprobado para planificación  
**Feature Flag:** `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` (`'flightModeInitAndCloseWaypointsEnabled'`, valor por defecto `false` en código; gestionada en ConfigCat `Test Environment` y `Production Environment`).

---

## 1. Contexto y Motivación

El Modo Vuelo actual presenta dos huecos de experiencia detectados en el uso real del mapa:

1. **La primera polaroid nunca abre su modal:** `buildRouteLegs(stops)` construye tramos `from → to` a partir de `stops[0] → stops[1]`, y `useRouteAnimation` solo abre el modal automático (`openFlightArrivalModal`) al aterrizar en `leg.to`. Como `stops[0]` (`IMG_2298`, Extremadura) nunca es destino de ningún tramo, el viaje comienza despegando desde ella sin mostrar su foto ni su comentario.
2. **Pines muy cercanos omitidos sin zoom ni modal:** `buildChronologicalStops` aplica `DEDUPLICATION_DISTANCE_KM = 1`, descartando cualquier foto consecutiva a menos de 1 km. En Sri Lanka (`2026-10-06`), `IMG_3772` (`7.95742, 80.75505`) e `IMG_3789` (`7.95628, 80.75971`) están a **0.529 km** entre sí, por lo que `IMG_3789` se elimina de `stops`, nunca recibe vuelo ni zoom y nunca muestra su modal. Además, si se incluyeran micro-tramos sin adaptar el perfil de vuelo, `computeLegDurationMs` forzaría 3.5 s para recorrer 500 m, `MAX_FIT_ZOOM = 13.5` limitaría el acercamiento y unas coordenadas idénticas (`rawFitZoom = Infinity`) provocarían fallback a `minZoom` (zoom mundial).

---

## 2. Objetivos y No Objetivos

### Objetivos

- Mostrar la primera parada (`stops[0]`) al iniciar el Modo Vuelo: hacer zoom suave hacia el primer pin, destacar el marcador, pausar brevemente (`500 ms`) y abrir su modal automático; al completarse o cerrarse, iniciar el vuelo del tramo `0` (`stops[0] → stops[1]`).
- Conservar **todas** las fotos cronológicas en `stops` cuando la flag esté activa (sin descartar pines cercanos ni duplicados de coordenadas).
- Dotar a los micro-tramos (`distanceKm < 5 km`) de un perfil de vuelo ágil (duración `1200–1800 ms`, zoom cercano hasta `15.5`, crucero casi plano y fallback seguro a `15.5` si `rawFitZoom` no es finito).
- Proteger ambos comportamientos tras `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` en ConfigCat para rollout gradual, con una slice final explícita de retirada de la flag.

### No Objetivos

- Agrupar varias fotos en un único modal/carrusel (cada foto mantiene su propia parada y su propio modal).
- Modificar el comportamiento del modal manual al hacer clic en un pin fuera de Modo Vuelo.
- Borrar la flag en ConfigCat durante la PR de retirada (se etiqueta `pending-delete` conforme a `AGENTS.md`).

---

## 3. Diseño Detallado

### 3.1. Feature Flag (`src/featureFlags/flags.ts`)

```ts
export const FEATURE_FLAGS = {
  FLIGHT_MODE_AUTO_MODAL_ENABLED: 'flightModeAutoModalEnabled',
  FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED:
    'flightModeInitAndCloseWaypointsEnabled',
} as const

export const DEFAULT_FEATURE_FLAGS = {
  [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: false,
  [FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED]: false,
} as const
```

- **Flag OFF:** `buildChronologicalStops` mantiene `deduplicateKm = 1` y `openFlightMode()` arranca directamente el tramo `0` sin parada inicial.
- **Flag ON:** `deduplicateKm = 0`, perfil de micro-tramos activo y parada inicial en `stops[0]` al abrir Modo Vuelo.

---

### 3.2. Parada Inicial al Abrir Modo Vuelo

#### Estado en `useFlightModeController` (`src/pages/ExplorerPage/components/ExplorerProvider/`)

- Añadir `showingInitialStop: boolean` al estado expuesto (`FlightModeController` y `ExplorerState`), junto con `showingInitialStopRef` para lecturas síncronas en callbacks.
- `openFlightMode(withInitialStop?: boolean)` (o leyendo un ref/opción pasada desde `useRouteAnimation` / `ExplorerProvider`): cuando la flag está activa y hay al menos 1 parada (`stops.length > 0`), establece `showingInitialStop = true`, `activeLegIndex = 0`, `isPlaying = true`.
- `advanceOrFinishLeg()`:
  - Si `showingInitialStopRef.current` es `true`: cambia `showingInitialStop` a `false` y dispara `goToLeg(0)` (manteniendo `activeLegIndex = 0` e incrementando `legPlayRequestId` para iniciar el vuelo `stops[0] → stops[1]`).
  - En caso contrario: mantiene la lógica actual (`activeLegIndex + 1 < totalLegs` → `goToLeg(activeLegIndex + 1)`).
- `goToLeg(index)`, `nextLeg()`, `prevLeg()` y `closeFlightMode()`: ponen siempre `showingInitialStop = false`.
- `togglePlay()`: si está pausado mientras `showingInitialStop` es `true`, reanuda la parada inicial incrementando `legPlayRequestId`.

#### Animación y Modal en `useRouteAnimation` (`src/hooks/useRouteAnimation.ts`)

Cuando `state.flightModeOpen && state.showingInitialStop`:

1. Toma `firstStop = stops[0]` y `firstPhoto = photosById.get(firstStop.id)`.
2. Actualiza la etiqueta del dock: `actions.setCurrentLegLabel(\`${firstStop.year} · ${firstStop.label} (Inicio)\`)`.
3. Dibuja `createStopDot(firstStop)` en `routeGroup` y activa `setActivePinHighlight(firstStop.id)`.
4. **Zoom inicial:**
   - Si `prefers-reduced-motion: reduce`: `map.setView([firstStop.lat, firstStop.lon], INITIAL_STOP_ZOOM, { animate: false })` sin temporizador de vuelo (igual que en tramos reducidos).
   - En modo normal: anima el zoom/centro suavemente en `requestAnimationFrame` durante `INITIAL_FOCUS_DURATION_MS` (~`900 ms`, interpolando desde `map.getCenter()`/`map.getZoom()` hasta `[firstStop.lat, firstStop.lon]` y `INITIAL_STOP_ZOOM = 10.2`).
5. Al completar el enfoque inicial (si `isPlayingRef.current` sigue `true`):
   - Si `autoModalEnabledRef.current && firstPhoto`: espera `ARRIVAL_MODAL_DELAY_MS` (`500 ms`) y llama a `actions.openFlightArrivalModal(firstPhoto)`.
   - Si el auto-modal estuviera desactivado: espera `LANDING_PAUSE_MS` (`1300 ms`) y llama a `actions.advanceOrFinishLeg()` para pasar al tramo `0`.

#### UI en `RouteControls` (`src/pages/ExplorerPage/components/RouteControls/RouteControls.tsx`)

- Mientras `showingInitialStop` es `true`:
  - El contador muestra `Inicio` (o `0 / ${totalLegs}`) y la etiqueta muestra `${firstStop.year} · ${firstStop.label} (Inicio)`.
  - El botón `Anterior` está deshabilitado (`isFirstLeg && !showingInitialStop` o deshabilitado en inicio); `Siguiente` cancela `showingInitialStop` y salta al tramo `0` (`stops[0] → stops[1]`).

---

### 3.3. Pines Muy Cercanos y Micro-Tramos (`src/utils/routeGeometry.ts`)

#### `buildChronologicalStops`

```ts
export interface BuildStopsOptions {
  deduplicateKm?: number
}

export const buildChronologicalStops = (
  photos: PhotoMetadata[],
  { deduplicateKm = DEDUPLICATION_DISTANCE_KM }: BuildStopsOptions = {},
): RouteStop[]
```

- Si `deduplicateKm <= 0`, no se omite ninguna foto (todas entran en `stops` ordenadas por `date` ascendente y desempate por `id`).
- Por defecto mantiene `DEDUPLICATION_DISTANCE_KM = 1` cuando la flag está apagada.

#### Constantes y Perfil de Micro-Tramo

- `MICRO_HOP_KM = 5`
- `MAX_MICRO_HOP_ZOOM = 15.5`
- `MICRO_HOP_CRUISE_DROP = 0.15`
- `MICRO_HOP_MIN_MS = 1200`
- `MICRO_HOP_MAX_MS = 1800`

1. **`computeLegDurationMs(distanceKm)`**:
   - Si `distanceKm < MICRO_HOP_KM`: interpola linealmente entre `MICRO_HOP_MIN_MS` (`1200 ms`) para `0 km` y `MICRO_HOP_MAX_MS` (`1800 ms`) para `5 km`.
   - Para `distanceKm >= MICRO_HOP_KM`: mantiene el comportamiento actual (`3500–5500 ms` según `distanceKm / 10000`).
2. **`computeFlightZoomProfile({ distanceKm, minZoom, fitZoom })`**:
   - Si `distanceKm < MICRO_HOP_KM`:
     - `safeFitZoom` se acota hasta `MAX_MICRO_HOP_ZOOM` (`15.5`) con mínimo `Math.max(minZoom, 12.5)`.
     - `cruiseZoom = Math.max(minZoom, endpointZoom - MICRO_HOP_CRUISE_DROP)`.
     - `isShortHop = true`.
   - Para `5 <= distanceKm < SHORT_HOP_KM (120)`: mantiene el perfil short-hop actual (`MAX_FIT_ZOOM = 13.5`, `SHORT_HOP_MIN_ENDPOINT_ZOOM = 8.5`).
   - Para `distanceKm >= SHORT_HOP_KM`: mantiene el perfil long-hop actual.
3. **Fallback de `rawFitZoom` en `useRouteAnimation.ts`**:
   - Si `rawFitZoom` no es finito (p. ej. `distanceKm === 0`, donde `legBounds` tiene área cero y `getBoundsZoom` devuelve `Infinity`), usar `leg.distanceKm < MICRO_HOP_KM ? MAX_MICRO_HOP_ZOOM : minZoom` en lugar de caer a `minZoom`.

---

## 4. Estrategia de Pruebas y Verificación

1. **Tests unitarios Node (`src/pages/__tests__/routeGeometry.test.ts`):**
   - `buildChronologicalStops(photos, { deduplicateKm: 0 })` conserva `IMG_3772` e `IMG_3789` (0.529 km).
   - `computeLegDurationMs` devuelve entre `1200` y `1800 ms` para `< 5 km` y mantiene `3500–5500 ms` para `>= 5 km`.
   - `computeFlightZoomProfile` para micro-tramos alcanza hasta `15.5` y mantiene `cruiseZoom` casi plano.
2. **Tests browser outside-in con `@yabbadabbadev/pepito` (`src/tests/flows/flight-mode.browser.test.tsx`):**
   - **Positivos (flag ON):**
     - Al pulsar `Modo vuelo`, se abre primero el modal de la primera foto (`IMG_2298`, Extremadura) antes de volar hacia la segunda.
     - La ruta incluye los tramos consecutivos de Sri Lanka (`IMG_3772` → `IMG_3789`) sin omitir la segunda foto cercana.
   - **Negativos / efímeros (`// @ephemeral-ff: FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED`, flag OFF):**
     - Verifica que con la flag apagada no se abre el modal de `IMG_2298` al iniciar y se mantiene la deduplicación `< 1 km`.
3. **QA en navegador real e informe visual:**
   - Verificación en desktop e iPhone (`390x844`) con Chrome DevTools MCP (`0` errores de consola, teselas visibles) e informe comparativo HTML en `visual-tests/`.

---

## 5. Plan de Slices

1. **Slice 1 — Feature Flag + Micro-tramos en `routeGeometry`:**
   - Añadir `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` en `src/featureFlags/flags.ts` y crearla en ConfigCat (`Test` y `Production`, valor `false`).
   - Implementar `deduplicateKm` en `buildChronologicalStops` y perfil de micro-tramos en `routeGeometry.ts` + `useRouteAnimation.ts` (consumiendo la flag).
   - Tests unitarios en `src/pages/__tests__/routeGeometry.test.ts`.
2. **Slice 2 — Parada inicial en Modo Vuelo + Tests Browser + QA Visual:**
   - Implementar `showingInitialStop` en `useFlightModeController`, `useExplorerController`, `useRouteAnimation` y `RouteControls` (bajo la flag).
   - Tests outside-in en `src/tests/flows/flight-mode.browser.test.tsx` (positivos + bloque `@ephemeral-ff`).
   - QA en navegador real e informe HTML en `visual-tests/`.
3. **Slice 3 — Retirada de Feature Flag:**
   - Eliminar `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` de `src/featureFlags/flags.ts` y sus ramas condicionales.
   - Eliminar el bloque `@ephemeral-ff` y los overrides de la flag en tests.
   - Etiquetar la flag en ConfigCat con `pending-delete` anotando `retired-at: YYYY-MM-DD` y el número de PR en `hint` (sin borrarla en ConfigCat).
