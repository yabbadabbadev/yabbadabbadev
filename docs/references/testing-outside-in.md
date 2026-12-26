# Reference: Testing Outside-In (Pepito + MSW + Vitest Browser Mode)

Carga este documento cuando escribas o modifiques tests en `src/tests/flows/` o mocks en `src/mocks/`.

## 1. Enfoque Outside-In (`src/tests/flows/*.browser.test.tsx`)

- **Default:** Prueba todo flujo observable por el usuario en navegador real (Chromium vía Vitest Browser Mode) montando `<App />` completo con `mount()` de `@yabbadabbadev/pepito/react`.
- **Sin mocks internos:** Prohibido mockear componentes, hooks, contextos, Leaflet o `<dialog>`.
- **Cobertura en la misma slice:** Toda slice con comportamiento observable debe incluir su test outside-in en esa misma slice (nunca diferirlo ni cubrirlo solo con unitarios).
- **No testear fontanería transversal:** Prohibido testear detalles de implementación de infraestructura salvo en utils deterministas, primitivos de sistema de diseño o scripts/handlers aislados (usa flujos reales de usuario).
- **No propagues anti-patrones preexistentes:** Si un archivo ya contiene `document.querySelector` o selectores CSS internos, límpialos en lugar de copiarlos en tests nuevos.

## 2. Queries y Matchers de Vitest Browser Mode (Anti-patrones)

Localiza elementos como lo hace un usuario o un lector de pantalla usando locators semánticos (`screen.getByRole`, `getByLabelText`, `getByText`, `getByAltText`) y matchers auto-reintentables (`await expect.element(locator)...`):

- **Preferido:**
  - `await expect.element(screen.getByRole('region', { name: 'Map' })).toBeVisible()`
  - `await expect.element(screen.getByRole('img', { name: 'Avión de la ruta' })).not.toBeInTheDocument()`
  - `await expect.element(timerBar).toHaveAttribute('aria-valuetext', expect.stringContaining('(en pausa)'))`
  - Para desambiguar elementos repetidos con el mismo nombre accesible, usa `.nth(i)` o acota el locator al contenedor semántico (`dialog.getByRole(...)`).
  - Cuando un elemento real no sea localizable de forma semántica, añade primero ARIA real en el componente (`role`, `aria-label`, `aria-valuetext`) en lugar de recurrir a clases CSS o `data-testid`.
- **Anti-patrones prohibidos en `src/tests/flows/`:**
  - `document.querySelector(...)` / `document.getElementById(...)` / selectores de clase CSS (`.explorer-map-container`, `.route-plane-stage`, `.lightbox-wrapper`, etc.). _(Única excepción transitoria actual: `clickOnPhotoPin(photoId)` en `src/tests/flows/helpers.ts` mientras los pines compartan el mismo `alt` por lugar.)_
  - `expect.poll(() => document.querySelector(...))` cuando `await expect.element(locator)` ya reintenta de forma nativa.
  - Aserciones sobre clases CSS (`.classList.contains('is-paused')`) o capas decorativas internas (`.route-plane-shadow`, `.route-plane-rotator`) en lugar de estado observable o ARIA.
  - Atributos `data-testid` usados solo para evitar exponer semántica accesible real.

## 3. Helpers Semánticos de UI (`src/tests/flows/helpers.ts`)

- Nunca escribas interacciones `userEvent` crudas inline en los tests (forzado por `oxlint` con `no-restricted-imports`).
- Extrae cada interacción a una función exportada y expresiva en `src/tests/flows/helpers.ts` (p. ej. `clickOnFlightMode()`, `pauseFlightPlayback()`, `selectFlightLeg(index)`, `closeLightbox()`).

## 4. Gotchas de Navegador y React 19

- **Diálogos cerrados:** En aserciones `.not.toBeVisible()` sobre un `<dialog>` cerrado, usa `getByRole('dialog', { includeHidden: true })`.
- **Pointer hover:** Para `onPointerEnter` en React 19, usa `userEvent.hover(...)`.

## 5. Red y Mocking con MSW + Pepito

- **Sin red real:** Centraliza los handlers por defecto en `src/mocks/handlers.ts` (consumidos por `setupNetwork(handlers)` en `setupBrowserTests.ts`).
- **Overrides por test:** Usa `mount(<App />, { network: [http.get(...)] })`.
- **Aserciones de red:** Usa los matchers de `@yabbadabbadev/pepito` (`get`/`post`, `toHaveBeenRequested`, `toHaveBeenIntercepted`, `toHaveRespondedWith`, `toHaveNoUnhandledRequests`).
- **Mantenimiento:** Tras actualizar `msw`, sincroniza `public/mockServiceWorker.js` con `npx msw init public --save`. En entornos limpios, instala Chromium con `npx playwright install chromium`.

## 6. Cuándo Usar Tests Unitarios en Node (`--project node`)

Exclusivamente para:

- Scripts CLI de Node (`scripts/`, `.agents/skills/`).
- Funciones puras o módulos deterministas sin reflejo directo en flujos de usuario (p. ej. `routeGeometry.ts`, `mapViewport.ts`, handlers en `api/`).
