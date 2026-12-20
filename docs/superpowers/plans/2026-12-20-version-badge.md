# Version Badge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the current `package.json` version (`v<version>`, without `+sha`) as a small, subtle parchment badge in the top-right corner across all routes.

**Architecture:** Add a single presentational component `src/app/components/VersionBadge/` that imports `version` directly from `../../../../package.json` and renders a non-interactive corner badge. Mount it once inside `<Router>` in `src/App.tsx` so it appears on `/` and `/upload` while staying underneath the `<dialog>` top layer when `Lightbox` opens.

**Tech Stack:** React 19, TypeScript (strict, `moduleResolution: "bundler"`), Vite 8 + Rolldown, Vitest Browser Mode + `@yabbadabbadev/pepito`, `oxlint`, `oxfmt`.

**Spec:** `docs/superpowers/specs/2026-12-20-version-badge-design.md`

## Global Constraints

- Display format is exactly `v<version>` (from `package.json`), with `title="Versión v<version>"`. No commit SHA (`+sha`), build date, or environment label.
- No feature flag; no changes to `release-please`, `vite.config.ts`, `src/vite-env.d.ts`, or `.oxlintrc.json`.
- Component folder structure: `src/app/components/VersionBadge/` containing `VersionBadge.tsx`, `VersionBadge.css`, and `index.ts`.
- Visual style matches `.leaflet-control-attribution` parchment tokens (`--color-bg-leaflet`, `--color-text-muted`, `--color-border-leaflet`), `10px`, `tabular-nums`, `pointer-events: none`, `user-select: none`, `z-index: 900`, respecting `env(safe-area-inset-top)` and `env(safe-area-inset-right)`.
- All browser flow tests live in `src/tests/flows/*.browser.test.tsx`, mount `<App />` via `@yabbadabbadev/pepito/react`, and keep `userEvent` interactions in `src/tests/flows/helpers.ts`.
- Deterministic verification required: `npm test -- --run`, `npm run lint`, `npm run format:check`, `npm run build`, and real-browser visual QA report (desktop + iPhone, 0 console errors, visible map tiles).

## Review Focus

- Bundle leakage: importing `package.json` must NOT include `devDependencies`, `scripts`, or `dependencies` strings in `dist/assets/*.js` — only the `version` string.
- Pointer pass-through: `pointer-events` must compute to `none` so map pan/zoom works unimpeded beneath the top-right corner.
- Modal top layer: when `Lightbox` opens its native `<dialog>` via `showModal()`, the badge remains underneath the dialog backdrop/frame.
- Narrow mobile viewport (`375px` / `390x844`): badge stays inside safe-area bounds and does not overlap the `Header` logo ("Jump Around").
- Cross-route persistence: badge renders identically on `/` and `/upload` and navigates cleanly without duplicating.

---

### Task 1: Add `VersionBadge` component, mount in `App.tsx`, and verify flow test

**Files:**

- Create: `src/app/components/VersionBadge/VersionBadge.tsx`
- Create: `src/app/components/VersionBadge/VersionBadge.css`
- Create: `src/app/components/VersionBadge/index.ts`
- Modify: `src/App.tsx:70-89`
- Test: `src/tests/flows/version-badge.browser.test.tsx`

**Interfaces:**

- Produces: `export const VersionBadge: React.FC` from `src/app/components/VersionBadge/index.ts` (renders `<span className="version-badge" title={`Versión v${version}`}>v{version}</span>`).
- Consumes: `version` from `../../../../package.json` and existing CSS custom properties in `src/index.css` (`--color-bg-leaflet`, `--color-text-muted`, `--color-border-leaflet`).

- [ ] **Step 1: Write the failing outside-in flow test**

Create `src/tests/flows/version-badge.browser.test.tsx`:

```tsx
import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'

import { version } from '../../../package.json'
import { App } from '../../App'
import { clickOnBackToExplorer, clickOnPhotoPin } from './helpers'

const EXPECTED_LABEL = `v${version}`
const EXPECTED_TITLE = `Versión ${EXPECTED_LABEL}`

describe('Version badge flow', () => {
  test('renders non-interactive version badge in top-right corner on explorer and stays under Lightbox dialog', async () => {
    const screen = await mount(<App />)

    const badge = screen.getByText(EXPECTED_LABEL, { exact: true })
    await expect.element(badge).toBeVisible()
    await expect.element(badge).toHaveAttribute('title', EXPECTED_TITLE)
    expect(badge.element().textContent).not.toContain('+')
    expect(getComputedStyle(badge.element()).pointerEvents).toBe('none')

    const header = screen.getByRole('heading', {
      level: 1,
      name: 'Jump Around',
    })
    const headerRect = header.element().getBoundingClientRect()
    const badgeRect = badge.element().getBoundingClientRect()
    expect(badgeRect.right).toBeLessThanOrEqual(window.innerWidth)
    expect(badgeRect.top).toBeGreaterThanOrEqual(0)
    expect(badgeRect.left).toBeGreaterThan(headerRect.right)

    clickOnPhotoPin('IMG_0919')
    const dialog = screen.getByRole('dialog')
    await expect.element(dialog).toBeVisible()
    expect(Number(getComputedStyle(badge.element()).zIndex)).toBeLessThan(1000)
  })

  test('renders the same version badge on /upload and when navigating back to /', async () => {
    const screen = await mount(<App />, { path: '/upload' })

    const uploadBadge = screen.getByText(EXPECTED_LABEL, { exact: true })
    await expect.element(uploadBadge).toBeVisible()
    await expect.element(uploadBadge).toHaveAttribute('title', EXPECTED_TITLE)

    await clickOnBackToExplorer()

    const explorerBadge = screen.getByText(EXPECTED_LABEL, { exact: true })
    await expect.element(explorerBadge).toBeVisible()
    expect(document.querySelectorAll('.version-badge')).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Run the new browser test to verify it fails**

Run: `npx vitest run --project browser src/tests/flows/version-badge.browser.test.tsx`
Expected: FAIL because the version badge is not rendered.

- [ ] **Step 3: Implement `VersionBadge` and mount it in `src/App.tsx`**

- Create `src/app/components/VersionBadge/VersionBadge.tsx`: import `{ version }` from `'../../../../package.json'` and export `VersionBadge: React.FC` rendering `<span className="version-badge" title={`Versión v${version}`}>v{version}</span>`.
- Create `src/app/components/VersionBadge/VersionBadge.css`: fixed top-right (`top: max(14px, env(safe-area-inset-top))`, `right: max(14px, env(safe-area-inset-right))`, `10px` on `@media (max-width: 640px)`), `z-index: 900`, `pointer-events: none`, `user-select: none`, `background: var(--color-bg-leaflet)`, `color: var(--color-text-muted)`, `border: 1px solid var(--color-border-leaflet)`, `border-radius: 6px`, `backdrop-filter: blur(8px)`, `font-size: 10px`, `line-height: 1.2`, `padding: 2px 6px`, `font-variant-numeric: tabular-nums`.
- Create `src/app/components/VersionBadge/index.ts`: `export * from './VersionBadge'`.
- Modify `src/App.tsx`: import `VersionBadge` from `'./app/components/VersionBadge'` and render `<VersionBadge />` inside `<Router>` alongside `<SentryRoutes>`.

- [ ] **Step 4: Run the new browser test to verify it passes**

Run: `npx vitest run --project browser src/tests/flows/version-badge.browser.test.tsx`
Expected: PASS (2 tests passing).

- [ ] **Step 5: Commit**

```bash
git add src/app/components/VersionBadge src/App.tsx src/tests/flows/version-badge.browser.test.tsx docs/superpowers/specs/2026-12-20-version-badge-design.md docs/superpowers/plans/2026-12-20-version-badge.md
git commit -m "feat: show app version badge in top-right corner"
```

---

### Task 2: Verify full suite, bundle tree-shaking, and real-browser visual QA

**Files:**

- Inspect: `dist/assets/*.js` (generated build output)
- Generate: `visual-tests/2026-12-20-version-badge/index.html` (gitignored via symlink)

**Interfaces:**

- Consumes: built bundle from `npm run build` and live preview server from `npm run preview`.

- [ ] **Step 1: Run full deterministic verification**

Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
Expected: all tests pass, 0 lint warnings/errors, formatting clean, production build succeeds.

- [ ] **Step 2: Verify `package.json` tree-shaking in `dist/`**

Run: `node -e "const fs=require('fs'),p=require('path');const dir='dist/assets';const files=fs.readdirSync(dir).filter(f=>f.endsWith('.js'));const bad=['devDependencies','oxlint','exifreader','react-boilerplate','process-images'];const hits=files.flatMap(f=>{const s=fs.readFileSync(p.join(dir,f),'utf8');return bad.filter(k=>s.includes(k)).map(k=>f+':'+k)});console.log({hits});if(hits.length)process.exit(1)"`
Expected: `{ hits: [] }`, exit code 0. (If any key leaks, switch to Vite `define` or isolate `version` and re-check.)

- [ ] **Step 3: Perform real-browser visual QA (desktop + iPhone) and generate HTML report**

Follow `docs/references/visual-qa.md`:

- Capture before (`master`) vs after (`print-version`) screenshots on desktop (`1280x720`) and iPhone (`390x844` / `375x667`), plus confirm `v0.1.0` visibility, non-overlap with `Header`, 0 console errors, and visible map tiles.
- Generate report via `node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/2026-12-20-version-badge/index.html` and share the `file://` link.
