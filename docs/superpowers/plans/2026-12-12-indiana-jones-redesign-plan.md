# Indiana Jones Redesign ("Jump Around") Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform _Jump Around_ into an Indiana Jones–inspired travel expedition map with an API-key-free antique parchment map, adventure wordmark logo, mini-polaroid pins with red pushpins, classic Polaroid photo modal, and an on-demand animated crimson flight route with a vintage propeller plane.

**Architecture:** We split the redesign into 4 isolated slices. Slices 1, 2, and 3 touch disjoint files and can execute in parallel in Orca subworktrees, then merge into `master`. Slice 4 builds on top of the merged `master` to wire the chronological route geometry (`src/utils/routeGeometry.ts`), animation hook (`src/hooks/useRouteAnimation.ts`), `ExplorerProvider` route state, and responsive `RouteControls`.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Slice 1: Brand & Tokens"
        IDX[index.html & src/index.css]
        HDR[Header: Indiana Jones Wordmark]
        UPL[UploadPage.css]
    end
    subgraph "Slice 2: Antique Map & Pins"
        VMS[vintageMapStyle.ts] --> MAP[Map.tsx & Map.css]
        DEC[DECISIONS.md DEC-005]
    end
    subgraph "Slice 3: Polaroid Lightbox"
        LB[Lightbox.tsx & Lightbox.css]
    end
    subgraph "Slice 4: On-Demand Flight Route"
        RG[routeGeometry.ts] --> URA[useRouteAnimation.ts]
        URA --> MAP
        EP[ExplorerProvider] --> RC[RouteControls]
        EP --> URA
    end
```

**Tech Stack:** React 19, TypeScript (strict), Vite 8, Leaflet + `@maplibre/maplibre-gl-leaflet` + `maplibre-gl` (OpenFreeMap without API key), Vitest + Testing Library, Google Fonts (`Bangers`, `Cinzel`, `Caveat`, `Outfit`, `JetBrains Mono`).

---

## Slice 1: Paleta Pergamino, Google Fonts, Logo "Jump Around" y `/upload`

**Files:**

- Modify: `index.html`
- Modify: `src/index.css`
- Modify: `src/pages/ExplorerPage/components/Header/Header.tsx`
- Modify: `src/pages/ExplorerPage/components/Header/Header.css`
- Modify: `src/pages/UploadPage/UploadPage.css`
- Test: `src/pages/__tests__/Header.test.tsx`

- [ ] **Step 1: Update `src/pages/__tests__/Header.test.tsx` (TDD Red)**
      Verify `Header` renders the accessible `h1` heading `"Jump Around"` with the adventure wordmark class `.explorer-logo-title` and still omits upload link and photo count (`DEC-003`).

```tsx
import { render, screen } from '@testing-library/react'
import { expect, describe, it } from 'vitest'

import { Header } from '../ExplorerPage/components/Header/Header'

describe('Header Component', () => {
  it('renders the Indiana Jones styled Jump Around heading without upload link or photo count', () => {
    render(<Header />)

    const heading = screen.getByRole('heading', {
      name: 'Jump Around',
      level: 1,
    })
    expect(heading).toBeInTheDocument()
    expect(heading).toHaveClass('explorer-logo-title')
    expect(
      screen.queryByRole('link', { name: 'Cargar Foto' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/fotos capturadas/i)).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**
      Run: `npm test -- --run src/pages/__tests__/Header.test.tsx`
      Expected: FAIL (`expected element to have class 'explorer-logo-title'`).

- [ ] **Step 3: Load Google Fonts in `index.html` and migrate theme tokens in `src/index.css`**
  - In `index.html`, add preconnect links and Google Fonts stylesheet for `Bangers`, `Cinzel:wght@600;700`, `Caveat:wght@600;700`, `Outfit:wght@400;500;600`, `JetBrains+Mono:wght@400;500`.
  - In `src/index.css`, switch `color-scheme: light`, define parchment/sepia/crimson tokens (`--color-bg: #e4cfa3`, `--color-surface: #f7efe0`, `--color-polaroid: #faf6ee`, `--color-text: #2b1d12`, `--color-text-muted: #6b4f35`, `--color-accent: #c81e1e`, `--color-accent-hover: #9f1616`, `--color-gold: #d97706`, `--color-border: rgba(74, 48, 24, 0.24)`, `--color-bg-map: #e4cfa3`, `--color-bg-leaflet: rgba(247, 239, 224, 0.92)`, `--color-bg-leaflet-hover: rgba(235, 220, 192, 0.98)`), and style `.leaflet-bar` / `.leaflet-control-attribution` with warm parchment/sepia borders.
  - Keep pin classes in `src/index.css` minimal/neutral or untouched for Slice 2 to own in `Map.css` so there are zero merge conflicts.

- [ ] **Step 4: Implement Indiana Jones wordmark in `Header.tsx` and `Header.css`**
  - `Header.tsx`: `<header className="explorer-header"><h1 className="explorer-logo-title" data-text="Jump Around">Jump Around</h1></header>`
  - `Header.css`: `font-family: 'Bangers', Impact, sans-serif`, `font-size: clamp(2rem, 5vw, 3.4rem)`, `letter-spacing: 0.06em`, `transform: skewX(-10deg) rotate(-3deg)`, vertical gold-to-amber-to-crimson gradient text fill (`#ffe047` → `#f59e0b` → `#c81e1e`) over a `::before` layer (`content: attr(data-text)`) providing the thick dark ink stroke (`-webkit-text-stroke: 6px #1c1008`) and crisp 3D offset drop shadow (`4px 5px 0 #1c1008, 0 8px 18px rgba(28, 16, 8, 0.45)`). Mobile responsive sizing (`clamp(1.65rem, 7vw, 2.3rem)`) with `env(safe-area-inset-*)`.

- [ ] **Step 5: Harmonize `src/pages/UploadPage/UploadPage.css`**
      Replace the dark/purple theme (`#0b0f19`, `#a855f7`, `#c084fc`) with the parchment/sepia/crimson CSS variables (`var(--color-bg)`, `var(--color-surface)`, `var(--color-text)`, `var(--color-accent)`).

- [ ] **Step 6: Verify & Commit**
      Run: `npm test -- --run && npm run lint && npm run build`
      Commit: `feat(theme): add Indiana Jones parchment palette, fonts, and Jump Around wordmark`

---

## Slice 2: Mapa Antiguo sin API Key y Pines Mini-Polaroid

**Files:**

- Modify: `DECISIONS.md` (add `DEC-005`)
- Create: `src/pages/ExplorerPage/components/Map/vintageMapStyle.ts`
- Modify: `src/pages/ExplorerPage/components/Map/Map.tsx`
- Modify: `src/pages/ExplorerPage/components/Map/Map.css`
- Create: `src/pages/__tests__/vintageMapStyle.test.ts`
- Modify: `src/pages/__tests__/Map.test.tsx`

- [ ] **Step 1: Write unit tests for `vintageMapStyle` (TDD Red)**
      Create `src/pages/__tests__/vintageMapStyle.test.ts` testing:
  - `applyVintageThemeToStyle(style)` recolors `background`, `water`, `landcover`/`park`, `boundary`, and `symbol` layers to parchment/ocean/sepia tokens without mutating the input object.
  - `loadVintageMapStyle()` fetches `https://tiles.openfreemap.org/styles/positron`, returns the transformed style object, and falls back to the URL string if `fetch` fails.

- [ ] **Step 2: Update `src/pages/__tests__/Map.test.tsx` (TDD Red)**
      Verify `Map` loads the vintage style via `loadVintageMapStyle()`, renders the `.map-parchment-overlay` vignette, and creates mini-polaroid pins containing `.pin-pushpin` and `.pin-polaroid`.

- [ ] **Step 3: Run tests to verify they fail**
      Run: `npm test -- --run src/pages/__tests__/vintageMapStyle.test.ts src/pages/__tests__/Map.test.tsx`
      Expected: FAIL.

- [ ] **Step 4: Implement `src/pages/ExplorerPage/components/Map/vintageMapStyle.ts`**
  - Export `OPENFREEMAP_BASE_STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'`.
  - Export `applyVintageThemeToStyle(rawStyle: MapLibreStyleLike): MapLibreStyleLike` that clones layers and maps:
    - `type === 'background'` → `background-color: '#e6cfa0'`
    - `source-layer === 'water'` or `id.includes('water')` → `fill-color: '#8db6b2'` (or `line-color: '#7aa5a1'`)
    - `source-layer === 'landcover'` / `'park'` / `'landuse'` → warm earth/ochre `#dcc089` / `#cfb076`
    - `source-layer === 'boundary'` → `line-color: '#6e4b2a'`, `line-opacity: 0.72`
    - `source-layer === 'transportation'` → subtle sepia `#b38e5d`
    - `type === 'symbol'` → `text-color: '#362211'`, `text-halo-color: 'rgba(244, 232, 204, 0.85)'`, `text-halo-width: 1.2`
  - Export `loadVintageMapStyle(): Promise<MapLibreStyleLike | string>` using `fetch(OPENFREEMAP_BASE_STYLE_URL)` with `try/catch` fallback to `OPENFREEMAP_BASE_STYLE_URL`.

- [ ] **Step 5: Update `Map.tsx`, `Map.css`, and `DECISIONS.md`**
  - Document `DEC-005` in `DECISIONS.md` explaining the client-side recoloring of OpenFreeMap `positron` to avoid API keys while preserving crisp vector labels and vintage blue-green oceans.
  - In `Map.tsx`: load the vintage style (with cancellation guard on unmount), pass it to `L.maplibreGL({ style, attribution })`, render mini-polaroid pin markup (`pin-polaroid`, `pin-pushpin`, alternating `pin-tilt-left` / `pin-tilt-right` based on index), and render a `pointer-events: none` `.map-parchment-overlay` layer inside `.explorer-map-shell` for warm aged-map vignette + subtle lat/lon graticule lines.
  - In `Map.css`: style `.explorer-map-shell`, `.map-parchment-overlay`, and `.pin-polaroid` + `.pin-pushpin` (warm cream `#faf6ee` frame, subtle drop shadow, crimson pushpin dot `#c81e1e`, hover/active straighten + scale, `prefers-reduced-motion` guard).

- [ ] **Step 6: Verify & Commit**
      Run: `npm test -- --run && npm run lint && npm run build`
      Commit: `feat(map): add API-key-free antique parchment map style and mini-polaroid pins`

---

## Slice 3: Modal Polaroid Clásico (`Lightbox`)

**Files:**

- Modify: `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`
- Modify: `src/pages/ExplorerPage/components/Lightbox/Lightbox.css`
- Modify: `src/pages/__tests__/Lightbox.test.tsx`

- [ ] **Step 1: Update `src/pages/__tests__/Lightbox.test.tsx` (TDD Red)**
      Add assertions verifying:
  - Polaroid frame structure (`.polaroid-frame`, `.polaroid-photo-frame`, `.polaroid-caption`, `.polaroid-stamp`).
  - Place and comment render in the caption area; date, lat, lon, and Google Maps link render in the expedition stamp.
  - Clicking backdrop closes dialog; clicking inside `.lightbox-wrapper` does not close dialog.

- [ ] **Step 2: Run test to verify it fails**
      Run: `npm test -- --run src/pages/__tests__/Lightbox.test.tsx`
      Expected: FAIL.

- [ ] **Step 3: Implement Polaroid `Lightbox.tsx` and `Lightbox.css`**
  - `Lightbox.tsx`: Keep semantic `<dialog>`, `onClose`, backdrop click handling, `lightbox-wrapper` class, and accessible close button (`aria-label="Cerrar"` with clean SVG `×` icon). Structure into `.polaroid-frame` → `.polaroid-photo-frame` (image + close button) + `.polaroid-caption` (`<h2>` place + `<p>` comment in `Caveat`) + `.polaroid-stamp` (expedition date, lat/lon in `JetBrains Mono`, and _"Ver en Google Maps"_ link).
  - `Lightbox.css`: Warm photographic paper `#faf6ee` (`var(--color-polaroid, #faf6ee)`), generous bottom Polaroid margin (`padding: 16px 16px 22px`), subtle `-1.2deg` desktop rotation (0deg on mobile `<= 640px`), dark sepia blurred backdrop (`rgba(28, 18, 10, 0.72)`), crisp paper shadow, `44x44px` close touch target on mobile, zero horizontal overflow or unintended scroll on desktop and iPhone (`390x844`, `375x667`).

- [ ] **Step 4: Verify & Commit**
      Run: `npm test -- --run && npm run lint && npm run build`
      Commit: `feat(lightbox): redesign photo modal as classic Polaroid with expedition stamp`

---

## Slice 4: Ruta Roja Animada bajo Demanda (`RouteControls` + `useRouteAnimation`)

_(Runs after Slices 1–3 are merged into `master`.)_

**Files:**

- Create: `src/utils/routeGeometry.ts`
- Create: `src/pages/__tests__/routeGeometry.test.ts`
- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/types.ts`
- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/ExplorerProvider.tsx`
- Create: `src/hooks/useRouteAnimation.ts`
- Create: `src/pages/ExplorerPage/components/RouteControls/RouteControls.tsx`
- Create: `src/pages/ExplorerPage/components/RouteControls/RouteControls.css`
- Create: `src/pages/ExplorerPage/components/RouteControls/index.ts`
- Create: `src/pages/__tests__/RouteControls.test.tsx`
- Modify: `src/pages/ExplorerPage/components/Map/Map.tsx`
- Modify: `src/pages/ExplorerPage/ExplorerPage.tsx`
- Modify: `src/pages/__tests__/ExplorerProvider.test.tsx`
- Modify: `src/pages/__tests__/Lightbox.test.tsx` (update mock `ExplorerContextValue` with route state/actions)

- [ ] **Step 1: Write unit tests for `routeGeometry.ts` (TDD Red)**
      Test:
  - `buildChronologicalStops(photos)` sorts ascending by `date` and merges consecutive photos within 1 km (e.g., two photos at Lion's Rock become one stop).
  - `interpolateRouteArc(from, to, steps)` produces curved intermediate `[lat, lon]` points between two coordinates.
  - `calculateBearing(from, to)` returns compass degrees `0–360` for rotating the vintage plane SVG.

- [ ] **Step 2: Implement `src/utils/routeGeometry.ts`**
      Pure, strictly typed functions (`haversineKm`, `buildChronologicalStops`, `interpolateRouteArc`, `calculateBearing`).

- [ ] **Step 3: Extend `ExplorerProvider` with route state & actions**
      Add to `ExplorerState`: `routeStatus: 'idle' | 'playing' | 'completed'`, `currentLegLabel: string | null`.
      Add to `ExplorerActions`: `startRoute`, `stopRoute`, `clearRoute`, `setRouteStatus`, `setCurrentLegLabel`.
      When `setSelectedPhoto(photo)` is called with a non-null photo while `routeStatus === 'playing'`, automatically set `routeStatus` to `'idle'` (stopping the animation cleanly).

- [ ] **Step 4: Implement `src/hooks/useRouteAnimation.ts`**
  - Subscribes to `state.routeStatus` and `meta.mapInstance`.
  - On `'playing'`:
    - Builds chronological stops from `photos`.
    - If `window.matchMedia('(prefers-reduced-motion: reduce)').matches`, draws the full crimson polyline + red stop markers immediately and marks `'completed'`.
    - Otherwise animates segment-by-segment via `requestAnimationFrame`: extends the crimson `L.polyline` (`#c81e1e`, weight 3.5), places red `L.circleMarker` dots at reached stops, moves & rotates a vintage propeller plane SVG `L.divIcon` marker along the current bearing, updates `currentLegLabel` (e.g., `2024 · Extremadura → Colombia`), and smoothly frames the map.
  - On `'idle'` or unmount: cancels `requestAnimationFrame` and removes all route layers cleanly so free navigation is unobstructed.

- [ ] **Step 5: Implement `RouteControls` component + tests**
  - Responsive button in bottom-left (`bottom: max(20px, env(safe-area-inset-bottom))`, `left: max(16px, env(safe-area-inset-left))`), styled as a vintage parchment/crimson expedition pill with SVG compass/plane icon (zero emojis).
  - States:
    - `'idle'` → `"Iniciar ruta"`
    - `'playing'` → `"Detener ruta"` + live leg badge (`currentLegLabel`)
    - `'completed'` → `"Repetir ruta"` + secondary `"Limpiar"` button
  - Mount `<RouteControls />` in `ExplorerPage.tsx` and connect `useRouteAnimation(photos)` in `Map.tsx`.

- [ ] **Step 6: Verify & Commit**
      Run: `npm test -- --run && npm run lint && npm run build`
      Commit: `feat(route): add on-demand animated crimson flight route and vintage plane`

---

## Final Verification & Visual QA Plan

1. Capture **before** baseline from `master` (`126a7af`) before merging Slice 1:
   - Desktop (`1440x900`): map overview + open modal.
   - iPhone (`390x844`): map overview + open modal.
   - Short baseline video of idle dark map (for before/after animated route video comparison).
2. After all 4 slices are merged/integrated, run real-browser QA (Chrome DevTools / Playwright):
   - Verify 0 console errors, 0 failed network/worker requests, visible antique tiles.
   - Capture **after** screenshots (desktop + iPhone, map + Polaroid modal) and **after** video of clicking _"Iniciar ruta"_ and watching the red line + vintage plane trace `2024 → 2026`.
   - Build self-contained HTML QA report in `visual-tests/indiana-jones-redesign/index.html`.
