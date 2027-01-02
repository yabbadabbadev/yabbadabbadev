# Clean Code Audit, Self-Documenting Code & Outside-In Testing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ejecutar la auditoría y refactorización incremental de #258 (absorbiendo #254 y la nota de CodeRabbit de #257) en 6 slices con archivos disjuntos, código autodocumentado, política mínima de `// DEC-XXX` y tests outside-in blindados.

**Architecture:** Wave 1 despacha 5 slices independientes en paralelo directamente contra `master` (docs/lint, mapa + pines accesibles, modo vuelo + geometría, resto de `src/` + `api/_lib/`, scripts de build/QA). Wave 2 despacha Slice 6 (testing outside-in + MSW sync + endurecimiento final de `.oxlintrc.json`) una vez mergeadas Slice 1 y Slice 2.

**Tech Stack:** React 19, TypeScript 7, Vite 8, Leaflet + `@maplibre/maplibre-gl-leaflet`, MapLibre GL v6, ConfigCat SDK, Vitest Browser Mode + `@yabbadabbadev/pepito` + MSW 3.0.13, `oxlint` 1.100.0 + `oxfmt`, Playwright (QA visual).

**Spec:** `docs/superpowers/specs/2027-01-02-clean-code-audit-design.md`

## Global Constraints

- Base: `master` (`087fc31`), PR #257 ya mergeada; issue madre: `#258` (`[feature-plan]`); issue absorbida: `#254`.
- Cero cambios de comportamiento no buscados (salvo pines accesibles con `<button type="button">` y `aria-label` único).
- `// DEC-XXX`: conservar en 1 sola línea **solo** donde el código parezca un bug sin contexto (`DEC-004`, `DEC-007`, `DEC-008`, `DEC-009`, `DEC-010`); retirar `DEC-003` (`Header.tsx`), `DEC-005` (`vintageMapStyle.ts` y `resilientGlLayer.ts`) y `DEC-006` (`client.ts`) del código manteniendo todo en `DECISIONS.md`.
- TypeScript estricto (sin `any`), alias `@/` en `src/`, componentes como funciones flecha con retorno explícito `ReactElement`, imports nombrados desde `'react'`.
- Child worktrees de Orca nacen sin `node_modules/`: ejecutar siempre `npm ci` antes de tests/build.
- Verificación obligatoria en cada slice: `npm test -- --run && npm run lint && npm run format:check && npm run build` (nunca `npx prettier`).
- PRs siempre en **Draft** inicialmente; **nunca** ejecutar `coderabbit review` en local; **nunca** mergear a `master` sin aprobación explícita del usuario.

## Review Focus

- **Pines duplicados idénticos (`IMG_3772` y `IMG_3789`):** ambos comparten `place: "Sri Lanka"`, `comment: "Lion's Rock"` y `date: "2026-10-06"`; el `aria-label` debe incluir desambiguación determinista para que `getByRole('button', { name })` no devuelva múltiples nodos.
- **Override de `no-restricted-properties` en `.oxlintrc.json`:** en `oxlint`, un `override` reemplaza la regla raíz completa; el bloque para `src/tests/flows/` debe repetir la entrada `{ "object": "React", ... }` o se perdería esa protección.
- **Estilo visual y propagación de click de `<button>` en pines de Leaflet:** `L.marker(...).on('click', ...)` depende de que el click burbujee desde `<button>` y los estilos por defecto de `<button>` (border/padding/background) no alteren el encuadre `[48, 58]` ni el aspecto de la Polaroid (requiere QA visual HTML en Slice 2).
- **Exports públicos de `scripts/generate-visual-report.mjs`:** `src/pages/__tests__/visual-report-artifacts.test.js` y `scripts/publish-visual-artifact.mjs` importan funciones nombradas concretas; modularizar no debe romper ninguna firma ni la ejecución CLI directa.
- **No-reintento silencioso de `webgl2` tras `online`/`pageshow`:** contar llamadas `'webgl2'` a `HTMLCanvasElement.prototype.getContext` antes y después de disparar `online` y `pageshow` en `explorer-map.browser.test.tsx` (nota de CodeRabbit en #257) y comprobar que no incrementan.

---

### Slice 1 (Wave 1): Estándar Clean Code, `DEC-XXX` y reglas lint

**Files:**

- Modify: `AGENTS.md` (§2 Decision Guards)
- Modify: `DECISIONS.md` (cabecera con regla para agentes)
- Modify: `.oxlintrc.json` (override de `src/tests/flows/**/*.browser.test.{ts,tsx}`)
- Modify: `docs/superpowers/specs/2026-12-17-visual-qa-private-viewer-design.md` (nota histórica al inicio)
- Modify: `docs/superpowers/plans/2026-12-17-visual-qa-private-viewer-plan.md` (nota histórica al inicio)

**Interfaces:**

- Produces: Regla oficial de comentarios/`// DEC-XXX` y regla `no-restricted-properties` en `src/tests/flows/**/*.browser.test.{ts,tsx}` consumidas por Slices 2–6.

- [ ] **Step 1: Instalar dependencias en el subworktree**
  - Run: `npm ci`
  - Expected: exit 0.

- [ ] **Step 2: Actualizar `AGENTS.md` §2 y cabecera de `DECISIONS.md`**
  - Documentar la política acordada: comentarios **solo** para el _porqué_ no obvio (bugs de terceros, invariantes raros), nunca narración del _qué_.
  - `// DEC-XXX` en código solo como puntero breve de 1 línea cuando sin contexto el código parezca erróneo; la justificación extensa vive en `DECISIONS.md` e historial de git.

- [ ] **Step 3: Endurecer `.oxlintrc.json` para flow tests**
  - En el override de `src/tests/flows/**/*.browser.test.{ts,tsx}`, añadir `no-restricted-properties` con:
    - `{ "object": "React", ... }` (repetido de la raíz)
    - `{ "object": "document", "property": "querySelector", ... }`
    - `{ "object": "document", "property": "querySelectorAll", ... }`
    - `{ "object": "document", "property": "getElementById", ... }`
    - `{ "property": "classList", ... }`
  - Comprobar que `npm run lint` sigue pasando (no afecta aún a `helpers.ts`).

- [ ] **Step 4: Marcar docs de `visual-qa-private-viewer` como históricos (ítem de #254)**
  - Añadir un aviso breve al inicio de `docs/superpowers/specs/2026-12-17-visual-qa-private-viewer-design.md` y `docs/superpowers/plans/2026-12-17-visual-qa-private-viewer-plan.md` indicando que fueron sustituidos por GitHub PR Artifacts (#241/#243).

- [ ] **Step 5: Verificar y abrir PR Draft**
  - Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
  - Expected: todo en verde (0 warnings).
  - Commit y PR en Draft vinculada a la subissue de Slice 1 y a `#258`.

---

### Slice 2 (Wave 1): Capa de Mapa y pines accesibles

**Files:**

- Modify: `src/pages/ExplorerPage/components/Map/Map.tsx`
- Modify: `src/pages/ExplorerPage/components/Map/Map.css`
- Modify: `src/pages/ExplorerPage/components/Map/resilientGlLayer.ts`
- Modify: `src/pages/ExplorerPage/components/Map/vintageMapStyle.ts`
- Modify: `src/pages/ExplorerPage/components/Map/pinElement.ts`
- Create: `src/pages/__tests__/pinElement.test.ts`

**Interfaces:**

- Produces:
  - `buildPinAriaLabel(photo: PhotoMetadata, occurrence?: number, total?: number): string` (exportada desde `pinElement.ts`) — garantiza un nombre accesible único para las 17 fotos, diferenciando `IMG_3772` y `IMG_3789` (`occurrence`/`total`).
  - `buildPinElement(photo: PhotoMetadata, index: number, ariaLabel?: string): HTMLButtonElement` — botón nativo con `type="button"`, `aria-label`, `img.alt = photo.place || photo.filename` preservado, y `id = "pin-" + photo.id` preservado temporalmente hasta Slice 6.
  - `supportsWebGL2(): boolean` en `resilientGlLayer.ts`.
  - Exports existentes preservados: `mountResilientMapLibreLayer`, `OPENFREEMAP_BASE_STYLE_URL`, `DEFAULT_STYLE_TIMEOUT_MS`, `VINTAGE_FALLBACK_STYLE`, `isVintageFallbackStyle`, `applyVintageThemeToStyle`, `loadVintageMapStyle`.

- [ ] **Step 1: Instalar dependencias**
  - Run: `npm ci`

- [ ] **Step 2: Refactorizar `vintageMapStyle.ts`**
  - Sustituir las 5 funciones repetitivas (`isWaterLayer`, `isParkLayer`, `isLandLayer`, `isBoundaryLayer`, `isTransportationLayer`) y la cadena de `if` en `recolorLayer` por una tabla declarativa de reglas (`LayerRule[]` con `sourceLayers`, `idKeywords`, `apply`) o helper `matchesLayer(layer, rule)`.
  - Eliminar `// DEC-005` de la cabecera y el comentario `// Ignore quota...` trivial (dejar `catch` limpio o función con nombre `safelyWriteCache`).

- [ ] **Step 3: Refactorizar `resilientGlLayer.ts`**
  - Extraer `supportsWebGL2(): boolean` y `detachPendingLayer(map, layer)` / `cancelPendingTransitionFrame(instance)` para que `SafeMaplibreGL` y `mountResilientMapLibreLayer` se lean de arriba abajo.
  - Conservar solo los punteros de 1 línea `// DEC-009` y `// DEC-010` (dos líneas en total donde el comportamiento parecería un bug). Eliminar `// DEC-005` sobre `requestStyle(true)`.

- [ ] **Step 4: Refactorizar `pinElement.ts` y `Map.css`**
  - Exportar `buildPinAriaLabel(photo, occurrence, total)` y `buildPinAriaLabels(photos: PhotoMetadata[]): Map<string, string>` (o calcular en `Map.tsx` y pasar el label).
  - Formato claro: base `photo.place` (+ `: ${photo.comment}` si existe); si dos o más fotos comparten exactamente esa base, añadir ` (${occurrence}/${total})`, prefijado con `Ver foto de `.
  - Cambiar el elemento raíz de `div` a `button` con `type="button"` y `aria-label`. En `Map.css`, añadir reset mínimo a `.pin-wrapper` (`appearance: none; border: 0; padding: 0; background: transparent; font: inherit; color: inherit; cursor: pointer;`) y estado `:focus-visible` nítido coherente con la paleta pergamino/dorada.

- [ ] **Step 5: Refactorizar `Map.tsx`**
  - Extraer helpers cohesivos locales (fuera del componente): `createLeafletMap`, `attachResizeObserver`, `addPhotoMarkers` y `fitInitialBounds`.
  - Mantener intactos los punteros de 1 línea `// DEC-004`, `// DEC-007` (x2) y `// DEC-008` (x2). Eliminar comentarios narrativos (`// Setup Leaflet Map`, `// Center map on selected photo`).

- [ ] **Step 6: Añadir test unitario para unicidad de `buildPinAriaLabels` (`src/pages/__tests__/pinElement.test.ts`)**
  - Verificar que las 17 fotos reales de `src/photos-metadata.json` producen 17 labels distintos no vacíos (incluyendo `IMG_3772` y `IMG_3789`).

- [ ] **Step 7: Verificación determinista + QA visual HTML obligatorio**
  - Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
  - Capturar antes (`master`) vs después (rama PR) desktop + iPhone, verificar 0 errores de consola y pines visualmente idénticos, abrir PR Draft y publicar el informe con `npm run qa:artifact -- --pr <num> --config visual-tests/<slug>/report.json`.

---

### Slice 3 (Wave 1): Modo Vuelo, geometría y `RouteControls`

**Files:**

- Modify: `src/hooks/useRouteAnimation.ts`
- Modify: `src/hooks/routeLayers.ts` (solo si hace falta limpieza de comentarios/helpers)
- Modify: `src/utils/routeGeometry.ts`
- Modify: `src/pages/ExplorerPage/components/RouteControls/RouteControls.tsx`
- Modify: `src/pages/__tests__/routeGeometry.test.ts` (solo si cambia algún helper exportado; idealmente mantener API pública intacta)

**Interfaces:**

- Produces: Mismas firmas públicas en `useRouteAnimation`, `routeGeometry.ts` y `RouteControls`.

- [ ] **Step 1: Instalar dependencias**
  - Run: `npm ci`

- [ ] **Step 2: Refactorizar `useRouteAnimation.ts`**
  - Mover `applyOrDeferFitBounds` y constantes `OVERVIEW_FIT_PADDING*` **fuera** de la zona entre `import`s (hoy líneas 9–29 rompen el bloque de imports).
  - Extraer funciones puras/helpers claros fuera del hook: `prefersReducedMotion()`, `animateInitialStop(...)`, `animateRouteLeg(...)` y `renderReducedMotionLeg(...)` para que el `useEffect` principal sea un orquestador legible de un solo nivel de abstracción.
  - Extraer helper `scheduleArrivalTransition(...)` para eliminar la lógica duplicada del `landingTimerRef` entre el stop inicial y el fin de cada tramo.

- [ ] **Step 3: Revisar cohesión y naming en `routeGeometry.ts`**
  - Agrupar constantes por dominio (micro/short/long hop) y extraer `computeMicroHopProfile` / `computeShortHopProfile` / `computeLongHopProfile` o helpers equivalentes si aclaran `computeFlightZoomProfile`.
  - Eliminar comentarios que repitan la fórmula; conservar solo el porqué estético de desviar el arco al norte si aporta valor (o expresarlo con un nombre tipo `biasArcNorth`).

- [ ] **Step 4: Limpiar `RouteControls.tsx` (ítem de #254)**
  - Eliminar los 8 `data-testid` huérfanos verificados sin referencias en el repo (`route-open-btn`, `flight-dock`, `route-leg-badge`, `route-close-btn`, `route-prev-btn`, `route-play-btn`, `route-next-btn`, `route-leg-slider`).
  - Confirmar que todos los controles siguen teniendo `role` / `aria-label` intactos y que los tests de `flight-mode.browser.test.tsx` siguen pasando.

- [ ] **Step 5: Verificar y abrir PR Draft**
  - Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
  - Commit y PR en Draft vinculada a la subissue de Slice 3 y `#258`.

---

### Slice 4 (Wave 1): Resto de `src/` y `api/_lib/`

**Files:**

- Modify: `src/pages/ExplorerPage/components/Header/Header.tsx`
- Modify: `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`
- Modify: `src/pages/ExplorerPage/components/Lightbox/useFlightModalPause.ts`
- Modify: `src/services/featureFlags/client.ts`
- Modify: `src/services/monitoring/sentry.ts`
- Modify: `api/_lib/cleanupRetiredFlags.ts`

- [ ] **Step 1: Instalar dependencias**
  - Run: `npm ci`

- [ ] **Step 2: Limpiar `Header.tsx`, `client.ts` y `sentry.ts`**
  - Retirar `// DEC-003` en `Header.tsx` y el bloque `// DEC-006` en `client.ts` (siguen documentados en `DECISIONS.md`).
  - Revisar `sentry.ts` y `Lightbox.tsx`/`useFlightModalPause.ts`: mantener el comentario real de _porqué_ en `Lightbox.tsx:96` (fallback de `<dialog closedby="any">` en Safari) y `sentry.ts:26` (o expresarlo con constante nombrada `LOCAL_TRACE_SAMPLE_RATE = 1` / `PROD_TRACE_SAMPLE_RATE = 0.1`).

- [ ] **Step 3: Mejorar legibilidad y cohesión en `api/_lib/cleanupRetiredFlags.ts`**
  - Extraer `evaluateCandidate(setting, context)` (devuelve `{ status: 'skip', reason } | { status: 'ready', observedLastSeen }`) y `recheckBeforeDelete(...)` para reducir anidación y facilitar lectura secuencial.
  - Conservar el comentario de _porqué_ sobre el re-check de Redis antes de borrar en ConfigCat (carrera real) y el JSDoc de `parseRetiredAtFromHint` (UTC end of day garantiza cooldown completo).

- [ ] **Step 4: Verificar y abrir PR Draft**
  - Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
  - Commit y PR en Draft vinculada a la subissue de Slice 4 y `#258`.

---

### Slice 5 (Wave 1): Scripts de build y QA

**Files:**

- Modify: `scripts/generate-visual-report.mjs`
- Create: `scripts/visual-report/assets.mjs` (MIME types, `encodeImageAsDataUri`, `buildInlineAssetsMap`, `buildAssetMap`)
- Create: `scripts/visual-report/htmlTemplate.mjs` (escape, `renderComparisonSection`, `renderVideoSection`, `buildVisualReportHtml`)
- Create: `scripts/visual-report/markdownReport.mjs` (`buildVisualReportMarkdown`, `sanitizeArtifactName`)
- Create: `scripts/visual-report/indexPage.mjs` (`updateVisualTestsIndex`)
- Modify: `scripts/qa-perf-audit.mjs`
- Modify: `scripts/process-images.js`

**Interfaces:**

- Produces: `scripts/generate-visual-report.mjs` re-exporta intactas `buildVisualReportHtml`, `updateVisualTestsIndex`, `encodeImageAsDataUri`, `buildInlineAssetsMap`, `buildVisualReportMarkdown`, `sanitizeArtifactName` y mantiene su entrypoint CLI (`process.argv[1]`). `scripts/process-images.js` mantiene `mergeAnnotation` y `parseMetadata`.

- [ ] **Step 1: Instalar dependencias**
  - Run: `npm ci`

- [ ] **Step 2: Modularizar `scripts/generate-visual-report.mjs` (993 lín.)**
  - Extraer los 4 submódulos en `scripts/visual-report/` preservando exactamente comportamiento, markup y firmas exportadas.
  - Dejar `scripts/generate-visual-report.mjs` como entrypoint fino de CLI + re-exports.
  - Eliminar comentarios narrativos (`// Ensure output directories exist`, `// Skip non-report directories`, etc.).

- [ ] **Step 3: Limpiar `scripts/qa-perf-audit.mjs` y `scripts/process-images.js`**
  - En `qa-perf-audit.mjs`, extraer `summarizeMetrics(requests, domMetrics)` y `resolveStaticFile(resolvedRoot, decodedPath)` / `sendAsset(...)` para separar servidor estático, instrumentación Playwright y agregación de métricas.
  - En `process-images.js`, extraer `processPhotoFile(file, annotations)` y `extractExifDate(dateTag)` y eliminar comentarios narrativos redundantes.

- [ ] **Step 4: Verificar y abrir PR Draft**
  - Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
  - Expected: `visual-report-artifacts.test.js` y `process-images.test.ts` en verde sin modificar los tests.
  - Commit y PR en Draft vinculada a la subissue de Slice 5 y `#258`.

---

### Slice 6 (Wave 2 — tras mergear Slice 1 y Slice 2): Testing Outside-In y MSW

**Files:**

- Modify: `src/tests/flows/helpers.ts`
- Modify: `src/tests/flows/explorer-map.browser.test.tsx`
- Modify: `src/tests/flows/flight-mode.browser.test.tsx`
- Modify: `src/tests/flows/photo-lightbox.browser.test.tsx`
- Modify: `src/tests/flows/upload-page.browser.test.tsx`
- Create: `src/pages/__tests__/vintageMapStyle.test.ts`
- Modify: `public/mockServiceWorker.js` (`npx msw init public --save`)
- Modify: `.oxlintrc.json` (ampliar `files` de la regla a `src/tests/flows/**/*.{ts,tsx}`)
- Modify (opcional si ya nadie usa `id="pin-..."`): `src/pages/ExplorerPage/components/Map/pinElement.ts`

**Interfaces:**

- Consumes: `buildPinAriaLabels` y botones `<button type="button">` de Slice 2; `no-restricted-properties` de Slice 1.
- Produces: Helpers `withNoUnhandledErrors(run)` y `clickOnPhotoPin(photoId)` puramente semántico (cero `document.getElementById`).

- [ ] **Step 1: Instalar dependencias**
  - Run: `npm ci`

- [ ] **Step 2: Sincronizar worker de MSW (ítem de #254)**
  - Run: `npx msw init public --save`
  - Verificar que `public/mockServiceWorker.js` coincide con la versión de `package.json` (`3.0.13`).

- [ ] **Step 3: Actualizar `src/tests/flows/helpers.ts`**
  - Precomputar `pinLabelsById = buildPinAriaLabels(rawMetadata as PhotoMetadata[])` y reescribir `clickOnPhotoPin(photoId)` como `async (photoId: string): Promise<void>` usando `await userEvent.click(page.getByRole('button', { name: label, exact: true }))`.
  - Eliminar `document.getElementById` definitivamente.
  - Añadir helper reutilizable `withNoUnhandledErrors(fn: () => Promise<void>): Promise<void>` que captura `error` y `unhandledrejection`, limpia listeners en `finally` y aserta `expect(errors).toEqual([])`.

- [ ] **Step 4: Reubicar test unitario de `loadVintageMapStyle`**
  - Mover `falls back to inline parchment style when OpenFreeMap style request times out` desde `explorer-map.browser.test.tsx` a `src/pages/__tests__/vintageMapStyle.test.ts` (usando mock/stub de `fetch` o `AbortSignal` determinista en Node sin `<App />`).

- [ ] **Step 5: Refactorizar `explorer-map.browser.test.tsx`**
  - Usar `withNoUnhandledErrors` en los tests que repetían listeners manuales (`unmount in same frame`, `viewport smaller than padding`, `WebGL2 context creation fails`, `WebGL2RenderingContext unavailable`).
  - **Nota de CodeRabbit en PR #257:** en `falls back silently to the parchment map when WebGL2 context creation fails`, contar cuántas veces se llama `HTMLCanvasElement.prototype.getContext` con `'webgl2'`, registrar el conteo tras montar y asertar que **no aumenta** después de disparar `online` y `pageshow`.
  - Recortar comentarios largos redundantes conservando solo el _porqué_ no obvio de `rAF #1/#2` y el encuadre horizontal.

- [ ] **Step 6: Limpiar `flight-mode.browser.test.tsx`, `photo-lightbox.browser.test.tsx` y `upload-page.browser.test.tsx`**
  - Eliminar los ~23 comentarios narrativos de `flight-mode.browser.test.tsx` y los 3 de `photo-lightbox.browser.test.tsx`.
  - Revisar `window.setTimeout(resolve, 350)` en `flight-mode.browser.test.tsx:179`: si no hay forma limpia y determinista sin falsear timers de Leaflet/rAF, dejarlo con un comentario de 1 línea explicando por qué se observa la ventana real de 350 ms en pausa.
  - Revisar `vi.spyOn(window, 'alert')` en `upload-page.browser.test.tsx:10`: se mantiene como frontera externa del navegador (`window.alert` bloquea headless Chromium si no se intercepta), limpiando boilerplate si procede.
  - Actualizar llamadas a `await clickOnPhotoPin(...)` ahora que es `async`.

- [ ] **Step 7: Blindar `.oxlintrc.json` también para `helpers.ts`**
  - Cambiar el override `src/tests/flows/**/*.browser.test.{ts,tsx}` a `src/tests/flows/**/*.{ts,tsx}` para que `document.getElementById`/`querySelector`/`classList` también queden prohibidos en `helpers.ts`.

- [ ] **Step 8: Verificar y abrir PR Draft**
  - Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
  - Commit y PR en Draft vinculada a la subissue de Slice 6, `#258` y `Fixes #254`.

---

## Self-Review

- **Cobertura de spec:**
  - Política `// DEC-XXX` y comentarios → Slice 1 (docs/lint), Slice 2 (mapa), Slice 4 (`Header`, `client`, `sentry`).
  - Archivos grandes de #258 (`generate-visual-report.mjs`, `useRouteAnimation.ts`, `routeGeometry.ts`, `qa-perf-audit.mjs`, `vintageMapStyle.ts`, `flight-mode`, `explorer-map`, `RouteControls`, `Map`, `resilientGlLayer`, `cleanupRetiredFlags`, `process-images`) → todos cubiertos en Slices 2–6.
  - Ítems de #254 (`pinElement.ts` + `getElementById`, 8 `data-testid`, `setTimeout(350)`, `.oxlintrc.json`, sync MSW, docs `visual-qa-private-viewer`) → todos cubiertos en Slices 1, 2, 3 y 6. (Poda de ramas remotas en `origin` y review histórica `706a060` explícitamente fuera de alcance en el spec.)
  - Comentario CodeRabbit #257 (conteo de llamadas `'webgl2'` tras `online`/`pageshow`) → Slice 6 Step 5.
- **Consistencia de tipos/firmas:** `buildPinAriaLabels(photos: PhotoMetadata[]): Map<string, string>` se produce en Slice 2 y se consume en Slice 6; `clickOnPhotoPin(photoId)` pasa a `Promise<void>` en Slice 6 y todos sus llamadores en `src/tests/flows/` viven en Slice 6.
- **Fronteras disjuntas en Wave 1:** Slices 1, 2, 3, 4 y 5 no comparten ni un solo archivo.
