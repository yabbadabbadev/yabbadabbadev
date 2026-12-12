# Diseño: "Jump Around", RWD iPhone, Modal Overlay Close, Favicon y Modus Operandi

**Fecha:** 2026-12-11
**Rama / Worktree madre:** `alfupe/chore-rwd-audit-and`

## 1. Contexto y Diagnóstico (Navegador Real iPhone 390x844)

Tras inspeccionar la aplicación en Chrome headless emulando iPhone (`390x844`, `deviceScaleFactor: 3`, `mobile: true`):

1. **Atribución de Leaflet en móvil:** `.leaflet-control-attribution` conserva el fondo blanco semitransparente por defecto de Leaflet (`rgba(255,255,255,0.8)`), rompe la estética oscura editorial y se recorta por el borde derecho en 390px.
2. **Viewport y Safe Areas en iOS:** `index.html` no incluye `viewport-fit=cover`, `body` usa `100vw` / `100svh`, y ni `Header` ni los controles inferiores de Leaflet ni `Lightbox` contemplan `env(safe-area-inset-*)` ni `100dvh`.
3. **Modal (`Lightbox`) en móvil / landscape:** `.lightbox-dialog` tiene `overflow: hidden` sin `max-height`, por lo que en pantallas bajas (iPhone SE `375x667` o apaisado `844x390`) el contenido inferior ("Ver en Google Maps") puede quedar recortado. Además, hacer clic fuera del modal (en el `::backdrop`/overlay) no cierra el `<dialog>`.
4. **Identidad y Metadatos:** `index.html` sigue teniendo `<title>Vite + React + TS</title>` y el favicon `/vite.svg`, y `Header.tsx` muestra `"Alex Fuentes"`.
5. **Documentación de flujo y diseño:** `AGENTS.md` aún no refleja explícitamente el uso de las skills `impeccable` y `design-taste-frontend`, ni el flujo completo `brainstorming -> plan -> issue madre/subissues -> worktree madre y subworktrees en Orca -> comunicación inter-agentes -> QA en navegador real -> cierre de PRs y subworktrees`.

---

## 2. Solución Propuesta por Slices

### Slice 1 — Identidad "Jump Around" y Favicon SVG (Paralela)

- **`index.html`:**
  - Añadir `viewport-fit=cover` en `<meta name="viewport">`.
  - Cambiar `<title>` a `Jump Around`.
  - Cambiar `<link rel="icon">` a `type="image/svg+xml"` apuntando a `/favicon.svg`.
- **`public/favicon.svg` y limpieza:**
  - Crear un favicon SVG minimalista acorde a la paleta editorial oscura (`#0c0d10` de fondo redondeado, `#d4a373` de acento cálido, motivo geométrico de pin/salto).
  - Eliminar `public/vite.svg`.
- **`Header.tsx` y tests:**
  - Cambiar `<h1>Alex Fuentes</h1>` a `<h1>Jump Around</h1>`.
  - Actualizar `Header.test.tsx` y `ExplorerPage.test.tsx` (TDD).

### Slice 2 — Cierre de Modal al hacer clic en el Overlay (Paralela)

- **`Lightbox.tsx`:**
  - Añadir `onClick` al elemento `<dialog>` para detectar clics sobre el propio `<dialog>` / `::backdrop` (fuera de `.lightbox-wrapper`, comprobando tanto `e.target === meta.dialogRef.current` como las coordenadas respecto a `getBoundingClientRect()` de `.lightbox-wrapper` para fiabilidad en todos los navegadores) y llamar a `handleCloseDialog()`.
- **Tests:**
  - Añadir test en `ExplorerPage.test.tsx` (o nuevo `Lightbox.test.tsx`) verificando que hacer clic en el backdrop del `<dialog>` cierra el modal y limpia la foto seleccionada, mientras que hacer clic dentro de `.lightbox-wrapper` no lo cierra.

### Slice 3 — Auditoría y Corrección RWD iPhone / Móvil (Paralela)

- **`src/index.css`:**
  - Usar `width: 100%; height: 100dvh; min-height: 100svh;` en `body` evitando desbordamiento horizontal con `100vw`.
  - Estilizar `.leaflet-control-attribution` en modo oscuro editorial (`background: var(--color-bg-leaflet)`, `color: var(--color-text-muted)`, enlaces en `var(--color-text)`, tipografía compacta, `max-width: calc(100vw - 24px)`, `white-space: normal` / sin recorte en 375px).
  - Respetar `env(safe-area-inset-bottom)` y `env(safe-area-inset-right)` en `.leaflet-bottom` para que los controles de zoom y atribución no choquen con la barra Home de iPhone.
- **`Header.css`:**
  - Añadir `top: max(16px, env(safe-area-inset-top))` y `left: max(16px, env(safe-area-inset-left))` en móvil (`@media (max-width: 640px)`) para respetar la Dynamic Island / notch.
- **`Lightbox.css`:**
  - Añadir `max-height: min(90dvh, 760px); overflow-y: auto; overscroll-behavior: contain;` a `.lightbox-dialog` y ajustar `.lightbox-image-container` / `.lightbox-img` en `@media (max-width: 640px)` y `@media (max-height: 520px)` para que el modal y el botón "Ver en Google Maps" sean siempre accesibles sin recortes.
  - Respetar área táctil mínima (`44x44px`) en `.lightbox-close-btn` en móvil.

### Slice 4 — Modus Operandi, Skills de Diseño y QA en `AGENTS.md` (Paralela o al cierre)

- **`AGENTS.md`:**
  - Añadir sección de **Diseño y UI**: referencia explícita a las skills `impeccable` y `design-taste-frontend` para auditorías visuales y anti-slop.
  - Añadir sección de **Flujo de Trabajo Estándar (Modus Operandi)**:
    1. `brainstorming` -> `writing-plans` (spec y plan mergeados en `master` antes de despachar subworktrees).
    2. Issue madre + subissues en GitHub por cada slice.
    3. Worktree madre en Orca coordinando subworktrees por slice (en paralelo si son independientes, en serie si tienen dependencias), con comunicación activa vía `orca orchestration send/check`.
    4. QA obligatorio en navegador real con Chrome DevTools MCP (o Chrome headless/CDP si el MCP no está disponible en la sesión), cubriendo desktop y viewport móvil (iPhone).
    5. PRs por slice (re-apuntando base si hay PRs apiladas), merge a `master` y cierre/limpieza de subworktrees al cerrarse las PRs.

---

## 3. Estrategia de Ejecución y Verificación

- **Paralelismo:** Las Slices 1, 2, 3 y 4 tocan archivos disjuntos (salvo `ExplorerPage.test.tsx` entre Slice 1 y 2, que se resuelve asignando `Lightbox.test.tsx` a Slice 2), por lo que pueden ejecutarse **en paralelo** en subworktrees de Orca.
- **Verificación Determinista:** `npm test -- --run`, `npm run lint && npm run build` en cada slice y en el worktree madre tras integrar/mergear.
- **QA en navegador real:** Capturas en Chrome emulando iPhone (`390x844` y `375x667`) y Desktop (`1280x800`) verificando 0 errores de consola, atribución oscura legible, modal scrollable y cierre al pulsar fuera del modal.
