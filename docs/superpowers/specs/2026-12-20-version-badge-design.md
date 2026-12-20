# Design: Badge de versión en la esquina superior derecha

**Fecha:** 2026-12-20
**Tamaño:** Cambio pequeño (single-slice, sin feature flag)
**Estado:** Aprobado

## Intención y por qué

Mostrar de un vistazo qué versión de la web se está ejecutando en la UI (por ejemplo `v0.1.0`), partiendo directamente de `package.json`, que ya se actualiza automáticamente con `release-please`.

## Objetivos, no objetivos y anti-objetivos

- **Objetivos:**
  - Mostrar `v<version>` en pequeño y discreto en la esquina superior derecha.
  - Visible en las rutas actuales (`/` y `/upload`).
  - Quedar automáticamente por debajo del `<dialog>` nativo de `Lightbox` cuando se abre una foto.
  - Reutilizar los tokens visuales pergamino existentes y respetar `safe-area-inset-top` y `safe-area-inset-right`.
- **No objetivos:**
  - No mostrar commit SHA (`+sha`), fecha de build ni entorno.
  - No añadir enlace, tooltip interactivo ni acción al hacer clic.
  - No añadir feature flag (indicador visual mínimo de diagnóstico, sin riesgo funcional).
  - No tocar `release-please` (ya configurado y operativo en el repo).
- **Anti-objetivos:**
  - No bloquear ni interferir con el arrastre/zoom del mapa (`pointer-events: none`).
  - No colisionar con el logo (`Header`), `RouteControls`, controles de zoom ni atribución de Leaflet en desktop o móvil.
  - No incluir otros campos de `package.json` (`dependencies`, `devDependencies`, `scripts`, etc.) en el bundle de `dist/`.

## Restricciones

- Arquitectura de componentes del repo: `src/app/components/VersionBadge/` con `VersionBadge.tsx`, `VersionBadge.css` e `index.ts`.
- Testing outside-in con `@yabbadabbadev/pepito` en `src/tests/flows/`.
- Verificación obligatoria: `npm test -- --run`, `npm run lint`, `npm run format:check`, `npm run build` y QA visual en navegador real (desktop + iPhone).

## Enfoques considerados

1. **Import directo de `package.json` (`import { version } from '../../../../package.json'`)** _(elegido)_
   - _Pros:_ Solución mínima; cero cambios en `vite.config.ts`, `src/vite-env.d.ts` ni `.oxlintrc.json`.
   - _Contras:_ Depende del tree-shaking de Vite/Rolldown para que solo entre el string de `version` en el bundle (se verifica explícitamente sobre `dist/`).
2. **`define` en `vite.config.ts` (`__APP_VERSION__`)**
   - _Pros:_ Garantiza por construcción que solo entra el string en el bundle.
   - _Contras:_ Añade configuración de build, lectura con `fs`, una global y su declaración de tipos innecesarias para este caso.

## Diseño aprobado

- **Componente:** `src/app/components/VersionBadge/`
  - `VersionBadge.tsx`: importa `version` desde `../../../../package.json` y renderiza un `<span>` con clase `version-badge` y texto `` `v${version}` `` (sin `title` porque `pointer-events: none` impide mostrar tooltips en hover).
  - `VersionBadge.css`:
    - `position: fixed` en `top: max(14px, env(safe-area-inset-top))` y `right: max(14px, env(safe-area-inset-right))` (alineado con `Header.css` tanto en desktop como en móvil).
    - `z-index: 900` (sobre el mapa, por debajo de `Lightbox` y controles prioritarios si hubiera solape).
    - `pointer-events: none; user-select: none;`.
    - Estética pergamino acorde con `.leaflet-control-attribution`: `background: var(--color-bg-leaflet)`, `color: var(--color-text-muted)`, `border: 1px solid var(--color-border-leaflet)`, `border-radius: 6px`, `backdrop-filter: blur(8px)`, `font-size: 10px`, `line-height: 1.2`, `padding: 2px 6px`, `font-variant-numeric: tabular-nums`.
  - `index.ts`: `export * from './VersionBadge'`.
- **Integración:** montar `<VersionBadge />` una sola vez en `src/App.tsx` dentro de `<Router>` (junto a `<SentryRoutes>`), visible tanto en `/` como en `/upload`.
- **Tests:** añadir test de flujo outside-in en `src/tests/flows/` comprobando que el badge muestra `v<version>` en `/` y en `/upload` y que no bloquea las interacciones principales.

## Qué queda abierto para la implementación

- Confirmar en `dist/` tras `npm run build` que ningún otro campo de `package.json` aparece en el bundle.
- Ajuste fino de margen en desktop y móvil (375 px) durante la QA visual en navegador real.
