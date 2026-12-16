# Reference: Testing Outside-In (Pepito + MSW + Vitest Browser Mode)

Carga este documento cuando escribas o modifiques tests en `src/tests/flows/` o mocks en `src/mocks/`.

## 1. Enfoque Outside-In (`src/tests/flows/*.browser.test.tsx`)

- **Default:** Prueba todo flujo observable por el usuario en navegador real (Chromium vía Vitest Browser Mode) montando `<App />` completo con `mount()` de `@yabbadabbadev/pepito/react`.
- **Sin mocks internos:** Prohibido mockear componentes, hooks, contextos, Leaflet o `<dialog>`.
- **Cobertura en la misma slice:** Toda slice con comportamiento observable debe incluir su test outside-in en esa misma slice (nunca diferirlo ni cubrirlo solo con unitarios).
- **No testear fontanería transversal:** Prohibido testear detalles de implementación de infraestructura (usa flujos reales de usuario).

## 2. Helpers Semánticos de UI (`src/tests/flows/helpers.ts`)

- Nunca escribas interacciones `userEvent` crudas inline en los tests (forzado por `oxlint` con `no-restricted-imports`).
- Extrae cada interacción a una función exportada y expresiva en `src/tests/flows/helpers.ts` (p. ej. `clickOnFlightMode()`, `pauseFlightPlayback()`, `selectFlightLeg(index)`, `closeLightbox()`).

## 3. Gotchas de Navegador y React 19

- **Diálogos cerrados:** En aserciones `.not.toBeVisible()` sobre un `<dialog>` cerrado, usa `getByRole('dialog', { includeHidden: true })`.
- **Pointer hover:** Para `onPointerEnter` en React 19, usa `userEvent.hover(...)`.

## 4. Red y Mocking con MSW + Pepito

- **Sin red real:** Centraliza los handlers por defecto en `src/mocks/handlers.ts` (consumidos por `setupNetwork(handlers)` en `setupBrowserTests.ts`).
- **Overrides por test:** Usa `mount(<App />, { network: [http.get(...)] })`.
- **Aserciones de red:** Usa los matchers de `@yabbadabbadev/pepito` (`get`/`post`, `toHaveBeenRequested`, `toHaveBeenIntercepted`, `toHaveRespondedWith`, `toHaveNoUnhandledRequests`).
- **Mantenimiento:** Tras actualizar `msw`, sincroniza `public/mockServiceWorker.js` con `npx msw init public --save`. En entornos limpios, instala Chromium con `npx playwright install chromium`.

## 5. Cuándo Usar Tests Unitarios en Node (`--project node`)

Exclusivamente para:

- Scripts CLI de Node (`scripts/`, `.agents/skills/`).
- Funciones puras sin reflejo directo en flujos de usuario (p. ej. `routeGeometry.ts`, `mapViewport.ts`, handlers en `api/`).
