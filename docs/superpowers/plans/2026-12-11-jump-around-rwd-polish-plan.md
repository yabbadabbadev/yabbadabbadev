# "Jump Around", RWD iPhone, Modal Overlay Close, Favicon y Modus Operandi — Plan de Implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Renombrar la web a "Jump Around" con favicon SVG propio, permitir cerrar el modal al pulsar fuera (overlay), corregir el RWD en iPhone (atribución oscura, safe areas, altura/scroll del modal), y documentar en `AGENTS.md` las skills de diseño y el modus operandi con Orca + QA en navegador real.

**Architecture:** Cuatro slices independientes con archivos disjuntos para ejecución paralela en subworktrees de Orca: (1) Identidad y favicon, (2) Cierre de modal en backdrop + test unitario propio, (3) RWD móvil / iPhone en CSS y viewport, (4) Documentación de skills y flujo en `AGENTS.md`.

```mermaid
graph TD
    M[Worktree Madre + Spec/Plan en master] --> S1[Slice 1: Jump Around + Favicon]
    M --> S2[Slice 2: Modal Backdrop Close]
    M --> S3[Slice 3: RWD iPhone & Dark Attribution]
    M --> S4[Slice 4: AGENTS.md Modus Operandi]
    S1 --> QA[QA en Navegador Real + Merge PRs]
    S2 --> QA
    S3 --> QA
    S4 --> QA
```

**Tech Stack:** React 19, TypeScript, Vite 8, Leaflet + MapLibre GL, Vitest + Testing Library, Chrome DevTools / CDP.

---

### Slice 1: Identidad "Jump Around" y Favicon SVG

**Files:**

- Modify: [index.html](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/index.html)
- Create: `public/favicon.svg`
- Delete: `public/vite.svg`
- Modify: [Header.tsx](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/pages/ExplorerPage/components/Header/Header.tsx)
- Modify: [Header.test.tsx](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/pages/__tests__/Header.test.tsx)
- Modify: [ExplorerPage.test.tsx](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/pages/__tests__/ExplorerPage.test.tsx)

- [ ] **Step 1: Actualizar tests (TDD Red)**

En `src/pages/__tests__/Header.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { expect, describe, it } from 'vitest'

import { Header } from '../ExplorerPage/components/Header/Header'

describe('Header Component', () => {
  it('renders only the Jump Around heading without upload link or photo count', () => {
    render(<Header />)

    expect(
      screen.getByRole('heading', { name: 'Jump Around', level: 1 }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: 'Cargar Foto' }),
    ).not.toBeInTheDocument()
    expect(screen.queryByText(/fotos capturadas/i)).not.toBeInTheDocument()
  })
})
```

En `src/pages/__tests__/ExplorerPage.test.tsx`, actualizar la aserción del heading:

```tsx
// Check Header rendering
expect(
  screen.getByRole('heading', { name: 'Jump Around', level: 1 }),
).toBeInTheDocument()
```

- [ ] **Step 2: Ejecutar tests y confirmar fallo**

Run: `npm test -- --run src/pages/__tests__/Header.test.tsx src/pages/__tests__/ExplorerPage.test.tsx`
Expected: FAIL porque `Header` aún renderiza `Alex Fuentes`.

- [ ] **Step 3: Actualizar `Header.tsx`, `index.html` y crear `public/favicon.svg`**

`src/pages/ExplorerPage/components/Header/Header.tsx`:

```tsx
import type React from 'react'

import './Header.css'

export const Header: React.FC = () => {
  return (
    <header className="explorer-header">
      <h1>Jump Around</h1>
    </header>
  )
}
```

`index.html`:

```html
<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, viewport-fit=cover"
    />
    <title>Jump Around</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

`public/favicon.svg`:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="16" fill="#0c0d10" />
  <rect x="2" y="2" width="60" height="60" rx="14" stroke="#d4a373" stroke-opacity="0.35" stroke-width="2" />
  <path d="M32 52c8.5-9.5 15-17.8 15-26a15 15 0 1 0-30 0c0 8.2 6.5 16.5 15 26Z" fill="#14161b" stroke="#d4a373" stroke-width="2.5" stroke-linejoin="round" />
  <circle cx="32" cy="18" r="3.5" fill="#eceef2" />
  <path d="M24 27l5-3 3 3 5-5M29 24l-2 7m5-4l4 5" stroke="#d4a373" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>
```

Eliminar `public/vite.svg`.

- [ ] **Step 4: Verificar tests, lint y build**

Run: `npm test -- --run && npm run lint && npm run build`
Expected: PASS en todos los tests, 0 errores de lint/build.

- [ ] **Step 5: Commit y PR**

```bash
git add -A
git commit -m "feat: rebrand to Jump Around and add custom SVG favicon"
```

---

### Slice 2: Cerrar Modal al hacer clic en el Overlay (`::backdrop`)

**Files:**

- Create: `src/pages/__tests__/Lightbox.test.tsx`
- Modify: [Lightbox.tsx](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx)

- [ ] **Step 1: Escribir test que falla en `src/pages/__tests__/Lightbox.test.tsx` (TDD Red)**

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PhotoMetadata } from '../../types'
import { useExplorer } from '../ExplorerPage/components/ExplorerProvider'
import { Lightbox } from '../ExplorerPage/components/Lightbox/Lightbox'

vi.mock('../ExplorerPage/components/ExplorerProvider', () => ({
  useExplorer: vi.fn(),
}))

const mockPhoto: PhotoMetadata = {
  id: 'photo-1',
  filename: 'salto-muralla.jpg',
  thumbnail: '/images/thumb.jpg',
  display: '/images/display.jpg',
  lat: 40.349364,
  lon: 116.003211,
  date: '2025-09-13',
}

describe('Lightbox Component', () => {
  const closeMock = vi.fn()
  const setSelectedPhotoMock = vi.fn()
  const setViewMock = vi.fn()
  let dialogElement: HTMLDialogElement | null = null

  beforeEach(() => {
    vi.clearAllMocks()
    HTMLDialogElement.prototype.close = closeMock
    vi.mocked(useExplorer).mockReturnValue({
      state: { selectedPhoto: mockPhoto },
      actions: { setSelectedPhoto: setSelectedPhotoMock },
      meta: {
        dialogRef: {
          get current() {
            return dialogElement
          },
          set current(el: HTMLDialogElement | null) {
            dialogElement = el
          },
        },
        mapRef: { current: null },
        mapInstance: { current: { setView: setViewMock } as never },
        markersRef: { current: {} },
        boundsRef: { current: null },
        lastMapStateRef: { current: null },
      },
    })
  })

  it('closes the modal when clicking directly on the dialog backdrop/overlay', () => {
    const { container } = render(<Lightbox />)
    const dialog = container.querySelector('dialog.lightbox-dialog')
    expect(dialog).not.toBeNull()

    fireEvent.click(dialog!)

    expect(closeMock).toHaveBeenCalledTimes(1)
    expect(setSelectedPhotoMock).toHaveBeenCalledWith(null)
  })

  it('does not close the modal when clicking inside the modal content', () => {
    render(<Lightbox />)
    const title = screen.getByText('salto-muralla.jpg')

    fireEvent.click(title)

    expect(closeMock).not.toHaveBeenCalled()
    expect(setSelectedPhotoMock).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Ejecutar test y confirmar fallo**

Run: `npm test -- --run src/pages/__tests__/Lightbox.test.tsx`
Expected: FAIL porque `fireEvent.click(dialog)` no llama a `closeMock`.

- [ ] **Step 3: Implementar `handleDialogClick` en `Lightbox.tsx`**

En `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`:

```tsx
const handleDialogClick = (
  event: React.MouseEvent<HTMLDialogElement>,
): void => {
  if (event.target === meta.dialogRef.current) {
    handleCloseDialog()
  }
}
```

Y añadir `onClick={handleDialogClick}` al `<dialog>`:

```tsx
  return (
    <dialog
      ref={meta.dialogRef}
      onClose={handleCloseDialog}
      onClick={handleDialogClick}
      className="lightbox-dialog"
    >
```

- [ ] **Step 4: Verificar tests, lint y build**

Run: `npm test -- --run && npm run lint && npm run build`
Expected: PASS en todos los tests, 0 errores.

- [ ] **Step 5: Commit y PR**

```bash
git add src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx src/pages/__tests__/Lightbox.test.tsx
git commit -m "feat: close lightbox modal when clicking outside on backdrop"
```

---

### Slice 3: Corrección RWD para iPhone / Móvil

**Files:**

- Modify: [src/index.css](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/index.css)
- Modify: [Header.css](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/pages/ExplorerPage/components/Header/Header.css)
- Modify: [Lightbox.css](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/pages/ExplorerPage/components/Lightbox/Lightbox.css)
- Modify: [ExplorerPage.css](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/src/pages/ExplorerPage/ExplorerPage.css)

- [ ] **Step 1: Ajustar `src/index.css` (atribución oscura, `100dvh`, `width: 100%`, safe-area en controles)**

En `src/index.css`:

- Cambiar `body`:

```css
html,
body,
#root {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100svh;
  height: 100dvh;
  overflow: hidden;
}
```

- Añadir estilos oscuros y responsivos para `.leaflet-control-attribution` y safe areas en `.leaflet-bottom`:

```css
.leaflet-bottom.leaflet-right {
  bottom: env(safe-area-inset-bottom, 0px);
  right: env(safe-area-inset-right, 0px);
}

.leaflet-bottom.leaflet-left {
  bottom: env(safe-area-inset-bottom, 0px);
  left: env(safe-area-inset-left, 0px);
}

.leaflet-control-attribution {
  background: var(--color-bg-leaflet) !important;
  color: var(--color-text-muted) !important;
  backdrop-filter: blur(8px);
  border-top: 1px solid var(--color-border-leaflet);
  border-left: 1px solid var(--color-border-leaflet);
  border-top-left-radius: 6px;
  font-size: 10px !important;
  line-height: 1.35 !important;
  padding: 3px 8px !important;
  max-width: calc(100vw - 16px);
  white-space: normal !important;
  text-align: right;
}

.leaflet-control-attribution a {
  color: var(--color-text) !important;
  text-decoration: none;
}

.leaflet-control-attribution a:hover {
  color: var(--color-accent) !important;
}
```

- [ ] **Step 2: Ajustar `Header.css` y `ExplorerPage.css` para safe areas en iOS**

En `Header.css`:

```css
@media (max-width: 640px) {
  .explorer-header {
    top: max(16px, env(safe-area-inset-top));
    left: max(16px, env(safe-area-inset-left));
    max-width: calc(100% - 32px - env(safe-area-inset-left, 0px));
  }
}
```

En `ExplorerPage.css`:

```css
.explorer-page-layout {
  width: 100%;
  min-height: 100svh;
  height: 100svh;
  height: 100dvh;
  position: relative;
}
```

- [ ] **Step 3: Ajustar `Lightbox.css` para pantallas pequeñas, landscape iPhone y área táctil**

En `Lightbox.css`:

- `.lightbox-dialog`: añadir `max-height: min(90dvh, 760px); overflow-y: auto; overscroll-behavior: contain;` y en `@media (max-width: 640px)`:

```css
@media (max-width: 640px) {
  .lightbox-dialog {
    width: calc(100vw - 24px);
    max-width: calc(100vw - 24px);
    max-height: calc(
      100dvh - 32px - env(safe-area-inset-top, 0px) -
        env(safe-area-inset-bottom, 0px)
    );
    border-radius: 14px;
  }

  .lightbox-image-container,
  .lightbox-img {
    max-height: 55dvh;
  }

  .lightbox-close-btn {
    width: 44px;
    height: 44px;
    top: 12px;
    right: 12px;
  }

  .lightbox-details {
    padding: 18px;
  }

  .lightbox-action-col {
    width: 100%;
    margin-left: 0;
  }

  .lightbox-maps-link {
    width: 100%;
    text-align: center;
  }
}

@media (max-height: 520px) {
  .lightbox-image-container,
  .lightbox-img {
    max-height: 48dvh;
  }
}
```

- [ ] **Step 4: Verificar tests, lint y build**

Run: `npm test -- --run && npm run lint && npm run build`
Expected: PASS en todos los tests, 0 errores.

- [ ] **Step 5: Commit y PR**

```bash
git add src/index.css src/pages/ExplorerPage/ExplorerPage.css src/pages/ExplorerPage/components/Header/Header.css src/pages/ExplorerPage/components/Lightbox/Lightbox.css
git commit -m "fix: improve iPhone RWD, dark Leaflet attribution, safe areas, and modal scroll"
```

---

### Slice 4: Documentar Skills de Diseño y Modus Operandi en `AGENTS.md`

**Files:**

- Modify: [AGENTS.md](file:///Users/alex/orca/workspaces/yabbadabbadev/cormorant/AGENTS.md)

- [ ] **Step 1: Actualizar `AGENTS.md`**

Añadir a `AGENTS.md`:

1. En **Diseño y UI**: uso obligatorio de las skills `impeccable` y `design-taste-frontend` para auditorías visuales, contraste, tipografía, RWD móvil y evitar estética genérica (AI slop).
2. En **Verificación Determinista (QA en navegador real)**: ampliar la regla para que cualquier cambio visual/CSS/RWD o de mapa se verifique en navegador real usando el MCP de Chrome DevTools (`chrome-devtools`), o Chrome headless vía CDP como respaldo, comprobando desktop e iPhone (`390x844` / `375x667`), 0 errores de consola y capturas reales.
3. En **Flujo de Trabajo Estándar (Modus Operandi)** y **Orquestación en Orca**:
   - `brainstorming` -> `writing-plans` (spec y plan mergeados en `master` antes de despachar subworktrees).
   - Issue madre + subissues en GitHub para las slices.
   - Worktree madre en Orca coordinando subworktrees por slice (en paralelo si son independientes, en serie si dependen entre sí).
   - Comunicación activa entre worktree madre y subworktrees (`orca orchestration send` / `check`).
   - Al cerrarse/mergearse las PRs, cerrar y limpiar también los subworktrees asociados.

- [ ] **Step 2: Verificar lint/tests y commit**

Run: `npm test -- --run && npm run lint`
Expected: PASS.

```bash
git add AGENTS.md
git commit -m "docs: add design skills and Orca/GitHub modus operandi to AGENTS.md"
```
