# Diseño: Auditoría y Refactor Clean Code, Código Autodocumentado y Testing Outside-In (#258)

- **Issue madre:** [#258](https://github.com/yabbadabbadev/yabbadabbadev/issues/258)
- **Issue relacionada absorbida:** [#254](https://github.com/yabbadabbadev/yabbadabbadev/issues/254)
- **Base de referencia:** `master` en `087fc31` (con PR #257 ya mergeada)
- **Fecha:** 2027-01-02

---

## 1. Intención y porqué

La codebase funciona bien y tiene buena cobertura de tests, pero tras varias iteraciones rápidas (`flight-mode`, resiliencia iOS, fallback WebGL2, scripts de QA visual) se han acumulado:

1. **Archivos monolíticos o demasiado densos** (`generate-visual-report.mjs` con 993 líneas, `useRouteAnimation.ts` con 343, `routeGeometry.ts` con 339, `qa-perf-audit.mjs` con 326, `vintageMapStyle.ts` con 244).
2. **Comentarios narrativos que repiten el _qué_** (`flight-mode.browser.test.tsx` con ~23 comentarios paso a paso, `Map.tsx`, `process-images.js`, `photo-lightbox.browser.test.tsx`, `explorer-map.browser.test.tsx`).
3. **Abuso de `// DEC-XXX` en el código** para prosa descriptiva de decisiones normales (`Header.tsx`, `vintageMapStyle.ts`, `client.ts`) en vez de reservarlos para invariantes no obvios que parezcan un bug.
4. **Deuda pendiente de testing outside-in y accesibilidad** listada en #254 (pines sin semántica interactiva ni nombres únicos, último `getElementById` en `helpers.ts:42`, 8 `data-testid` huérfanos en `RouteControls.tsx`, `setTimeout(350)` en `flight-mode.browser.test.tsx`, worker de MSW desactualizado `3.0.10` vs `3.0.13`, regla `.oxlintrc.json` y el check de reintento silencioso `webgl2` pedido por CodeRabbit en #257).

El objetivo es devolver a la codebase una lectura limpia, directa y autodocumentada en slices pequeñas e independientes, con cero regresiones.

---

## 2. Objetivos, no-objetivos y anti-objetivos

### Objetivos

- Aplicar una regla clara y uniforme de comentarios y `// DEC-XXX` en `AGENTS.md` y `DECISIONS.md`.
- Eliminar comentarios narrativos que solo repiten lo que ya dice el código; preferir nombres expresivos y helpers cohesivos.
- Modularizar los archivos más grandes en unidades cohesivas de un solo nivel de abstracción.
- Absorber los ítems técnicos de #254 (accesibilidad de pines, `data-testid` huérfanos en `RouteControls.tsx`, reglas `.oxlintrc.json`, sync de MSW, revisión del `setTimeout(350)` y cabecera obsoleta en docs de `visual-qa-private-viewer`).
- Añadir la aserción de no-reintento `webgl2` tras `online` y `pageshow` en `explorer-map.browser.test.tsx` (nota de CodeRabbit en PR #257).
- Mantener 100% verdes `npm test -- --run`, `npm run lint`, `npm run format:check` y `npm run build` en cada PR.

### No-objetivos

- No cambiar el comportamiento observable de la aplicación (salvo la mejora explícita de accesibilidad de pines y sus nombres únicos coordinada con #254).
- No rediseñar visualmente el mapa, pines, dock de vuelo ni lightbox.
- No introducir nuevas dependencias npm ni cambiar contratos públicos de `scripts/generate-visual-report.mjs` o `scripts/process-images.js`.
- No podar ramas remotas antiguas en `origin` desde PRs de código (tarea manual opcional de #254 que se deja fuera de las slices).
- No re-ejecutar CodeRabbit sobre el commit histórico `706a060` (quedará cubierto indirectamente por la limpieza y revisión de Slice 6).

### Anti-objetivos (qué haría fracasar este refactor aunque compile)

- Sobre-fragmentar módulos pequeños en decenas de archivos triviales de 10 líneas que obliguen a saltar sin necesidad.
- Borrar comentarios de _porqué_ realmente no obvios (workarounds de Vite 8, iOS Safari, `@maplibre/maplibre-gl-leaflet`, WebGL2, race condition de Redis en `cleanupRetiredFlags.ts`, fallback de `<dialog closedby="any">`).
- Introducir mocks internos en `src/tests/flows/`.
- Romper contratos de `Map.css`, `visual-report-artifacts.test.js` o `process-images.test.ts`.
- Dejar un archivo con `// DEC-XXX` huérfano que no exista en `DECISIONS.md` o un cambio visual sin QA HTML.

---

## 3. Decisiones tomadas (nuestras elecciones por delegación del usuario)

1. **Política `// DEC-XXX` — Puntero mínimo en invariantes no obvios (elegida):**
   - **Conservan** comentario `// DEC-XXX` de **1 sola línea** únicamente los puntos donde el código parece un bug o restricción arbitraria sin contexto:
     - `Map.tsx`: `DEC-004` (`setWorkerUrl`), `DEC-007` (`zoomSnap: 0` y `_animatingZoom = false`), `DEC-008` (`setWorkerCount(1)` y cap de `pixelRatio <= 2`).
     - `resilientGlLayer.ts`: `DEC-009` (subclase `SafeMaplibreGL`), `DEC-010` (early return sin `WebGL2RenderingContext` y catch de `GPUInitializationError`).
   - **Se eliminan** del código (la decisión sigue viviendo íntegra en `DECISIONS.md` + historial de git):
     - `Header.tsx`: `DEC-003` (ausencia de enlace `/upload` en cabecera es decisión de producto normal, no parece bug).
     - `resilientGlLayer.ts`: `DEC-005` sobre `requestStyle(true)`.
     - `vintageMapStyle.ts`: `DEC-005` en cabecera del fichero.
     - `client.ts`: bloque de 3 líneas de `DEC-006`.
   - _Alternativas descartadas:_
     - _Cero `// DEC-XXX` en código:_ más minimalista, pero pierde la señal de peligro inline para humanos y agentes en workarounds críticos (iOS OOM, MapLibre worker en Vite 8, `_animatingZoom`).
     - _Mantener todos los 12 guards actuales:_ deja ruido en ficheros cuyo diseño es evidente y fomenta seguir añadiendo prosa `DEC-XXX` por defecto.

2. **Enfoque de particionado — Slices paralelas por fronteras de archivos disjuntos (elegido):**
   - Wave 1 (Slices 1–5) se ejecuta **en paralelo directamente contra `master`** sin PRs apiladas ni conflictos entre ficheros.
   - Wave 2 (Slice 6) arranca tras mergear Slice 1 y Slice 2, porque depende de los pines accesibles y de las reglas `.oxlintrc.json` actualizadas.
   - _Alternativas descartadas:_
     - _Un solo refactor big-bang:_ imposible de revisar con rigor y contrario a #258.
     - _PRs apiladas secuenciales para las 6 slices:_ añade fricción innecesaria de re-apuntado y `merge-async` cuando 5 de 6 slices no comparten ningún archivo.

3. **Accesibilidad de pines (`pinElement.ts`) — Botón nativo con `aria-label` único:**
   - El contenedor de cada pin pasa de `<div>` a `<button type="button">` (reset CSS limpio manteniendo exactamente el mismo aspecto visual y tamaño `[48, 58]`).
   - Se mantiene `img.alt = photo.place || photo.filename` para no romper locators `getByRole('img', ...)` existentes.
   - Se añade `buildPinAriaLabel(photo, occurrence, total)` para generar un `aria-label` **único en las 17 fotos**, incluso cuando `place`, `comment` y `date` coinciden (`IMG_3772` y `IMG_3789`, ambos `"Sri Lanka"` / `"Lion's Rock"` / `2026-10-06`, quedan diferenciados con `(1/2)` y `(2/2)` o equivalente determinista).
   - Se conserva temporalmente `wrapper.id = 'pin-' + photo.id` en Slice 2 para mantener `master` verde hasta que Slice 6 retire `getElementById` de `helpers.ts` (y el `id` solo se mantiene si algún flujo externo lo requiere; si no, Slice 6 lo evalúa y elimina también).
   - **Nota QA:** Por tocar `Map.tsx` y `pinElement.ts`, Slice 2 ejecuta QA visual en navegador real y publica artefacto HTML en la PR (`npm run qa:artifact`).

4. **Reubicación de test unitario de `loadVintageMapStyle`:**
   - El test `falls back to inline parchment style when OpenFreeMap style request times out` en `explorer-map.browser.test.tsx` llama directamente a una función interna con `timeoutMs: 25` en lugar de probar `<App />`. Se traslada a `src/pages/__tests__/vintageMapStyle.test.ts` (proyecto Node), manteniendo `src/tests/flows/` 100% outside-in.

5. **Regla lint `.oxlintrc.json` en Slice 1 + cierre en Slice 6:**
   - En Slice 1 se añade `no-restricted-properties` en el override de `src/tests/flows/**/*.browser.test.{ts,tsx}` (repitiendo la prohibición de `React.*` para no pisarla) prohibiendo `document.querySelector`, `document.querySelectorAll`, `document.getElementById` y `*.classList`.
   - En Slice 6, una vez eliminado `getElementById` de `helpers.ts`, se amplía el `files` glob a `src/tests/flows/**/*.{ts,tsx}` para blindar también los helpers.

---

## 4. Restricciones globales

- Sin cambios de comportamiento no buscados (salvo accesibilidad de pines).
- TS estricto, sin `any`, alias `@/` dentro de `src/`, componentes como funciones flecha con retorno `ReactElement` e imports nombrados de `'react'`.
- `npm test -- --run && npm run lint && npm run format:check && npm run build` debe pasar en cada slice (nunca `npx prettier`).
- Los child worktrees de Orca nacen sin `node_modules/`: ejecutar `npm ci` antes de verificar.
- Nunca mergear a `master` sin aprobación explícita del usuario.

---

## 5. Alcance de cada Slice

| Slice                                          | Wave | Archivos exclusivos                                                                                                                                                                                                                                                                                  | Resumen                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **1. Estándar Clean Code & `DEC-XXX`**         | 1    | `AGENTS.md`, `DECISIONS.md`, `.oxlintrc.json`, `docs/superpowers/specs/2026-12-17-visual-qa-private-viewer-design.md`, `docs/superpowers/plans/2026-12-17-visual-qa-private-viewer-plan.md`                                                                                                          | Redefinir regla de comentarios y `// DEC-XXX`, añadir `no-restricted-properties` en flow tests, marcar docs de `visual-qa-private-viewer` como históricos/obsoletos.                                                                                                                                                                                                                                                                    |
| **2. Capa de Mapa y pines accesibles**         | 1    | `src/pages/ExplorerPage/components/Map/*`                                                                                                                                                                                                                                                            | Extraer helpers expresivos en `Map.tsx`, `resilientGlLayer.ts`, `vintageMapStyle.ts` (tabla declarativa de recolorado); convertir pines en `<button type="button">` con `aria-label` único; limpiar comentarios narrativos y `DEC-XXX` no críticos. **QA visual HTML obligatorio.**                                                                                                                                                     |
| **3. Modo Vuelo, geometría y `RouteControls`** | 1    | `src/hooks/useRouteAnimation.ts`, `src/hooks/routeLayers.ts`, `src/utils/routeGeometry.ts`, `src/pages/ExplorerPage/components/RouteControls/RouteControls.tsx`, `src/pages/__tests__/routeGeometry.test.ts`                                                                                         | Mover `applyOrDeferFitBounds` fuera de la zona de `import`s; extraer pasos cohesivos en `useRouteAnimation.ts`; mejorar legibilidad en `routeGeometry.ts`; eliminar 8 `data-testid` huérfanos en `RouteControls.tsx`.                                                                                                                                                                                                                   |
| **4. Resto de `src/` y `api/_lib/`**           | 1    | `src/pages/ExplorerPage/components/Header/Header.tsx`, `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`, `src/pages/ExplorerPage/components/Lightbox/useFlightModalPause.ts`, `src/services/featureFlags/client.ts`, `src/services/monitoring/sentry.ts`, `api/_lib/cleanupRetiredFlags.ts` | Retirar `DEC-003` (`Header.tsx`) y `DEC-006` (`client.ts`), conservar solo comentarios de _porqué_ real, refinar legibilidad/naming y desacoplar helpers puntuales en `cleanupRetiredFlags.ts` sin sobre-fragmentar.                                                                                                                                                                                                                    |
| **5. Scripts de build y QA**                   | 1    | `scripts/generate-visual-report.mjs`, `scripts/visual-report/*.mjs`, `scripts/qa-perf-audit.mjs`, `scripts/process-images.js`                                                                                                                                                                        | Modularizar `generate-visual-report.mjs` (993 lín.) manteniendo intactos sus exports públicos; separar servidor estático / captura / métricas en `qa-perf-audit.mjs`; limpiar comentarios obvios y pequeñas extracciones en `process-images.js`.                                                                                                                                                                                        |
| **6. Testing Outside-In y MSW**                | 2    | `src/tests/flows/*`, `src/pages/__tests__/vintageMapStyle.test.ts`, `public/mockServiceWorker.js`, `.oxlintrc.json`                                                                                                                                                                                  | Limpiar comentarios narrativos en `flight-mode` y `photo-lightbox`, extraer `withNoUnhandledErrors` en `helpers.ts`, eliminar `getElementById` usando `aria-label` único de pines, ampliar regla lint a `src/tests/flows/**/*.{ts,tsx}`, añadir verificación de llamadas `webgl2` tras `online`/`pageshow`, mover test de timeout de `loadVintageMapStyle` a Node, revisar `setTimeout(350)` y `alert` spy, sincronizar MSW a `3.0.13`. |

---

## 6. Qué queda a criterio del implementador (dentro de cada slice)

- Nombres exactos de helpers internos privados (siempre descriptivos y en inglés, salvo copy visible de UI en español).
- Separación interna de submódulos dentro de `scripts/visual-report/` siempre que `scripts/generate-visual-report.mjs` conserve sus exports (`buildVisualReportHtml`, `updateVisualTestsIndex`, `encodeImageAsDataUri`, `buildInlineAssetsMap`, `buildVisualReportMarkdown`, `sanitizeArtifactName`) y su CLI.
- Si el `setTimeout(350)` en `flight-mode.browser.test.tsx` no tiene alternativa determinista sin timers falsos que rompan Leaflet/rAF, dejarlo documentado con una única línea de _porqué_ en vez de sobre-ingenierizar.
