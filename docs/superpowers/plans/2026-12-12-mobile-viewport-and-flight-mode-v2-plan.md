# Mobile Full-Viewport Map & Flight Mode v2 Implementation Plan

> **For agentic workers:** Execute task-by-task following TDD (Red-Green-Refactor). Every component stays under 150 lines with strict TypeScript types.

**Goal:** Eliminate horizontal letterbox bars on portrait mobile viewports and redesign Flight Mode into a close-up A→B single-leg follow-cam experience with a collapsible jump-slider dock.

**Architecture:**

- Add pure viewport math (`src/utils/mapViewport.ts`) to compute the minimum Web Mercator zoom needed to cover any container height, and apply `minZoom`, `zoomSnap: 0.25`, vertical `maxBounds`, and `ResizeObserver` in `Map.tsx`.
- Extend `src/utils/routeGeometry.ts` with `buildRouteLegs`, `computeLegZoom`, and `computeLegDurationMs` so every hop has deterministic arc geometry, close-up follow-cam zoom, and distance-scaled duration.
- Replace the binary `routeStatus` in `ExplorerProvider` with a flight session model (`flightModeOpen`, `isPlaying`, `activeLegIndex`, `legPlayRequestId`, `totalLegs`, `currentLegLabel`) consumed by `useRouteAnimation` (single active crimson arc + follow-cam + landing pin highlight) and `RouteControls` (collapsible vintage dock with Prev/Play-Pause/Next and discrete leg slider).

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Viewport Full-Bleed"
        MV[mapViewport.ts: computeMinCoverZoom] --> MAP[Map.tsx + ResizeObserver]
    end
    subgraph "Flight Mode v2"
        RG[routeGeometry.ts: buildRouteLegs / computeLegZoom] --> HOOK[useRouteAnimation.ts]
        EP[ExplorerProvider: flight session state] --> HOOK
        EP --> RC[RouteControls.tsx: Collapsible Dock + Slider]
        HOOK --> RL[routeLayers.ts: single arc + plane + dots]
        HOOK --> MAP
    end
```

**Tech Stack:** React 19, TypeScript (strict), Leaflet + `@maplibre/maplibre-gl-leaflet`, Vitest + Testing Library, Chrome Headless CDP for real-browser visual QA.

---

### Task 1: Dynamic Viewport Cover Zoom Utility (`mapViewport.ts`)

**Files:**

- Create: `src/utils/mapViewport.ts`
- Test: `src/pages/__tests__/mapViewport.test.ts`

- [ ] **Step 1: Write failing unit tests in `src/pages/__tests__/mapViewport.test.ts`**
  - Test `computeMinCoverZoom(844)` returns `1.75` (`256 * 2^1.75 ≈ 861 >= 844`).
  - Test `computeMinCoverZoom(667)` returns `1.5` (`256 * 2^1.5 ≈ 724 >= 667`).
  - Test `computeMinCoverZoom(1080)` returns `2.25` (`256 * 2^2.25 ≈ 1217 >= 1080`).
  - Test `computeMinCoverZoom(0)` and negative values fallback safely to `2`.
- [ ] **Step 2: Run `npm test -- --run src/pages/__tests__/mapViewport.test.ts` (expect FAIL)**
- [ ] **Step 3: Implement `src/utils/mapViewport.ts`**
- [ ] **Step 4: Run test (expect PASS) and commit**

---

### Task 2: Full-Viewport Map Configuration in `Map.tsx`

**Files:**

- Modify: `src/pages/ExplorerPage/components/Map/Map.tsx`
- Test: `src/pages/__tests__/Map.test.tsx`
- Test: `src/pages/__tests__/ExplorerPage.test.tsx` (update Leaflet mock methods `setMinZoom`, `getMinZoom`, `setZoom`, `latLng`, `latLngBounds` if needed)

- [ ] **Step 1: Update `src/pages/__tests__/Map.test.tsx` to assert `zoomSnap: 0.25`, `minZoom`, `maxBounds`, `maxBoundsViscosity: 1`, and `worldCopyJump: true`**
- [ ] **Step 2: Run `npm test -- --run src/pages/__tests__/Map.test.tsx` (expect FAIL)**
- [ ] **Step 3: Update `Map.tsx` to compute `minZoom` from container height (`clientHeight || window.innerHeight`), configure `L.map` with `zoomSnap: 0.25`, `zoomDelta: 0.5`, `minZoom`, `maxBounds`, `maxBoundsViscosity: 1.0`, `worldCopyJump: true`, and attach a `ResizeObserver` to keep `minZoom` updated on resize/orientation change**
- [ ] **Step 4: Run `Map.test.tsx` (expect PASS) and commit**

---

### Task 3: Route Legs & Follow-Cam Math (`routeGeometry.ts`)

**Files:**

- Modify: `src/utils/routeGeometry.ts`
- Test: `src/pages/__tests__/routeGeometry.test.ts`

- [ ] **Step 1: Add failing tests in `src/pages/__tests__/routeGeometry.test.ts`** for `buildRouteLegs`, `computeLegZoom`, and `computeLegDurationMs` (local hops <150km → 9.5, regional <800km → 7.5, continental <2500km → 6.25, intercontinental >=2500km → 5.25; respects `minZoom` floor; duration bounded 1600..2600ms).
- [ ] **Step 2: Run `npm test -- --run src/pages/__tests__/routeGeometry.test.ts` (expect FAIL)**
- [ ] **Step 3: Implement `RouteLeg`, `buildRouteLegs`, `computeLegZoom`, `computeLegDurationMs` in `src/utils/routeGeometry.ts`**
- [ ] **Step 4: Run test (expect PASS) and commit**

---

### Task 4: Flight Session State in `ExplorerProvider`

**Files:**

- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/types.ts`
- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/ExplorerProvider.tsx`
- Test: `src/pages/__tests__/ExplorerProvider.test.tsx`

- [ ] **Step 1: Update `ExplorerProvider.test.tsx` for the new flight session API (`openFlightMode`, `closeFlightMode`, `togglePlay`, `goToLeg`, `nextLeg`, `prevLeg`, pause on `setSelectedPhoto`)**
- [ ] **Step 2: Run `npm test -- --run src/pages/__tests__/ExplorerProvider.test.tsx` (expect FAIL)**
- [ ] **Step 3: Update `types.ts` and `ExplorerProvider.tsx`**
- [ ] **Step 4: Run test (expect PASS) and commit**

---

### Task 5: Single-Leg A→B Follow-Cam Animation (`useRouteAnimation.ts` + `routeLayers.ts`)

**Files:**

- Modify: `src/hooks/routeLayers.ts`
- Modify: `src/hooks/useRouteAnimation.ts`
- Test: `src/pages/__tests__/useRouteAnimation.test.tsx`

- [ ] **Step 1: Update `useRouteAnimation.test.tsx`** to verify:
  - Draws nothing when `flightModeOpen` is `false`.
  - Sets `totalLegs` and draws only 1 active polyline for `activeLegIndex`.
  - Follows the plane with `map.setView(currPt, legZoom, { animate: false })` at close zoom (`>= 5.25`).
  - Highlights destination pin `.active` on landing and advances to `activeLegIndex + 1` after landing pause when `isPlaying` is `true`, or stops at `B` when `isPlaying` is `false`.
  - Respects `prefers-reduced-motion` by drawing full A→B arc immediately and centering on `B`.
  - Cleans up layers and restores overview `fitBounds` when closing flight mode.
- [ ] **Step 2: Run `npm test -- --run src/pages/__tests__/useRouteAnimation.test.tsx` (expect FAIL)**
- [ ] **Step 3: Implement updated `routeLayers.ts` (slightly larger crisp 38×38 plane icon) and `useRouteAnimation.ts` (keeping file <= 150 lines)**
- [ ] **Step 4: Run test (expect PASS) and commit**

---

### Task 6: Collapsible Flight Dock with Jump Slider (`RouteControls.tsx` & `RouteControls.css`)

**Files:**

- Modify: `src/pages/ExplorerPage/components/RouteControls/RouteControls.tsx`
- Modify: `src/pages/ExplorerPage/components/RouteControls/RouteControls.css`
- Test: `src/pages/__tests__/RouteControls.test.tsx`
- Test: `src/pages/__tests__/ExplorerPage.test.tsx`

- [ ] **Step 1: Update `RouteControls.test.tsx` and `ExplorerPage.test.tsx`** for closed trigger (`Modo vuelo`), open dock (`route-leg-badge`, `route-prev-btn`, `route-play-btn`, `route-next-btn`, `route-leg-slider`, `route-close-btn`), disabled boundary states, and slider change events.
- [ ] **Step 2: Run tests (expect FAIL)**
- [ ] **Step 3: Implement `RouteControls.tsx` (<= 150 lines) and `RouteControls.css` with vintage parchment aesthetics, `tabular-nums`, `>= 44px` mobile touch targets, and zero overlap with Leaflet zoom/attribution**
- [ ] **Step 4: Run full test suite, lint, and build (`npm test -- --run && npm run lint && npm run build`) and commit**

---

### Task 7: Real-Browser Visual QA & Before/After HTML Report

- [ ] Capture `master` (before) vs `alfupe/improve-flight-mode` (after) screenshots in real Chrome headless at Desktop (`1440×900`) and iPhone (`390×844`):
  - Initial load on iPhone portrait (verifying zero horizontal bars).
  - Initial load on Desktop.
  - Flight mode active mid-hop A→B on Desktop and iPhone (verifying single crimson line, close-up plane, and collapsible jump-slider dock with zero overlap and 0 console errors).
- [ ] Generate interactive HTML visual report via `node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/2026-12-12-mobile-viewport-flight-mode-v2/index.html`.
- [ ] Deliver clickable `file://` link to the report.
