# Parada inicial y micro-tramos en Modo Vuelo — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (or Orca orchestration per `AGENTS.md`: 1 slice = 1 subissue = 1 subworktree = 1 PR) to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Abrir el modal automático de la primera polaroid (`stops[0]`) al iniciar el Modo Vuelo e incluir todas las fotos cercanas (como `IMG_3772` → `IMG_3789` en Sri Lanka a `0.529 km`) con un perfil ágil de micro-tramos, protegido tras la Feature Flag `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` con su slice final de retirada.

**Architecture:** `routeGeometry.ts` incorpora `deduplicateKm` en `buildChronologicalStops` y un perfil dedicado para micro-tramos (`distanceKm < 5 km`, duración `1200–1800 ms`, zoom hasta `15.5`). `useFlightModeController` añade `showingInitialStop` para que `useRouteAnimation` enfoque `stops[0]` y abra su modal antes de volar el tramo `0`, reflejándolo en `RouteControls`. Todo queda gobernado por `FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` hasta la Slice 3 de retirada.

**Architecture Diagram:**

```mermaid
graph TD
    FF[ConfigCat Feature Flag: flightModeInitAndCloseWaypointsEnabled] --> RG[routeGeometry.ts: deduplicateKm=0 + micro-hop profile]
    FF --> FC[useFlightModeController: showingInitialStop state]
    RG --> RA[useRouteAnimation.ts]
    FC --> EC[useExplorerController.ts]
    EC --> RA
    EC --> RC[RouteControls.tsx: Inicio / 0..N badge]
    RA -->|showingInitialStop=true| INIT[Focus stops[0] -> openFlightArrivalModal]
    INIT -->|completeFlightModal| LEG0[Fly leg 0: stops[0] -> stops[1]]
    RA -->|distanceKm < 5 km| MICRO[Micro-hop: 1.2-1.8s, zoom<=15.5]
```

**Tech Stack:** React 19, TypeScript estricto, Leaflet + MapLibre GL, `@configcat/sdk/browser`, Vitest (`--project node` + Browser Mode con `@yabbadabbadev/pepito` y MSW), `oxlint`, `oxfmt`, Vite 8.

---

## Pre-requisitos de Orquestación (Worktree Madre)

- [ ] **Setup 0: Mergear spec + plan en `master` y crear Feature Flag en ConfigCat**
  1. Commitear `docs/superpowers/specs/2026-12-16-flight-mode-init-and-close-waypoints-design.md` y `docs/superpowers/plans/2026-12-16-flight-mode-init-and-close-waypoints-plan.md` en `master` (o vía PR rápida antes de despachar subworktrees).
  2. Crear la setting booleana `flightModeInitAndCloseWaypointsEnabled` en ConfigCat vía MCP `configcat` (`create-setting` con valor `false` en `Test Environment` y `Production Environment`).
  3. Crear issue madre `[feature-plan] Parada inicial y micro-tramos en Modo Vuelo` (etiqueta `feature-plan`) y 3 subissues en GitHub (1 por slice).
  4. Recordar en cada child worktree nuevo: ejecutar `npm ci` antes de correr tests o builds.

---

## Slice 1 — Feature Flag + Micro-tramos en `routeGeometry` y `useRouteAnimation`

**Subissue:** Slice 1 (`Closes #<slice1-id>`)  
**Archivos:**

- Modify: `src/featureFlags/flags.ts`
- Modify: `src/utils/routeGeometry.ts`
- Modify: `src/hooks/useRouteAnimation.ts`
- Modify: `src/pages/__tests__/routeGeometry.test.ts`

### Task 1.1: Declarar la Feature Flag en `src/featureFlags/flags.ts`

- [ ] **Step 1: Añadir constante y valor por defecto `false`**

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

### Task 1.2: Soporte `deduplicateKm` y perfil de micro-tramos en `src/utils/routeGeometry.ts` (TDD)

- [ ] **Step 1: Escribir tests unitarios fallando en `src/pages/__tests__/routeGeometry.test.ts`**

Añadir tests que verifiquen:

1. `buildChronologicalStops(photos, { deduplicateKm: 0 })` conserva `IMG_3772` e `IMG_3789` (0.529 km en Sri Lanka) y mantiene deduplicación `< 1 km` por defecto (`deduplicateKm = 1`).
2. `computeLegDurationMs(0)` devuelve `1200`, `computeLegDurationMs(2.5)` devuelve `1500`, `computeLegDurationMs(4.9)` < `1800`, y `computeLegDurationMs(10)` mantiene `>= 3500`.
3. `computeFlightZoomProfile({ distanceKm: 0.529, minZoom: 2, fitZoom: 15.2 })` devuelve `{ endpointZoom: 15.2, cruiseZoom: 15.05, isShortHop: true }`, y con `fitZoom: 18` acota `endpointZoom` a `15.5`.

- [ ] **Step 2: Ejecutar tests Node para confirmar que fallan**

Run: `npm test -- --run --project node src/pages/__tests__/routeGeometry.test.ts`  
Expected: FAIL en los nuevos casos.

- [ ] **Step 3: Implementar en `src/utils/routeGeometry.ts`**

1. Exportar constante `MAX_MICRO_HOP_ZOOM = 15.5` y `MICRO_HOP_KM = 5` (y `MICRO_HOP_CRUISE_DROP = 0.15`, `MICRO_HOP_MIN_ENDPOINT_ZOOM = 12.5`, `MICRO_HOP_MIN_MS = 1200`, `MICRO_HOP_MAX_MS = 1800`).
2. Actualizar `buildChronologicalStops(photos: PhotoMetadata[], { deduplicateKm = DEDUPLICATION_DISTANCE_KM }: BuildStopsOptions = {}): RouteStop[]` para solo omitir cuando `deduplicateKm > 0 && haversineKm(previous, candidate) < deduplicateKm`.
3. Actualizar `computeLegDurationMs(distanceKm)`:
   - Si `distanceKm < MICRO_HOP_KM`: `Math.round(MICRO_HOP_MIN_MS + clamp(distanceKm / MICRO_HOP_KM, 0, 1) * (MICRO_HOP_MAX_MS - MICRO_HOP_MIN_MS))`.
   - En otro caso: fórmula existente (`3500–5500 ms`).
4. Actualizar `computeFlightZoomProfile({ distanceKm, minZoom, fitZoom })`:
   - Si `distanceKm < MICRO_HOP_KM`: `endpointZoom = clamp(safeFitZoom, Math.max(minZoom, MICRO_HOP_MIN_ENDPOINT_ZOOM), MAX_MICRO_HOP_ZOOM)` y `cruiseZoom = Math.max(minZoom, endpointZoom - MICRO_HOP_CRUISE_DROP)`, `isShortHop: true`.

- [ ] **Step 4: Verificar tests Node**

Run: `npm test -- --run --project node src/pages/__tests__/routeGeometry.test.ts`  
Expected: PASS.

### Task 1.3: Conectar flag y fallback seguro de `rawFitZoom` en `src/hooks/useRouteAnimation.ts`

- [ ] **Step 1: Leer `FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` con `useFeatureFlag`**
- [ ] **Step 2: Pasar `{ deduplicateKm: initAndCloseEnabled ? 0 : undefined }` a `buildChronologicalStops`**
- [ ] **Step 3: Corregir fallback de `rawFitZoom` cuando no es finito (p. ej. `distanceKm === 0`)**

```ts
const fallbackFitZoom =
  initAndCloseEnabled && leg.distanceKm < MICRO_HOP_KM
    ? MAX_MICRO_HOP_ZOOM
    : minZoom
const profile = computeFlightZoomProfile({
  distanceKm: leg.distanceKm,
  minZoom,
  fitZoom: Number.isFinite(rawFitZoom) ? rawFitZoom : fallbackFitZoom,
})
```

- [ ] **Step 4: Verificar tests, lint, format y build**

Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`  
Expected: PASS sin errores.

- [ ] **Step 5: Commit y abrir PR de Slice 1**

---

## Slice 2 — Parada inicial en Modo Vuelo + Tests Browser + QA Visual

**Subissue:** Slice 2 (`Closes #<slice2-id>`, depende de Slice 1 o apilada sobre Slice 1 si no se ha mergeado)  
**Archivos:**

- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/types.ts`
- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/useFlightModeController.ts`
- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/useExplorerController.ts`
- Modify: `src/hooks/useRouteAnimation.ts`
- Modify: `src/pages/ExplorerPage/components/RouteControls/RouteControls.tsx`
- Modify: `src/tests/flows/flight-mode.browser.test.tsx`

### Task 2.1: Añadir `showingInitialStop` al controlador de Modo Vuelo

- [ ] **Step 1: Actualizar `ExplorerState` y `ExplorerActions` en `types.ts`**
  - Añadir `showingInitialStop: boolean` a `ExplorerState`.
  - Actualizar `openFlightMode: (withInitialStop?: boolean) => void` (o exponer `startInitialStop` / parámetro opcional booleano con default `false` para no romper llamadas existentes).
- [ ] **Step 2: Implementar lógica en `useFlightModeController.ts`**
  - Estado `showingInitialStop` + `showingInitialStopRef`.
  - `openFlightMode(withInitialStop = false)`: fija `showingInitialStop = withInitialStop`, `activeLegIndex = 0`, `isPlaying = true`, `legPlayRequestId + 1`.
  - `goToLeg(index)` / `closeFlightMode()`: ponen `showingInitialStop = false`.
  - `nextLeg()`: si `showingInitialStopRef.current`, llama `goToLeg(0)` (pasa de la parada inicial al tramo `0`); si no, `goToLeg(activeLegRef.current + 1)`.
  - `advanceOrFinishLeg()`: si `showingInitialStopRef.current`, llama `goToLeg(0)`; si no, mantiene `activeLegRef.current + 1 < totalLegsRef.current ? goToLeg(...) : setIsPlaying(false)`.

### Task 2.2: Animar enfoque inicial en `useRouteAnimation.ts` y reflejar en `RouteControls.tsx`

- [ ] **Step 1: En `RouteControls.tsx`**
  - Leer `useFeatureFlag(FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED)` y pasarlo a `actions.openFlightMode(initAndCloseEnabled)`.
  - Cuando `state.showingInitialStop` es `true`:
    - Contador muestra `0 / ${totalLegs}` (cuando `totalLegs > 0`).
    - Botón `Salto anterior` deshabilitado (`isFirstLeg || showingInitialStop`).
    - Botón `Siguiente salto` habilitado para saltar al tramo `1 / ${totalLegs}`.
- [ ] **Step 2: En `useRouteAnimation.ts`**
  - Exponer `stops` desde `useMemo(() => buildChronologicalStops(...), [...])`.
  - Si `state.flightModeOpen && state.showingInitialStop && stops.length > 0`:
    - `firstStop = stops[0]`, `actions.setCurrentLegLabel(\`${firstStop.year} · ${firstStop.label} (Inicio)\`)`.
    - Dibujar `createStopDot(firstStop)` y `setActivePinHighlight(firstStop.id)`.
    - Si `prefers-reduced-motion`: `map.setView([firstStop.lat, firstStop.lon], INITIAL_STOP_ZOOM, { animate: false })` y return.
    - En modo normal: animar en `requestAnimationFrame` durante `900 ms` interpolando centro/zoom desde `map.getCenter()`/`map.getZoom()` hasta `[firstStop.lat, firstStop.lon]` y `INITIAL_STOP_ZOOM = 10.2`.
    - Al finalizar: esperar `ARRIVAL_MODAL_DELAY_MS` (`500 ms`) si `autoModalEnabledRef.current && firstPhoto` y llamar a `actions.openFlightArrivalModal(firstPhoto)`; si no, `LANDING_PAUSE_MS` y `actions.advanceOrFinishLeg()`.

### Task 2.3: Tests Browser Outside-in (`src/tests/flows/flight-mode.browser.test.tsx`)

- [ ] **Step 1: Tests positivos (flag ON)**
  - Configurar ConfigCat MSW handler con `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED: true` y `FLIGHT_MODE_AUTO_MODAL_ENABLED: true`.
  - Verificar que al pulsar `Modo vuelo`:
    1. El badge muestra `0 / ${totalLegsWithMicroHops}` y la etiqueta incluye `(Inicio)`.
    2. Se abre automáticamente el modal de la primera foto (`IMG_2298`, Extremadura / Malpartida de Plasencia) antes de volar al tramo `0`.
    3. Al cerrar/completar el modal, avanza a `1 / ${totalLegsWithMicroHops}`.
    4. La lista de tramos incluye `IMG_3772 → IMG_3789` (Sri Lanka, ~0.53 km).
- [ ] **Step 2: Tests negativos / efímeros (flag OFF)**
  - En bloque marcado exactamente con:
    ```ts
    // @ephemeral-ff: FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED
    describe('[FF: FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED] legacy behavior when disabled', () => { ... })
    ```
  - Verificar que con la flag en `false`, al pulsar `Modo vuelo` arranca directamente en `1 / ${legacyTotalLegs}` sin abrir modal inicial en `stops[0]`.

- [ ] **Step 3: Ejecutar suite completa, lint, format y build**

Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`  
Expected: PASS.

- [ ] **Step 4: QA visual en navegador real + Informe HTML**
  - Verificar con Chrome DevTools MCP en desktop (`1280x800`) e iPhone (`390x844`), 0 errores de consola y teselas visibles.
  - Generar informe comparativo antes (`master`) vs después (rama) con `node scripts/generate-visual-report.mjs --config ... --out visual-tests/2026-12-16-flight-mode-init-and-close-waypoints/index.html`.
  - Ejecutar `coderabbit review --agent --base master --include-untracked` (sin `--use-credits`), resolver hallazgos `critical`/`major`, abrir PR de Slice 2 y atender comentarios de CodeRabbit con `autofix`.

---

## Slice 3 — Retirada de Feature Flag `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED`

**Subissue:** Slice 3 (`Closes #<slice3-id>`, título de PR: `chore(feature-flags): retire FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED`)  
**Condición previa:** Slice 1 y Slice 2 mergeadas y flag activada/validada en producción.

- [ ] **Step 1: Eliminar ramas condicionales de la flag**
  - `src/featureFlags/flags.ts`: eliminar `FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` de `FEATURE_FLAGS` y `DEFAULT_FEATURE_FLAGS`.
  - `src/utils/routeGeometry.ts`: fijar `DEDUPLICATION_DISTANCE_KM = 0` (o eliminar filtro de deduplicación).
  - `src/hooks/useRouteAnimation.ts` y `src/pages/ExplorerPage/components/RouteControls/RouteControls.tsx`: eliminar `useFeatureFlag(FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED)` dejando el nuevo comportamiento como único camino.
- [ ] **Step 2: Limpiar tests efímeros**
  - En `src/tests/flows/flight-mode.browser.test.tsx`, eliminar el bloque `// @ephemeral-ff: FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED` y los overrides de esa flag en los tests permanentes.
- [ ] **Step 3: Etiquetar en ConfigCat (NO borrar)**
  - Vía MCP `configcat`, añadir el tag `pending-delete` a `flightModeInitAndCloseWaypointsEnabled` y anotar `retired-at: YYYY-MM-DD` y el número de PR en `hint`.
- [ ] **Step 4: Verificar tests, lint, format y build**

Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`  
Expected: PASS.

- [ ] **Step 5: Abrir PR de retirada (sin CodeRabbit local por ser `chore(feature-flags): retire ...`) y tras merge proponer retrospectiva (`/retro`).**
