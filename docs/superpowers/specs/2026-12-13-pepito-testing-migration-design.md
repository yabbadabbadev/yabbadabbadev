# Especificación: Migración del Testing a `@yabbadabbadev/pepito` (Inside-Out en Vitest Browser Mode)

**Fecha:** 2026-12-13  
**Estado:** Pendiente de aprobación  
**Alcance:** Migración completa de la estrategia de testing de la aplicación hacia tests inside-out orientados al usuario en navegador real (Chromium via Vitest Browser Mode + `@yabbadabbadev/pepito`), limpieza de tests unitarios redundantes en `jsdom`, actualización de CI y directrices en `AGENTS.md`, y captura de mejoras/fricciones como issues en `yabbadabbadev/pepito`.

---

## 1. Contexto y Motivación

Actualmente la suite consta de **14 archivos (54 tests)** ejecutándose bajo `environment: 'jsdom'` con `@testing-library/react` y `msw/node`:

- **8 archivos de UI/React (20 tests)** (`ExplorerPage`, `ExplorerProvider`, `Header`, `Lightbox`, `Map`, `RouteControls`, `UploadPage`, `useRouteAnimation`): dependen de mocks extensivos de `leaflet`, `@maplibre/maplibre-gl-leaflet`, `HTMLDialogElement.prototype.{showModal,close}`, `useExplorer`, `requestAnimationFrame` y `vi.useFakeTimers()`. Esto acopla los tests a detalles de implementación y deja puntos ciegos reales (como la carga del Web Worker de MapLibre, renderizado real del mapa o interacción real con `<dialog>`).
- **1 archivo híbrido (`vintageMapStyle.test.ts`, 3 tests):** valida recoloración del estilo y fallback ante HTTP `503` mediante `msw/node`. El comportamiento de red y fallback es observable directamente desde el navegador real al montar `<App />`.
- **2 archivos de matemática pura (16 tests):** `routeGeometry.test.ts` (fórmulas geodésicas, interpolación de arcos, bearing, deduplicación por distancia) y `mapViewport.test.ts` (`computeMinCoverZoom`).
- **3 archivos de scripts Node/CLI (15 tests):** `process-images.test.ts`, `upload-photos-skill.test.js` y `visual-tests-link.test.js` (usan `node:fs`, `os.tmpdir`, `exifreader` y symlinks; no tienen UI ni reflejo en navegador).

`@yabbadabbadev/pepito` (`v0.3.1`, peerDependencies `vitest: ^4 || ^5`, `msw: ^2.15 || ^3`) habilita el enfoque **inside-out en navegador real**: montar `<App />` completo con `mount()` de `@yabbadabbadev/pepito/react`, interceptar tráfico real con MSW Service Worker vía `setupNetwork()`, y verificar la experiencia desde el punto de vista del usuario más el tráfico de red con matchers asíncronos (`toHaveBeenRequested`, `toHaveBeenIntercepted`, `toHaveRespondedWith`, `toHaveNoUnhandledRequests`).

---

## 2. Decisiones de Diseño Aprobadas

1. **Vitest `projects` dual (`browser` + `node`) en `vite.config.ts`:**
   - Un único comando `npm test -- --run` ejecuta ambos proyectos (`vitest --project browser` y `vitest --project node` quedan disponibles para filtrado puntual).
   - **`browser`:** Vitest Browser Mode con `@vitest/browser-playwright` (`chromium`, `headless: true`) y `setupFiles: ['./setupBrowserTests.ts']` que inicializa `setupNetwork(handlers)` de `@yabbadabbadev/pepito`. Incluye `src/tests/flows/**/*.browser.test.tsx`.
   - **`node`:** `environment: 'node'` (sin `jsdom` ni setup DOM/MSW). Incluye únicamente los 5 archivos Node/matemática pura:
     - `src/pages/__tests__/process-images.test.ts`
     - `src/pages/__tests__/upload-photos-skill.test.js`
     - `src/pages/__tests__/visual-tests-link.test.js`
     - `src/pages/__tests__/routeGeometry.test.ts`
     - `src/pages/__tests__/mapViewport.test.ts`
2. **Eliminación total de `jsdom` y tests redundantes:**
   - Se eliminan los 8 archivos de tests de componentes/hooks/providers en `jsdom` y `vintageMapStyle.test.ts`.
   - Se desinstalan `jsdom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/jest-dom` y `@testing-library/user-event`, eliminando también `setupTests.ts`, `src/mocks/server.ts`, `src/mocks/responses.ts` y las entradas obsoletas en `.github/dependabot.yml` y `tsconfig.app.json` (`@testing-library/jest-dom`).
3. **Artefactos visuales y snapshots:**
   - Se mantienen los informes visuales antes/después en `visual-tests/` local (gitignored, generados bajo demanda por `scripts/generate-visual-report.mjs`), sin introducir baselines PNG commiteados ni `toMatchScreenshot()` en esta migración.
4. **Red determinista y assets locales en Chromium real:**
   - `src/mocks/handlers.ts` conserva únicamente el handler de `https://tiles.openfreemap.org/styles/positron` con un estilo vectorial mínimo válido (`sources: {}`) para que MapLibre no realice peticiones externas a tiles `.pbf`, sprites o glyphs.
   - `node scripts/process-images.js` se ejecuta antes de los tests en CI (`.github/workflows/pr.yml`) para que `public/images/` exista y las etiquetas `<img src="/images/...">` carguen sin 404 en Chromium real.
   - El workflow de CI instala Chromium con `npx playwright install chromium` (sin `--with-deps`, aplicando la lección medida en el CI de `pepito`) y cachea `~/.cache/ms-playwright` por versión de Playwright, además de comprobar la sincronización de `public/mockServiceWorker.js` con la versión instalada de `msw`.
5. **Mejora continua sobre `yabbadabbadev/pepito`:**
   - Durante la implementación se registrará cualquier fricción, bug, incompatibilidad (Vite 8 / Vitest 5 / MSW 3 / MapLibre / assets estáticos / tipos / mensajes de error) o carencia ergonómica encontrada en `@yabbadabbadev/pepito`, abriendo las issues correspondientes en `https://github.com/yabbadabbadev/pepito/issues` con contexto completo y pasos reproducibles.

---

## 3. Cobertura de Flujos de Usuario (Inside-Out con Pepito)

Todos los tests de navegador montan `<App />` real con `mount(<App />, ...)` de `@yabbadabbadev/pepito/react`, sin mockear `leaflet`, `@maplibre/maplibre-gl-leaflet`, `HTMLDialogElement` ni `ExplorerProvider`:

### 3.1 `src/tests/flows/explorer-map.browser.test.tsx`

- Carga inicial en `/`:
  - Muestra el título `Jump Around` sin enlace visible a `/upload` (DEC-003) ni contador de fotos.
  - Renderiza el contenedor real del mapa con los pines Polaroid de las fotos de `src/photos-metadata.json` y el botón `Modo vuelo`.
  - Verifica con Pepito que la app solicita e intercepta `GET https://tiles.openfreemap.org/styles/positron` (`toHaveBeenRequested`, `toHaveBeenIntercepted`, `toHaveRespondedWith(200)`).
- Resiliencia ante fallo de estilo de mapa (`503`):
  - Override por test en `mount(<App />, { network: [http.get('https://tiles.openfreemap.org/styles/positron', () => new HttpResponse(null, { status: 503 }))] })`.
  - Verifica `toHaveRespondedWith(503)` y que el mapa, el título y los pines siguen siendo interactuables sin romper la aplicación.

### 3.2 `src/tests/flows/photo-lightbox.browser.test.tsx`

- Al hacer clic en un pin Polaroid real del mapa:
  - Se abre el `<dialog>` nativo (`toBeVisible()`).
  - Muestra la imagen en tamaño display, el lugar (`place`), el comentario (`comment`, cuando existe), la fecha formateada en español, las coordenadas (`Lat`/`Lon`) y el enlace `Ver en Google Maps` apuntando a las coordenadas de la foto.
- Interacción de cierre:
  - Hacer clic dentro del marco Polaroid no cierra el modal.
  - Hacer clic en el botón `Cerrar` cierra el modal.
  - Volver a abrir otro pin y pulsar `Escape` (o clic en el backdrop del `<dialog>`) cierra el modal correctamente.

### 3.3 `src/tests/flows/flight-mode.browser.test.tsx`

- Abrir `Modo vuelo` despliega el dock de vuelo con el contador `1 / N`, etiqueta del primer salto y botón `Salto anterior` deshabilitado.
- Navegación manual:
  - Pulsar `Siguiente salto` avanza el contador a `2 / N` y habilita `Salto anterior`.
  - Mover el slider (`Seleccionar salto de la ruta`) al último salto deshabilita `Siguiente salto`.
  - Pulsar `Salto anterior` retrocede correctamente.
- Reproducción y pausa:
  - Pulsar `Reproducir película` cambia el control a `Pausar película`; pulsar de nuevo vuelve a `Reproducir película`.
  - Al seleccionar un pin de foto mientras está reproduciendo, la reproducción se pausa y se abre el Lightbox.
- Cerrar modo vuelo (`Cerrar modo vuelo`) oculta el dock y vuelve a mostrar el botón `Modo vuelo`.

### 3.4 `src/tests/flows/upload-page.browser.test.tsx`

- Montar `mount(<App />, { path: '/upload' })`:
  - Renderiza el título `Cargar Foto a Vercel`, la descripción y el botón `Subir Imagen (Simulado)`.
  - Al hacer clic en el botón se dispara `window.alert('¡Pronto disponible!')` (espiado con `vi.spyOn(window, 'alert').mockImplementation(() => {})`).
  - Al hacer clic en `← Volver al Explorador` navega a `/` usando el `BrowserRouter` real y muestra `Jump Around` y el mapa.

---

## 4. Actualización de `AGENTS.md`

En la sección **3. Calidad, Pruebas y Estructura** de `AGENTS.md`:

- Sustituir la directriz genérica de tests unitarios/jsdom por el estándar **inside-out en navegador real con `@yabbadabbadev/pepito` + Vitest Browser Mode**:
  - Por defecto, toda nueva funcionalidad o cambio de UI/flujo se prueba montando `<App />` con `mount()` de `@yabbadabbadev/pepito/react` en `src/tests/flows/*.browser.test.tsx`, interactuando como un usuario real y verificando peticiones de red con los matchers de Pepito (`get`, `post`, `toHaveBeenRequested`, `toHaveRespondedWith`, etc.).
  - Evitar tests unitarios de componentes, providers o hooks acoplados a detalles de implementación y evitar mocks de librerías de DOM/UI (`leaflet`, `<dialog>`, contextos).
  - Reservar los tests en el proyecto `node` únicamente para scripts CLI (`scripts/`, `.agents/skills/`) y funciones puras sin reflejo directo en flujos de usuario (p. ej. matemática geodésica o utilidades de cálculo puro).
  - Recordar el prerequisito de Chromium (`npx playwright install chromium`) y la sincronización de `public/mockServiceWorker.js` al actualizar `msw`.

---

## 5. División en Slices (Orquestación en Orca)

Esta feature es multi-slice (3 bloques funcionales) y se ejecutará en Orca siguiendo el flujo `1 slice = 1 subissue = 1 subworktree = 1 PR` (en serie/apilados por dependencias):

1. **Slice 1 — Infraestructura Vitest Browser Mode + `@yabbadabbadev/pepito` + CI**
   - Actualizar `msw` a `^3.0.4`, instalar `@yabbadabbadev/pepito`, `@vitest/browser-playwright`, `playwright`, `vitest-browser-react`.
   - Generar `public/mockServiceWorker.js` (`npx msw init public --save`).
   - Configurar `test.projects` (`browser` + `node` + temporalmente `legacy-jsdom` solo hasta Slice 3, o bien migrar en apilado sobre Slice 1) en `vite.config.ts`, crear `setupBrowserTests.ts`, limpiar `src/mocks/handlers.ts` (sin romper los tests existentes mientras convivan) y actualizar `.github/workflows/pr.yml` con `process-images.js`, caché de Playwright, `npx playwright install chromium` y verificación del service worker.
   - Validar que `npm test -- --run`, `npm run lint`, `npm run format:check` y `npm run build` pasan.

2. **Slice 2 — Suite inside-out de flujos de usuario con Pepito** _(apilada sobre Slice 1)_
   - Implementar las 4 suites en `src/tests/flows/`: `explorer-map.browser.test.tsx`, `photo-lightbox.browser.test.tsx`, `flight-mode.browser.test.tsx` y `upload-page.browser.test.tsx`.
   - Verificar en Chromium headless real que todos los flujos y aserciones de red pasan sin errores de consola ni mocks de UI.
   - Registrar cualquier fricción o bug real detectado en `@yabbadabbadev/pepito`.

3. **Slice 3 — Eliminación de `jsdom` y tests redundantes + `AGENTS.md` + issues en `yabbadabbadev/pepito`** _(apilada sobre Slice 2)_
   - Eliminar los 9 archivos de tests redundantes (`ExplorerPage`, `ExplorerProvider`, `Header`, `Lightbox`, `Map`, `RouteControls`, `UploadPage`, `useRouteAnimation`, `vintageMapStyle`), `setupTests.ts`, `src/mocks/server.ts` y `src/mocks/responses.ts`.
   - Desinstalar `jsdom` y `@testing-library/*`, limpiar `tsconfig.app.json`, `vite.config.ts` (dejar solo `browser` y `node`) y `.github/dependabot.yml`.
   - Actualizar `AGENTS.md` con la nueva guía de testing inside-out con Pepito.
   - Abrir issues en `yabbadabbadev/pepito` para cada fricción/bug/mejora documentada durante las slices 1–3.
   - Verificación determinista completa (`npm test -- --run && npm run lint && npm run format:check && npm run build`).

---

## 6. Criterios de Éxito

- `npm test -- --run` ejecuta en verde las 4 suites inside-out en Chromium real (Vitest Browser Mode + Pepito) y las 5 suites Node/matemática pura, con 0 tests en `jsdom`.
- `jsdom`, `@testing-library/*` y `src/mocks/server.ts` eliminados del proyecto.
- `.github/workflows/pr.yml` preparado para ejecutar Vitest Browser Mode con Playwright Chromium y `public/images/` generados.
- `AGENTS.md` refleja claramente la preferencia por testing inside-out con Pepito.
- Cualquier fricción o defecto real descubierto en `@yabbadabbadev/pepito` queda reportado como issue reproducible en `https://github.com/yabbadabbadev/pepito/issues`.
