# Pepito Testing Migration (Inside-Out Vitest Browser Mode) Implementation Plan

> **For agentic workers:** Per `AGENTS.md` section 5, this multi-slice plan is executed via **Orca orchestration** (`1 slice = 1 subissue = 1 subworktree = 1 PR`, stacked in order Slice 1 → Slice 2 → Slice 3). Do NOT edit `src/` directly from the coordinator worktree. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the application's UI and integration testing from mocked `jsdom` unit tests to inside-out user-flow tests running in real headless Chromium via Vitest Browser Mode and `@yabbadabbadev/pepito`, removing redundant unit tests and `jsdom`, updating CI and `AGENTS.md`, and filing reproducible improvement issues on `yabbadabbadev/pepito` for any friction discovered.

**Architecture:** `vite.config.ts` is restructured using Vitest 5 `test.projects` into two isolated projects: `browser` (Playwright Chromium headless + `@yabbadabbadev/pepito` `setupNetwork` over MSW Service Worker for user-flow suites mounting `<App />`) and `node` (`environment: 'node'` for the 3 CLI script test files and 2 pure-math utility test files). During Slice 1 and Slice 2 a temporary `legacy-jsdom` project keeps existing tests green so every stacked PR is independently verifiable; Slice 3 removes `legacy-jsdom`, the 9 obsolete test files, `jsdom`, `@testing-library/*`, and updates `AGENTS.md`.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Vitest 5 test.projects (npm test -- --run)"
        B["browser project (Playwright Chromium)"]
        N["node project (environment: node)"]
    end

    subgraph "Browser Inside-Out Flows (Pepito)"
        S["setupBrowserTests.ts -> setupNetwork(handlers)"]
        MSW["public/mockServiceWorker.js (MSW v3)"]
        F1["explorer-map.browser.test.tsx"]
        F2["photo-lightbox.browser.test.tsx"]
        F3["flight-mode.browser.test.tsx"]
        F4["upload-page.browser.test.tsx"]
        APP["Real <App /> + Leaflet + MapLibre + <dialog>"]
        B --> S --> MSW
        B --> F1 & F2 & F3 & F4 --> APP
    end

    subgraph "Node Pure & CLI Tests"
        N1["process-images.test.ts"]
        N2["upload-photos-skill.test.js"]
        N3["visual-tests-link.test.js"]
        N4["routeGeometry.test.ts"]
        N5["mapViewport.test.ts"]
        N --> N1 & N2 & N3 & N4 & N5
    end
```

**Tech Stack:** Vite 8, Vitest 5, `@vitest/browser-playwright`, Playwright (Chromium), `vitest-browser-react`, `@yabbadabbadev/pepito@^0.3.1`, MSW `^3.0.4`, React 19, Oxlint, Oxfmt.

---

## Slice 1: Infraestructura Vitest Browser Mode + `@yabbadabbadev/pepito` + CI

> **Branch:** `alfupe/pepito-slice-1-infra` (base: `master`)  
> **Depends on:** Spec & plan merged in `master`  
> **Note for child worktree:** Run `npm ci` first if `node_modules/` does not exist yet.

### Task 1.1: Install Pepito, Vitest Browser Mode, Playwright, and upgrade MSW to v3

**Files:**

- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `public/mockServiceWorker.js`
- Modify: `.oxlintrc.json`
- Modify: `.oxfmtrc.json`

- [ ] **Step 1: Install browser-mode testing dependencies and upgrade MSW**

Run:

```bash
npm install -D @yabbadabbadev/pepito @vitest/browser-playwright playwright vitest-browser-react msw@^3.0.4
```

Expected: Clean install with 0 peer dependency errors (`@yabbadabbadev/pepito` requires `vitest: ^4 || ^5` and `msw: ^2.15 || ^3`).

- [ ] **Step 2: Generate MSW Service Worker in `public/`**

Run:

```bash
npx msw init public --save
```

Expected: Creates `public/mockServiceWorker.js` and adds `"msw": { "workerDirectory": ["public"] }` to `package.json`.

- [ ] **Step 3: Ensure Chromium browser binary is available locally**

Run:

```bash
npx playwright install chromium
```

Expected: Completes immediately if cached, or downloads Chromium cleanly.

- [ ] **Step 4: Ignore generated `public/mockServiceWorker.js` in Oxlint and Oxfmt**

Edit `.oxlintrc.json`:

```diff
-  "ignorePatterns": ["dist", "visual-tests"]
+  "ignorePatterns": ["dist", "visual-tests", "public/mockServiceWorker.js"]
```

Edit `.oxfmtrc.json`:

```diff
-  "ignorePatterns": ["dist", "visual-tests", "src/photos-metadata.json"]
+  "ignorePatterns": [
+    "dist",
+    "visual-tests",
+    "src/photos-metadata.json",
+    "public/mockServiceWorker.js"
+  ]
```

- [ ] **Step 5: Commit dependency & MSW worker setup**

```bash
git add package.json package-lock.json public/mockServiceWorker.js .oxlintrc.json .oxfmtrc.json
git commit -m "chore(test): install pepito, vitest browser mode, playwright, and msw v3"
```

---

### Task 1.2: Configure Vitest `projects` (`browser`, `node`, and temporary `legacy-jsdom`) and `setupBrowserTests.ts`

**Files:**

- Create: `setupBrowserTests.ts`
- Modify: `vite.config.ts`
- Modify: `tsconfig.app.json`

- [ ] **Step 1: Create `setupBrowserTests.ts`**

Create `setupBrowserTests.ts`:

```ts
import { setupNetwork } from '@yabbadabbadev/pepito'

import { handlers } from './src/mocks/handlers'

setupNetwork(handlers)
```

- [ ] **Step 2: Update `tsconfig.app.json` to include `setupBrowserTests.ts`**

```diff
-  "include": ["src", "./setupTests.ts"]
+  "include": ["src", "./setupTests.ts", "./setupBrowserTests.ts"]
```

- [ ] **Step 3: Configure `test.projects` in `vite.config.ts`**

Replace `vite.config.ts` with:

```ts
import react from '@vitejs/plugin-react'
import { playwright } from '@vitest/browser-playwright'
import { defineConfig } from 'vitest/config'

const NODE_TEST_FILES = [
  'src/pages/__tests__/process-images.test.ts',
  'src/pages/__tests__/upload-photos-skill.test.js',
  'src/pages/__tests__/visual-tests-link.test.js',
  'src/pages/__tests__/routeGeometry.test.ts',
  'src/pages/__tests__/mapViewport.test.ts',
]

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  resolve: {
    tsconfigPaths: true,
    alias: {
      mocks: './src/mocks',
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'browser',
          setupFiles: ['./setupBrowserTests.ts'],
          include: ['src/tests/flows/**/*.browser.test.{ts,tsx}'],
          globals: true,
          css: true,
          browser: {
            enabled: true,
            headless: true,
            provider: playwright(),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: NODE_TEST_FILES,
          globals: true,
        },
      },
      {
        extends: true,
        test: {
          name: 'legacy-jsdom',
          environment: 'jsdom',
          setupFiles: ['./setupTests.ts'],
          include: ['src/pages/__tests__/*.{test,spec}.{js,ts,jsx,tsx}'],
          exclude: NODE_TEST_FILES,
          globals: true,
          css: true,
        },
      },
    ],
  },
})
```

- [ ] **Step 4: Add a smoke test or verify both existing projects pass**

Run:

```bash
npm test -- --run
```

Expected: `node` project runs 5 files (31 tests) and `legacy-jsdom` runs 9 files (23 tests) — all 54 tests pass. (Note: if Vitest fails on 0 files matched in `browser` project, set `passWithNoTests: true` in `vite.config.ts` temporarily for Slice 1, or verify `vitest --project node` and `vitest --project legacy-jsdom`.)

- [ ] **Step 5: Check if `msw@^3` broke `setupTests.ts` (`msw/node`)**

If `msw@^3` changed any API in `src/mocks/server.ts` or `src/mocks/handlers.ts`, fix it here and document any friction encountered with MSW 3 + Pepito.

- [ ] **Step 6: Commit Vitest projects configuration**

```bash
git add setupBrowserTests.ts vite.config.ts tsconfig.app.json
git commit -m "chore(test): configure vitest browser and node projects with pepito"
```

---

### Task 1.3: Update GitHub Actions workflow (`.github/workflows/pr.yml`) for Chromium & processed images

**Files:**

- Modify: `.github/workflows/pr.yml`

- [ ] **Step 1: Update `.github/workflows/pr.yml`**

Replace `.github/workflows/pr.yml` with:

```yaml
name: PR checks

on:
  pull_request:
    branches: [master]

jobs:
  test:
    runs-on: ubuntu-latest

    steps:
      - uses: actions/checkout@v4

      - name: Read Node.js version from .nvmrc
        id: nvm
        run: echo "NODE_VERSION=$(cat .nvmrc)" >> $GITHUB_OUTPUT

      - name: Use Node.js ${{ steps.nvm.outputs.NODE_VERSION }}
        uses: actions/setup-node@v4
        with:
          node-version: ${{ steps.nvm.outputs.NODE_VERSION }}
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Verify MSW service worker matches installed msw
        run: |
          installed="$(node -p "require('msw/package.json').version")"
          committed="$(sed -n "s/^const PACKAGE_VERSION = '\(.*\)'$/\1/p" public/mockServiceWorker.js)"
          installed_major="$(echo "$installed" | cut -d. -f1)"
          committed_major="$(echo "$committed" | cut -d. -f1)"
          if [ "$installed_major" != "$committed_major" ]; then
            echo "public/mockServiceWorker.js was generated by msw major $committed_major ($committed) but msw major $installed_major ($installed) is installed. Run: npx msw init public --save" >&2
            exit 1
          fi
          if [ "$installed" != "$committed" ]; then
            npx msw init public --no-save
          fi

      - name: Resolve Playwright version
        id: playwright-version
        run: echo "version=$(node -p "require('playwright/package.json').version")" >> "$GITHUB_OUTPUT"

      - name: Cache Playwright browsers
        uses: actions/cache@v4
        with:
          path: ~/.cache/ms-playwright
          key: ${{ runner.os }}-playwright-${{ steps.playwright-version.outputs.version }}

      - name: Install Chromium
        run: npx playwright install chromium

      - name: Generate image assets for browser tests
        run: node scripts/process-images.js

      - name: Run tests
        run: npm test -- --run

      - name: Run lint
        run: npm run lint

      - name: Run format check
        run: npm run format:check

      - name: Run build
        run: npm run build
```

- [ ] **Step 2: Run full local verification**

Run:

```bash
npm run format && npm test -- --run && npm run lint && npm run format:check && npm run build
```

Expected: All checks pass with exit code 0.

- [ ] **Step 3: Commit CI updates and open Slice 1 PR**

```bash
git add .github/workflows/pr.yml
git commit -m "ci: run vitest browser mode with playwright chromium and processed images"
```

---

## Slice 2: Flujos de Usuario Inside-Out en Navegador Real con `@yabbadabbadev/pepito`

> **Branch:** `alfupe/pepito-slice-2-browser-flows` (base: `alfupe/pepito-slice-1-infra`)  
> **Depends on:** Slice 1  
> **Note for child worktree:** Run `npm ci && node scripts/process-images.js` before running tests.

### Task 2.1: Write `explorer-map.browser.test.tsx` (Initial render, OpenFreeMap network assertions, and 503 resilience)

**Files:**

- Create: `src/tests/flows/explorer-map.browser.test.tsx`

- [ ] **Step 1: Create `src/tests/flows/explorer-map.browser.test.tsx`**

```tsx
import { get } from '@yabbadabbadev/pepito'
import { mount } from '@yabbadabbadev/pepito/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, test } from 'vitest'

import { App } from '../../App'
import { OPENFREEMAP_BASE_STYLE_URL } from '../../pages/ExplorerPage/components/Map/vintageMapStyle'
import rawMetadata from '../../photos-metadata.json'

describe('Explorer map flow', () => {
  test('renders the antique map, brand header without upload link, photo pins, and intercepts the OpenFreeMap style', async () => {
    const screen = await mount(<App />, { path: '/' })

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('link', { name: /subir/i }))
      .not.toBeInTheDocument()

    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveBeenRequested()
    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveBeenIntercepted()
    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    const firstPin = document.getElementById(`pin-${firstPhoto.id}`)
    expect(firstPin).not.toBeNull()
  })

  test('remains interactive when the OpenFreeMap style endpoint responds with 503', async () => {
    const screen = await mount(<App />, {
      path: '/',
      network: [
        http.get(
          OPENFREEMAP_BASE_STYLE_URL,
          () => new HttpResponse(null, { status: 503 }),
        ),
      ],
    })

    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(503)

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
  })
})
```

- [ ] **Step 2: Run the browser test project**

Run:

```bash
npx vitest run --project browser src/tests/flows/explorer-map.browser.test.tsx
```

Expected: PASS in headless Chromium. (If any friction occurs with MapLibre WebGL/Worker, MSW interception of `OPENFREEMAP_BASE_STYLE_URL`, or Pepito matchers, document exact repro details for a `yabbadabbadev/pepito` issue.)

- [ ] **Step 3: Commit**

```bash
git add src/tests/flows/explorer-map.browser.test.tsx
git commit -m "test(browser): add explorer map inside-out flow tests with pepito"
```

---

### Task 2.2: Write `photo-lightbox.browser.test.tsx` (Pin click, Polaroid details, and modal dismissal)

**Files:**

- Create: `src/tests/flows/photo-lightbox.browser.test.tsx`

- [ ] **Step 1: Create `src/tests/flows/photo-lightbox.browser.test.tsx`**

```tsx
import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'

import { App } from '../../App'
import rawMetadata from '../../photos-metadata.json'
import type { PhotoMetadata } from '../../types'

const photos = rawMetadata as PhotoMetadata[]
const annotatedPhoto =
  photos.find((p) => Boolean(p.place && p.comment)) ?? photos[0]

describe('Photo lightbox flow', () => {
  test('opens a native Polaroid dialog when clicking a map pin and closes via button or Escape', async () => {
    const screen = await mount(<App />, { path: '/' })

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    const pin = document.getElementById(`pin-${annotatedPhoto.id}`)
    expect(pin).not.toBeNull()
    await userEvent.click(pin as HTMLElement)

    const dialog = screen.getByRole('dialog')
    await expect.element(dialog).toBeVisible()

    const expectedTitle = annotatedPhoto.place || annotatedPhoto.filename
    await expect
      .element(screen.getByRole('heading', { level: 2, name: expectedTitle }))
      .toBeVisible()

    if (annotatedPhoto.comment) {
      await expect
        .element(screen.getByText(annotatedPhoto.comment))
        .toBeVisible()
    }

    const mapsLink = screen.getByRole('link', { name: 'Ver en Google Maps' })
    await expect.element(mapsLink).toBeVisible()
    await expect
      .element(mapsLink)
      .toHaveAttribute(
        'href',
        `https://www.google.com/maps/search/?api=1&query=${annotatedPhoto.lat},${annotatedPhoto.lon}`,
      )

    // Clicking inside the Polaroid heading must not dismiss the modal
    await userEvent.click(
      screen.getByRole('heading', { level: 2, name: expectedTitle }),
    )
    await expect.element(dialog).toBeVisible()

    // Clicking the close button dismisses the dialog
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await expect.element(dialog).not.toBeVisible()

    // Re-opening and pressing Escape dismisses the native dialog
    await userEvent.click(pin as HTMLElement)
    await expect.element(dialog).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeVisible()
  })
})
```

- [ ] **Step 2: Run the lightbox browser test**

Run:

```bash
npx vitest run --project browser src/tests/flows/photo-lightbox.browser.test.tsx
```

Expected: PASS in headless Chromium. (Note: if a Leaflet pin is overlapped by another marker or outside the initial viewport, use `pin.click()` or pick a guaranteed visible/unobscured pin; keep assertions purely user-facing.)

- [ ] **Step 3: Commit**

```bash
git add src/tests/flows/photo-lightbox.browser.test.tsx
git commit -m "test(browser): add photo lightbox inside-out flow tests with pepito"
```

---

### Task 2.3: Write `flight-mode.browser.test.tsx` (Open dock, step/slider navigation, play/pause, photo pause, close)

**Files:**

- Create: `src/tests/flows/flight-mode.browser.test.tsx`

- [ ] **Step 1: Create `src/tests/flows/flight-mode.browser.test.tsx`**

```tsx
import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'
import { userEvent } from 'vitest/browser'

import { App } from '../../App'
import rawMetadata from '../../photos-metadata.json'
import type { PhotoMetadata } from '../../types'
import {
  buildChronologicalStops,
  buildRouteLegs,
} from '../../utils/routeGeometry'

const photos = rawMetadata as PhotoMetadata[]
const totalLegs = buildRouteLegs(buildChronologicalStops(photos)).length

describe('Flight mode flow', () => {
  test('opens the flight dock, navigates across legs, toggles playback, pauses on photo click, and closes cleanly', async () => {
    const screen = await mount(<App />, { path: '/' })

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

    await expect.element(screen.getByRole('status')).toBeVisible()
    await expect
      .element(screen.getByRole('status'))
      .toHaveTextContent(`1 / ${totalLegs}`)

    const prevBtn = screen.getByRole('button', { name: 'Salto anterior' })
    const nextBtn = screen.getByRole('button', { name: 'Siguiente salto' })
    await expect.element(prevBtn).toBeDisabled()
    await expect.element(nextBtn).toBeEnabled()

    // Step forward and back
    await userEvent.click(nextBtn)
    await expect
      .element(screen.getByRole('status'))
      .toHaveTextContent(`2 / ${totalLegs}`)
    await expect.element(prevBtn).toBeEnabled()

    await userEvent.click(prevBtn)
    await expect
      .element(screen.getByRole('status'))
      .toHaveTextContent(`1 / ${totalLegs}`)

    // Toggle play/pause
    await userEvent.click(
      screen.getByRole('button', { name: 'Reproducir película' }),
    )
    const pauseBtn = screen.getByRole('button', { name: 'Pausar película' })
    await expect.element(pauseBtn).toBeVisible()

    // Clicking a photo pin while playing pauses playback and opens Lightbox
    const firstPin = document.getElementById(`pin-${photos[0].id}`)
    expect(firstPin).not.toBeNull()
    await userEvent.click(firstPin as HTMLElement)
    await expect.element(screen.getByRole('dialog')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await expect
      .element(screen.getByRole('button', { name: 'Reproducir película' }))
      .toBeVisible()

    // Closing flight mode returns to the collapsed button
    await userEvent.click(
      screen.getByRole('button', { name: 'Cerrar modo vuelo' }),
    )
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
  })
})
```

- [ ] **Step 2: Run the flight mode browser test**

Run:

```bash
npx vitest run --project browser src/tests/flows/flight-mode.browser.test.tsx
```

Expected: PASS in headless Chromium.

- [ ] **Step 3: Commit**

```bash
git add src/tests/flows/flight-mode.browser.test.tsx
git commit -m "test(browser): add flight mode inside-out flow tests with pepito"
```

---

### Task 2.4: Write `upload-page.browser.test.tsx` (Direct `/upload` route, placeholder action, navigation back to `/`)

**Files:**

- Create: `src/tests/flows/upload-page.browser.test.tsx`

- [ ] **Step 1: Create `src/tests/flows/upload-page.browser.test.tsx`**

```tsx
import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test, vi } from 'vitest'
import { userEvent } from 'vitest/browser'

import { App } from '../../App'

describe('Upload page flow', () => {
  test('renders placeholder at /upload, triggers alert on click, and navigates back to explorer', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})

    try {
      const screen = await mount(<App />, { path: '/upload' })

      await expect
        .element(
          screen.getByRole('heading', {
            level: 2,
            name: 'Cargar Foto a Vercel',
          }),
        )
        .toBeVisible()

      await userEvent.click(
        screen.getByRole('button', { name: 'Subir Imagen (Simulado)' }),
      )
      expect(alertSpy).toHaveBeenCalledWith('¡Pronto disponible!')

      await userEvent.click(
        screen.getByRole('link', { name: /Volver al Explorador/i }),
      )

      await expect
        .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
        .toBeVisible()
      expect(window.location.pathname).toBe('/')
    } finally {
      alertSpy.mockRestore()
    }
  })
})
```

- [ ] **Step 2: Run full verification across all projects**

Run:

```bash
npm run format && npm test -- --run && npm run lint && npm run format:check && npm run build
```

Expected: All 4 browser flow suites + 5 node suites + 9 legacy suites pass, 0 lint/format/build errors.

- [ ] **Step 3: Commit and open Slice 2 PR**

```bash
git add src/tests/flows/upload-page.browser.test.tsx
git commit -m "test(browser): add upload page inside-out flow tests with pepito"
```

---

## Slice 3: Eliminación de `jsdom` y Tests Redundantes + `AGENTS.md` + Issues en `yabbadabbadev/pepito`

> **Branch:** `alfupe/pepito-slice-3-cleanup-and-docs` (base: `alfupe/pepito-slice-2-browser-flows`)  
> **Depends on:** Slice 2  
> **Note for child worktree:** Run `npm ci && node scripts/process-images.js` before running tests.

### Task 3.1: Remove redundant jsdom test files, `setupTests.ts`, and unused MSW boilerplate

**Files:**

- Delete: `src/pages/__tests__/ExplorerPage.test.tsx`
- Delete: `src/pages/__tests__/ExplorerProvider.test.tsx`
- Delete: `src/pages/__tests__/Header.test.tsx`
- Delete: `src/pages/__tests__/Lightbox.test.tsx`
- Delete: `src/pages/__tests__/Map.test.tsx`
- Delete: `src/pages/__tests__/RouteControls.test.tsx`
- Delete: `src/pages/__tests__/UploadPage.test.tsx`
- Delete: `src/pages/__tests__/useRouteAnimation.test.tsx`
- Delete: `src/pages/__tests__/vintageMapStyle.test.ts`
- Delete: `setupTests.ts`
- Delete: `src/mocks/server.ts`
- Delete: `src/mocks/responses.ts`
- Modify: `src/mocks/handlers.ts`

- [ ] **Step 1: Delete the 9 redundant test files and legacy jsdom/msw-node setup**

Run:

```bash
git rm \
  src/pages/__tests__/ExplorerPage.test.tsx \
  src/pages/__tests__/ExplorerProvider.test.tsx \
  src/pages/__tests__/Header.test.tsx \
  src/pages/__tests__/Lightbox.test.tsx \
  src/pages/__tests__/Map.test.tsx \
  src/pages/__tests__/RouteControls.test.tsx \
  src/pages/__tests__/UploadPage.test.tsx \
  src/pages/__tests__/useRouteAnimation.test.tsx \
  src/pages/__tests__/vintageMapStyle.test.ts \
  setupTests.ts \
  src/mocks/server.ts \
  src/mocks/responses.ts
```

- [ ] **Step 2: Clean `src/mocks/handlers.ts` to keep only the OpenFreeMap handler**

Replace `src/mocks/handlers.ts` with:

```ts
import { http, HttpResponse } from 'msw'

export const handlers = [
  http.get('https://tiles.openfreemap.org/styles/positron', () => {
    return HttpResponse.json({
      version: 8,
      sources: {},
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': '#f8f4f0' },
        },
        {
          id: 'water',
          type: 'fill',
          'source-layer': 'water',
          paint: { 'fill-color': '#a0c8f0' },
        },
      ],
    })
  }),
]
```

- [ ] **Step 3: Commit test and mock cleanup**

```bash
git add src/mocks/handlers.ts
git commit -m "test: remove redundant jsdom unit tests and unused mock boilerplate"
```

---

### Task 3.2: Uninstall `jsdom` & `@testing-library/*` and simplify `vite.config.ts`, `tsconfig.app.json`, and `dependabot.yml`

**Files:**

- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `vite.config.ts`
- Modify: `tsconfig.app.json`
- Modify: `.github/dependabot.yml`

- [ ] **Step 1: Uninstall `jsdom` and `@testing-library/*`**

Run:

```bash
npm uninstall jsdom @testing-library/dom @testing-library/jest-dom @testing-library/react @testing-library/user-event
```

- [ ] **Step 2: Remove `legacy-jsdom` project from `vite.config.ts`**

Remove the third project entry (`name: 'legacy-jsdom'`) from `test.projects` in `vite.config.ts`, leaving only `browser` and `node`.

- [ ] **Step 3: Clean `tsconfig.app.json`**

```diff
-    "types": ["vitest/globals", "vite/client", "@testing-library/jest-dom"]
+    "types": ["vitest/globals", "vite/client"]
   },
-  "include": ["src", "./setupTests.ts", "./setupBrowserTests.ts"]
+  "include": ["src", "./setupBrowserTests.ts"]
```

- [ ] **Step 4: Update `.github/dependabot.yml` testing group**

```diff
       testing:
         patterns:
           - 'vitest'
-          - '@testing-library/*'
-          - 'jsdom'
+          - '@vitest/*'
+          - 'vitest-browser-*'
+          - 'playwright'
+          - '@yabbadabbadev/pepito'
           - 'msw'
```

- [ ] **Step 5: Verify no `jsdom` or `@testing-library` references remain**

Run:

```bash
git grep -iE "jsdom|@testing-library" || true
```

Expected: 0 matches in source/config files (only historical docs in `docs/superpowers/` if any).

- [ ] **Step 6: Commit config & dependency cleanup**

```bash
git add package.json package-lock.json vite.config.ts tsconfig.app.json .github/dependabot.yml
git commit -m "chore(test): remove jsdom and testing-library dependencies"
```

---

### Task 3.3: Update `AGENTS.md` with the Pepito inside-out testing standard

**Files:**

- Modify: `AGENTS.md`

- [ ] **Step 1: Update Section 3 of `AGENTS.md`**

Update the testing and mocking bullets in `AGENTS.md` section `## 3. Calidad, Pruebas y Estructura` to state:

- **Testing inside-out con `@yabbadabbadev/pepito` (Vitest Browser Mode):** Por defecto, toda funcionalidad, flujo de usuario o cambio de UI se prueba en navegador real (Chromium via Vitest Browser Mode) en `src/tests/flows/*.browser.test.tsx`, montando `<App />` completo con `mount()` de `@yabbadabbadev/pepito/react` y sin mockear componentes, hooks, contextos, Leaflet ni `<dialog>`.
- **Cuándo mantener tests unitarios en Node (`--project node`):** Exclusivamente para scripts CLI de Node (`scripts/`, `.agents/skills/`) o funciones utilitarias puras sin reflejo directo en flujos de usuario (p. ej. matemática geodésica en `routeGeometry.ts` o cálculo puro en `mapViewport.ts`).
- **Red y mocking con MSW + Pepito:** Sin peticiones de red reales en tests. Centraliza los handlers por defecto en `src/mocks/handlers.ts` (consumidos por `setupNetwork(handlers)` en `setupBrowserTests.ts`), usa overrides por test en `mount(<App />, { network: [...] })` y verifica el tráfico con los matchers de Pepito (`get`, `post`, `toHaveBeenRequested`, `toHaveBeenIntercepted`, `toHaveRespondedWith`). Tras actualizar `msw`, sincroniza `public/mockServiceWorker.js` con `npx msw init public --save`. En entornos limpios, instala Chromium con `npx playwright install chromium`.

- [ ] **Step 2: Run full deterministic verification**

Run:

```bash
npm run format && npm test -- --run && npm run lint && npm run format:check && npm run build
```

Expected: All 4 browser flow suites + 5 node suites pass with 0 errors, `oxlint` 0 errors, `oxfmt --check` clean, `npm run build` succeeds.

- [ ] **Step 3: Commit `AGENTS.md` updates**

```bash
git add AGENTS.md
git commit -m "docs(agents): standardize inside-out browser testing with pepito"
```

---

### Task 3.4: File improvement/bug issues on `yabbadabbadev/pepito` (from real usage findings)

- [ ] **Step 1: Review friction log collected across Slices 1–3**

Collect every real friction, bug, typing issue, MSW v3 / Vite 8 / Vitest 5 quirk, or missing ergonomic feature observed during Slices 1–3.

- [ ] **Step 2: Open well-structured issues in `yabbadabbadev/pepito`**

For each verified finding, run:

```bash
gh issue create --repo yabbadabbadev/pepito --title "<concise title>" --body "<context, exact versions, reproduction steps, expected vs actual>"
```

Report the list of created issue URLs in the Slice 3 PR description and coordinator summary.
