# Modal Automático con Barra de Cuenta Atrás en Modo Vuelo — Implementation Plan

> **For agentic workers:** En este repositorio la ejecución multi-slice se realiza mediante **orquestación en Orca** (`1 slice = 1 subissue = 1 subworktree = 1 PR`) siguiendo `AGENTS.md`. Cada subworktree nuevo nace sin `node_modules/` y debe ejecutar `npm ci` antes de tests/build. Las PRs se dejan abiertas esperando revisión humana (nunca auto-merge).

**Goal:** Abrir automáticamente el modal Polaroid (`Lightbox`) durante 5 segundos con una barra de cuenta atrás pausable al aterrizar en cada destino del Modo Vuelo en reproducción, desplegado inicialmente detrás de la Feature Flag `flightModeAutoModalEnabled` en ConfigCat y retirando la flag en la slice final.

**Architecture:** `ExplorerProvider` desacopla el origen de apertura del modal (`photoModalSource: 'manual' | 'flight-auto' | null`) y expone `openFlightArrivalModal` y `completeFlightModal`. `Map.tsx` evita mover la cámara o guardar `lastMapStateRef` en aperturas `'flight-auto'`. `useRouteAnimation` consulta `useFeatureFlag(FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED)` y, al aterrizar en reproducción, dispara `openFlightArrivalModal` tras `500 ms`. `Lightbox` usa un hook dedicado `useAutoAdvanceTimer` (`requestAnimationFrame` con pausa exacta en hover/pulsación/pestaña oculta) para vaciar la barra superior de la Polaroid y llamar a `completeFlightModal` al agotarse o al cerrarse anticipadamente.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Feature Flags"
        FF[ConfigCat / useFeatureFlag]
    end
    subgraph "ExplorerProvider"
        EP[ExplorerProvider State + Actions]
        CTX[context.ts / useExplorer]
    end
    subgraph "Map & Flight Animation"
        MAP[Map.tsx]
        URA[useRouteAnimation.ts]
    end
    subgraph "Lightbox & Timer"
        LB[Lightbox.tsx]
        TB[FlightModalTimerBar.tsx]
        TMR[useAutoAdvanceTimer.ts]
    end

    FF -->|flightModeAutoModalEnabled| URA
    URA -->|openFlightArrivalModal on landing| EP
    EP -->|selectedPhoto + photoModalSource| MAP
    EP -->|selectedPhoto + photoModalSource| LB
    CTX -.-> URA
    CTX -.-> MAP
    CTX -.-> LB
    LB -->|active + paused| TMR
    TMR -->|progress 1..0| TB
    TMR -->|onComplete| EP
    LB -->|early close| EP
```

**Tech Stack:** React 19, TypeScript 7, Vite 8, Leaflet + MapLibre GL, ConfigCat (`@configcat/sdk/browser`), Vitest Browser Mode + `@yabbadabbadev/pepito` + MSW, `oxlint` + `oxfmt`.

---

## Mapa de Archivos

| Archivo                                                                   | Acción                                  | Responsabilidad                                                                                                                                                     |
| ------------------------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/featureFlags/flags.ts`                                               | Modificar (Slice 1) / Limpiar (Slice 3) | Declarar `FLIGHT_MODE_AUTO_MODAL_ENABLED = 'flightModeAutoModalEnabled'` con default `false` (retirado en Slice 3).                                                 |
| `src/pages/ExplorerPage/components/ExplorerProvider/types.ts`             | Modificar (Slice 1)                     | Añadir `PhotoModalSource`, `photoModalSource`, `openFlightArrivalModal` y `completeFlightModal`.                                                                    |
| `src/pages/ExplorerPage/components/ExplorerProvider/context.ts`           | Crear (Slice 1)                         | Extraer `ExplorerContext` y `useExplorer` para cumplir `react-refresh/only-export-components` y `< 150` líneas.                                                     |
| `src/pages/ExplorerPage/components/ExplorerProvider/ExplorerProvider.tsx` | Modificar (Slice 1)                     | Gestionar `photoModalSource`, `openFlightArrivalModal`, `completeFlightModal` y cierre limpio en controles de vuelo.                                                |
| `src/pages/ExplorerPage/components/ExplorerProvider/index.ts`             | Modificar (Slice 1)                     | Re-exportar `useExplorer` desde `context.ts`.                                                                                                                       |
| `src/pages/ExplorerPage/components/Map/Map.tsx`                           | Modificar (Slice 1)                     | Evitar `lastMapStateRef` y `setView(..., 10)` cuando `photoModalSource === 'flight-auto'`; abrir `<dialog>` solo si `!dialog.open`.                                 |
| `src/hooks/useAutoAdvanceTimer.ts`                                        | Crear (Slice 2)                         | Reloj `requestAnimationFrame` de `progress` (`1 → 0`) con pausa exacta y disparo único de `onComplete`.                                                             |
| `src/pages/ExplorerPage/components/Lightbox/FlightModalTimerBar.tsx`      | Crear (Slice 2)                         | Barra de progreso vintage en el borde superior de `.polaroid-photo-frame` con ARIA `progressbar` y estado `.is-paused`.                                             |
| `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`                 | Modificar (Slice 2)                     | Conectar `useAutoAdvanceTimer`, pausas por hover/pulsación/visibilidad y `completeFlightModal` al cerrar anticipadamente.                                           |
| `src/pages/ExplorerPage/components/Lightbox/Lightbox.css`                 | Modificar (Slice 2)                     | Estilos de `.flight-modal-timer-track`, `.flight-modal-timer-fill` y `.is-paused` (desktop + móvil + reduced-motion).                                               |
| `src/hooks/useRouteAnimation.ts`                                          | Modificar (Slice 2) / Limpiar (Slice 3) | Leer `FLIGHT_MODE_AUTO_MODAL_ENABLED`, buscar `PhotoMetadata` por `leg.to.id` y abrir modal tras `500 ms` (en Slice 3 retirar la flag y `LANDING_PAUSE_MS`).        |
| `src/tests/flows/flight-mode.browser.test.tsx`                            | Modificar (Slice 2 y Slice 3)           | Tests outside-in en navegador real con Pepito para flag off (`@ephemeral-ff`) / on, barra, hover-pause, cierre anticipado, auto-avance, último tramo y clic manual. |

---

## Prerrequisito Global (Worktree Madre)

Antes de despachar ningún subworktree en Orca:

1. Mergear el spec [2026-12-13-flight-mode-auto-modal-design.md](file:///Users/alex/orca/workspaces/yabbadabbadev/flight-mode-open-modal/docs/superpowers/specs/2026-12-13-flight-mode-auto-modal-design.md) y este plan en `master`.
2. Crear la issue madre y las 3 subissues (Slice 1, Slice 2, Slice 3) en GitHub con `gh issue create`, vinculándolas en el cuerpo / sub-issues.
3. Despachar Slice 1 primero; Slice 2 se apila sobre Slice 1 (o espera a que Slice 1 se mergee); Slice 3 se despacha únicamente tras validar y mergear Slice 2.

---

## Slice 1: Feature Flag ConfigCat + Estado del Modal en `ExplorerProvider` y `Map`

> **Subissue:** Slice 1 · **Dependencias:** Ninguna (base `master`) · **Setup inicial en subworktree:** `npm ci`

### Task 1.1: Dar de alta `FLIGHT_MODE_AUTO_MODAL_ENABLED` en código y ConfigCat

**Files:**

- Modify: `src/featureFlags/flags.ts:1-4`

- [ ] **Step 1: Añadir la constante y valor por defecto en `src/featureFlags/flags.ts`**

```ts
export const FEATURE_FLAGS = {
  FLIGHT_MODE_AUTO_MODAL_ENABLED: 'flightModeAutoModalEnabled',
} as const

export const DEFAULT_FEATURE_FLAGS = {
  [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: false,
} as const
```

- [ ] **Step 2: Crear la flag en ConfigCat vía MCP `configcat`**

Usar el MCP `configcat` (`list-products` → `list-configs` → `list-environments` → `create-setting` → `replace-setting-value`):

- Key: `flightModeAutoModalEnabled`
- Name: `Flight Mode Auto Modal Enabled`
- Type: `boolean`
- `Test Environment`: `true`
- `Production Environment`: `false`

- [ ] **Step 3: Verificar compilación y suite existente**

Run: `npm test -- --run && npm run lint && npm run build`
Expected: PASS (la cobertura outside-in con flag ON/OFF se añade en `src/tests/flows/flight-mode.browser.test.tsx` en Slice 2, respetando la convención de `AGENTS.md` de no testear fontanería interna de overrides).

- [ ] **Step 4: Commit**

```bash
git add src/featureFlags/flags.ts
git commit -m "feat(flags): add flightModeAutoModalEnabled feature flag"
```

---

### Task 1.2: Extraer `context.ts` y añadir `photoModalSource` + acciones en `ExplorerProvider`

**Files:**

- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/types.ts`
- Create: `src/pages/ExplorerPage/components/ExplorerProvider/context.ts`
- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/ExplorerProvider.tsx`
- Modify: `src/pages/ExplorerPage/components/ExplorerProvider/index.ts`

- [ ] **Step 1: Actualizar `src/pages/ExplorerPage/components/ExplorerProvider/types.ts`**

```ts
import type L from 'leaflet'
import type React from 'react'

import type { PhotoMetadata } from '../../../../types'

export type PhotoModalSource = 'manual' | 'flight-auto' | null

export interface ExplorerState {
  selectedPhoto: PhotoMetadata | null
  photoModalSource: PhotoModalSource
  flightModeOpen: boolean
  isPlaying: boolean
  activeLegIndex: number
  legPlayRequestId: number
  totalLegs: number
  currentLegLabel: string | null
}

export interface ExplorerActions {
  setSelectedPhoto: (photo: PhotoMetadata | null) => void
  openFlightArrivalModal: (photo: PhotoMetadata) => void
  completeFlightModal: () => void
  openFlightMode: () => void
  closeFlightMode: () => void
  togglePlay: () => void
  setIsPlaying: (playing: boolean) => void
  goToLeg: (index: number) => void
  nextLeg: () => void
  prevLeg: () => void
  setTotalLegs: (count: number) => void
  setCurrentLegLabel: (label: string | null) => void
}

export interface ExplorerMeta {
  mapInstance: React.MutableRefObject<L.Map | null>
  markersRef: React.MutableRefObject<{ [key: string]: L.Marker }>
  boundsRef: React.MutableRefObject<L.LatLngBounds | null>
  lastMapStateRef: React.MutableRefObject<{
    center: L.LatLng
    zoom: number
  } | null>
  dialogRef: React.RefObject<HTMLDialogElement | null>
  mapRef: React.RefObject<HTMLDivElement | null>
}

export interface ExplorerContextValue {
  state: ExplorerState
  actions: ExplorerActions
  meta: ExplorerMeta
}
```

- [ ] **Step 2: Crear `src/pages/ExplorerPage/components/ExplorerProvider/context.ts`**

```ts
import { createContext, useContext } from 'react'

import type { ExplorerContextValue } from './types'

export const ExplorerContext = createContext<ExplorerContextValue | null>(null)

export const useExplorer = (): ExplorerContextValue => {
  const context = useContext(ExplorerContext)
  if (!context) {
    throw new Error('useExplorer must be used within an ExplorerProvider')
  }
  return context
}
```

- [ ] **Step 3: Actualizar `src/pages/ExplorerPage/components/ExplorerProvider/ExplorerProvider.tsx`**

Implementar `photoModalSource`, `openFlightArrivalModal`, `completeFlightModal`, helper interno `closeAutoModalIfOpen`, y mantener el archivo ≤ 150 líneas:

```tsx
import type L from 'leaflet'
import {
  useCallback,
  useMemo,
  useRef,
  useState,
  type FC,
  type ReactNode,
} from 'react'

import type { PhotoMetadata } from '../../../../types'
import { ExplorerContext } from './context'
import type {
  ExplorerActions,
  ExplorerContextValue,
  ExplorerMeta,
  ExplorerState,
  PhotoModalSource,
} from './types'

export const ExplorerProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<L.Map | null>(null)
  const markersRef = useRef<{ [key: string]: L.Marker }>({})
  const boundsRef = useRef<L.LatLngBounds | null>(null)
  const lastMapStateRef = useRef<{ center: L.LatLng; zoom: number } | null>(
    null,
  )
  const dialogRef = useRef<HTMLDialogElement>(null)

  const [selectedPhoto, setSelectedPhotoState] = useState<PhotoMetadata | null>(
    null,
  )
  const [photoModalSource, setPhotoModalSourceState] =
    useState<PhotoModalSource>(null)
  const [flightModeOpen, setFlightModeOpenState] = useState<boolean>(false)
  const [isPlaying, setIsPlayingState] = useState<boolean>(false)
  const [activeLegIndex, setActiveLegIndex] = useState<number>(0)
  const [legPlayRequestId, setLegPlayRequestId] = useState<number>(0)
  const [totalLegs, setTotalLegsState] = useState<number>(0)
  const [currentLegLabel, setCurrentLegLabel] = useState<string | null>(null)

  const totalLegsRef = useRef<number>(0)
  const activeLegRef = useRef<number>(0)
  const isPlayingRef = useRef<boolean>(false)
  const flightModeOpenRef = useRef<boolean>(false)
  const photoModalSourceRef = useRef<PhotoModalSource>(null)

  const setPhotoModalSource = useCallback((source: PhotoModalSource): void => {
    photoModalSourceRef.current = source
    setPhotoModalSourceState(source)
  }, [])

  const closeAutoModalIfOpen = useCallback((): void => {
    if (photoModalSourceRef.current !== 'flight-auto') return
    setPhotoModalSource(null)
    setSelectedPhotoState(null)
    if (dialogRef.current?.open) dialogRef.current.close()
  }, [setPhotoModalSource])

  const setTotalLegs = useCallback((count: number): void => {
    const safeCount = Math.max(0, count)
    totalLegsRef.current = safeCount
    setTotalLegsState(safeCount)
  }, [])

  const setIsPlaying = useCallback((playing: boolean): void => {
    isPlayingRef.current = playing
    setIsPlayingState(playing)
  }, [])

  const goToLeg = useCallback(
    (index: number): void => {
      closeAutoModalIfOpen()
      const maxIndex = Math.max(0, totalLegsRef.current - 1)
      const target = Math.min(maxIndex, Math.max(0, index))
      activeLegRef.current = target
      setActiveLegIndex(target)
      setLegPlayRequestId((n) => n + 1)
    },
    [closeAutoModalIfOpen],
  )

  const openFlightMode = useCallback((): void => {
    flightModeOpenRef.current = true
    setFlightModeOpenState(true)
    activeLegRef.current = 0
    setActiveLegIndex(0)
    isPlayingRef.current = true
    setIsPlayingState(true)
    setLegPlayRequestId((n) => n + 1)
  }, [])

  const closeFlightMode = useCallback((): void => {
    closeAutoModalIfOpen()
    flightModeOpenRef.current = false
    setFlightModeOpenState(false)
    isPlayingRef.current = false
    setIsPlayingState(false)
    setCurrentLegLabel(null)
  }, [closeAutoModalIfOpen])

  const nextLeg = useCallback(
    (): void => goToLeg(activeLegRef.current + 1),
    [goToLeg],
  )
  const prevLeg = useCallback(
    (): void => goToLeg(activeLegRef.current - 1),
    [goToLeg],
  )

  const togglePlay = useCallback((): void => {
    if (isPlayingRef.current) {
      closeAutoModalIfOpen()
      isPlayingRef.current = false
      setIsPlayingState(false)
      return
    }
    const maxIndex = Math.max(0, totalLegsRef.current - 1)
    if (activeLegRef.current >= maxIndex && maxIndex > 0) {
      activeLegRef.current = 0
      setActiveLegIndex(0)
    }
    isPlayingRef.current = true
    setIsPlayingState(true)
    setLegPlayRequestId((n) => n + 1)
  }, [closeAutoModalIfOpen])

  const setSelectedPhoto = useCallback(
    (photo: PhotoMetadata | null): void => {
      setSelectedPhotoState(photo)
      setPhotoModalSource(photo !== null ? 'manual' : null)
      if (photo !== null && isPlayingRef.current) {
        isPlayingRef.current = false
        setIsPlayingState(false)
      }
    },
    [setPhotoModalSource],
  )

  const openFlightArrivalModal = useCallback(
    (photo: PhotoMetadata): void => {
      if (!flightModeOpenRef.current || !isPlayingRef.current) return
      setPhotoModalSource('flight-auto')
      setSelectedPhotoState(photo)
    },
    [setPhotoModalSource],
  )

  const completeFlightModal = useCallback((): void => {
    if (photoModalSourceRef.current !== 'flight-auto') return
    setPhotoModalSource(null)
    setSelectedPhotoState(null)
    if (dialogRef.current?.open) dialogRef.current.close()
    if (!flightModeOpenRef.current || !isPlayingRef.current) return
    if (activeLegRef.current + 1 < totalLegsRef.current) {
      goToLeg(activeLegRef.current + 1)
    } else {
      setIsPlaying(false)
    }
  }, [goToLeg, setIsPlaying, setPhotoModalSource])

  const state: ExplorerState = useMemo(
    () => ({
      selectedPhoto,
      photoModalSource,
      flightModeOpen,
      isPlaying,
      activeLegIndex,
      legPlayRequestId,
      totalLegs,
      currentLegLabel,
    }),
    [
      selectedPhoto,
      photoModalSource,
      flightModeOpen,
      isPlaying,
      activeLegIndex,
      legPlayRequestId,
      totalLegs,
      currentLegLabel,
    ],
  )

  const actions: ExplorerActions = useMemo(
    () => ({
      setSelectedPhoto,
      openFlightArrivalModal,
      completeFlightModal,
      openFlightMode,
      closeFlightMode,
      togglePlay,
      setIsPlaying,
      goToLeg,
      nextLeg,
      prevLeg,
      setTotalLegs,
      setCurrentLegLabel,
    }),
    [
      setSelectedPhoto,
      openFlightArrivalModal,
      completeFlightModal,
      openFlightMode,
      closeFlightMode,
      togglePlay,
      setIsPlaying,
      goToLeg,
      nextLeg,
      prevLeg,
      setTotalLegs,
    ],
  )

  const meta: ExplorerMeta = useMemo(
    () => ({
      mapInstance,
      markersRef,
      boundsRef,
      lastMapStateRef,
      dialogRef,
      mapRef,
    }),
    [],
  )

  const contextValue = useMemo<ExplorerContextValue>(
    () => ({ state, actions, meta }),
    [state, actions, meta],
  )

  return (
    <ExplorerContext.Provider value={contextValue}>
      {children}
    </ExplorerContext.Provider>
  )
}
```

- [ ] **Step 4: Actualizar `src/pages/ExplorerPage/components/ExplorerProvider/index.ts`**

```ts
export * from './context'
export * from './ExplorerProvider'
export type * from './types'
```

- [ ] **Step 5: Actualizar `src/pages/ExplorerPage/components/Map/Map.tsx:128-145`**

En el `useEffect` que reacciona a `state.selectedPhoto`, evitar `lastMapStateRef` y `setView` cuando `photoModalSource === 'flight-auto'`, y comprobar `!dialog.open` antes de `showModal()`:

```tsx
// Center map on selected photo
useEffect(() => {
  if (!state.selectedPhoto) return

  if (state.photoModalSource === 'manual' && meta.mapInstance.current) {
    meta.lastMapStateRef.current = {
      center: meta.mapInstance.current.getCenter(),
      zoom: meta.mapInstance.current.getZoom(),
    }
    meta.mapInstance.current.setView(
      [state.selectedPhoto.lat, state.selectedPhoto.lon],
      10,
      {
        animate: true,
      },
    )
  }

  const dialog = meta.dialogRef.current
  if (dialog && !dialog.open) {
    dialog.showModal()
  }
}, [state.selectedPhoto, state.photoModalSource, meta])
```

- [ ] **Step 6: Verificación determinista completa de Slice 1**

Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
Expected: Todos los tests, lint, format y build en verde.

- [ ] **Step 7: QA en navegador real e informe visual de Slice 1**

Al tocar `Map.tsx`, verificar en navegador real (desktop `1280x800` e iPhone `390x844`, 0 errores de consola, teselas visibles y apertura manual de pin sin regresiones) y generar el informe HTML comparativo con `node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/2026-12-13-flight-mode-auto-modal-slice-1/index.html`.

- [ ] **Step 8: Commit + CodeRabbit pre-PR + PR de Slice 1**

```bash
git add src/pages/ExplorerPage/components/ExplorerProvider src/pages/ExplorerPage/components/Map/Map.tsx
git commit -m "feat(explorer): track photoModalSource and add flight arrival modal actions"
```

Ejecutar `coderabbit review --agent --base master --include-untracked` (sin `--use-credits`), resolver hallazgos `critical`/`major`, hacer push y abrir PR contra `master` con `Closes #<subissue-1>`.

---

## Slice 2: `useAutoAdvanceTimer`, Barra Polaroid en `Lightbox` y Disparo en `useRouteAnimation`

> **Subissue:** Slice 2 · **Dependencias:** Slice 1 (apilada sobre rama de Slice 1 o sobre `master` tras mergear Slice 1) · **Setup inicial en subworktree:** `npm ci`

### Task 2.1: Crear `src/hooks/useAutoAdvanceTimer.ts`

**Files:**

- Create: `src/hooks/useAutoAdvanceTimer.ts`

- [ ] **Step 1: Implementar `src/hooks/useAutoAdvanceTimer.ts`**

```ts
import { useEffect, useRef, useState } from 'react'

export interface UseAutoAdvanceTimerOptions {
  active: boolean
  durationMs: number
  paused: boolean
  resetKey: string | number | null
  onComplete: () => void
}

export interface UseAutoAdvanceTimerResult {
  progress: number
}

export const useAutoAdvanceTimer = ({
  active,
  durationMs,
  paused,
  resetKey,
  onComplete,
}: UseAutoAdvanceTimerOptions): UseAutoAdvanceTimerResult => {
  const [progress, setProgress] = useState<number>(1)
  const elapsedRef = useRef<number>(0)
  const lastFrameTimeRef = useRef<number | null>(null)
  const completedRef = useRef<boolean>(false)
  const onCompleteRef = useRef<() => void>(onComplete)

  onCompleteRef.current = onComplete

  useEffect(() => {
    elapsedRef.current = 0
    lastFrameTimeRef.current = null
    completedRef.current = false
    setProgress(1)
  }, [active, resetKey, durationMs])

  useEffect(() => {
    if (!active || paused || completedRef.current) {
      lastFrameTimeRef.current = null
      return
    }

    if (durationMs <= 0) {
      completedRef.current = true
      setProgress(0)
      onCompleteRef.current()
      return
    }

    let rafId: number | null = null

    const tick = (timestamp: number): void => {
      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = timestamp
      } else {
        elapsedRef.current += Math.max(0, timestamp - lastFrameTimeRef.current)
        lastFrameTimeRef.current = timestamp
      }

      const remaining = Math.max(0, 1 - elapsedRef.current / durationMs)
      setProgress(remaining)

      if (remaining <= 0) {
        completedRef.current = true
        rafId = null
        onCompleteRef.current()
        return
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      lastFrameTimeRef.current = null
    }
  }, [active, paused, durationMs, resetKey])

  return { progress }
}
```

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useAutoAdvanceTimer.ts
git commit -m "feat(flight-mode): add useAutoAdvanceTimer hook with exact pause support"
```

---

### Task 2.2: Añadir `FlightModalTimerBar`, pausas interactivas y cierre-avance en `Lightbox`

**Files:**

- Create: `src/pages/ExplorerPage/components/Lightbox/FlightModalTimerBar.tsx`
- Modify: `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`
- Modify: `src/pages/ExplorerPage/components/Lightbox/Lightbox.css`

- [ ] **Step 1: Crear `src/pages/ExplorerPage/components/Lightbox/FlightModalTimerBar.tsx`**

```tsx
import type { FC } from 'react'

interface FlightModalTimerBarProps {
  progress: number
  paused: boolean
}

export const FlightModalTimerBar: FC<FlightModalTimerBarProps> = ({
  progress,
  paused,
}) => {
  const clamped = Math.min(1, Math.max(0, progress))
  const percent = Math.round(clamped * 100)

  return (
    <div
      className={`flight-modal-timer-track ${paused ? 'is-paused' : ''}`}
      role="progressbar"
      aria-label="Tiempo restante antes del siguiente destino"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      data-testid="flight-modal-timer"
    >
      <div
        className="flight-modal-timer-fill"
        style={{ transform: `scaleX(${clamped})` }}
      />
    </div>
  )
}
```

- [ ] **Step 2: Actualizar `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`**

Conectar `useAutoAdvanceTimer` (`FLIGHT_MODAL_DURATION_MS = 5000`), pausas por ratón (`pointerenter`/`pointerleave`), táctil (`pointerdown`/`pointerup`/`pointercancel`) y `visibilitychange`, y despachar `actions.completeFlightModal()` al cerrarse en modo `'flight-auto'` (protegiendo contra doble disparo de `onClose`):

```tsx
import type React from 'react'
import { useCallback, useEffect, useState } from 'react'

import { useAutoAdvanceTimer } from '../../../../hooks/useAutoAdvanceTimer'
import { useExplorer } from '../ExplorerProvider'
import { FlightModalTimerBar } from './FlightModalTimerBar'

import './Lightbox.css'

const FLIGHT_MODAL_DURATION_MS = 5000

const formatDate = (dateStr: string): string =>
  new Date(dateStr).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

export const Lightbox: React.FC = () => {
  const { state, actions, meta } = useExplorer()
  const [isPointerPaused, setIsPointerPaused] = useState<boolean>(false)
  const [isWindowInactive, setIsWindowInactive] = useState<boolean>(false)

  const isFlightAuto =
    state.selectedPhoto !== null && state.photoModalSource === 'flight-auto'

  useEffect(() => {
    setIsPointerPaused(false)
  }, [state.selectedPhoto?.id, state.photoModalSource])

  useEffect(() => {
    if (!isFlightAuto) {
      setIsWindowInactive(false)
      return
    }
    const handleVisibilityChange = (): void => {
      setIsWindowInactive(document.hidden || !document.hasFocus())
    }
    const handleBlur = (): void => setIsWindowInactive(true)
    const handleFocus = (): void => setIsWindowInactive(document.hidden)
    handleVisibilityChange()
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleBlur)
    window.addEventListener('focus', handleFocus)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', handleBlur)
      window.removeEventListener('focus', handleFocus)
    }
  }, [isFlightAuto])

  const isTimerPaused = isPointerPaused || isWindowInactive

  const handleTimerComplete = useCallback((): void => {
    actions.completeFlightModal()
  }, [actions])

  const { progress } = useAutoAdvanceTimer({
    active: isFlightAuto,
    durationMs: FLIGHT_MODAL_DURATION_MS,
    paused: isTimerPaused,
    resetKey: state.selectedPhoto?.id ?? null,
    onComplete: handleTimerComplete,
  })

  const handleCloseDialog = useCallback((): void => {
    if (!state.selectedPhoto) return

    if (state.photoModalSource === 'flight-auto') {
      actions.completeFlightModal()
      return
    }

    if (meta.dialogRef.current?.open) {
      meta.dialogRef.current.close()
    }
    actions.setSelectedPhoto(null)
    if (meta.mapInstance.current && meta.lastMapStateRef.current) {
      meta.mapInstance.current.setView(
        meta.lastMapStateRef.current.center,
        meta.lastMapStateRef.current.zoom,
        { animate: true },
      )
      meta.lastMapStateRef.current = null
    }
  }, [state.selectedPhoto, state.photoModalSource, actions, meta])

  const handleDialogClick = (
    event: React.MouseEvent<HTMLDialogElement>,
  ): void => {
    if (event.target === meta.dialogRef.current) {
      handleCloseDialog()
    }
  }

  const handlePointerEnter = (
    event: React.PointerEvent<HTMLDivElement>,
  ): void => {
    if (isFlightAuto && event.pointerType === 'mouse') {
      setIsPointerPaused(true)
    }
  }

  const handlePointerLeave = (
    event: React.PointerEvent<HTMLDivElement>,
  ): void => {
    if (isFlightAuto && event.pointerType === 'mouse') {
      setIsPointerPaused(false)
    }
  }

  const handlePointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ): void => {
    if (isFlightAuto && event.pointerType !== 'mouse') {
      setIsPointerPaused(true)
    }
  }

  const handlePointerRelease = (
    event: React.PointerEvent<HTMLDivElement>,
  ): void => {
    if (isFlightAuto && event.pointerType !== 'mouse') {
      setIsPointerPaused(false)
    }
  }

  return (
    <dialog
      ref={meta.dialogRef}
      onClose={handleCloseDialog}
      onClick={handleDialogClick}
      className="lightbox-dialog"
    >
      {state.selectedPhoto ? (
        <div
          className="lightbox-wrapper polaroid-frame"
          onPointerEnter={handlePointerEnter}
          onPointerLeave={handlePointerLeave}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerRelease}
          onPointerCancel={handlePointerRelease}
        >
          <div className="polaroid-photo-frame">
            {isFlightAuto ? (
              <FlightModalTimerBar progress={progress} paused={isTimerPaused} />
            ) : null}
            <img
              src={state.selectedPhoto.display}
              alt={state.selectedPhoto.place || state.selectedPhoto.filename}
              className="lightbox-img"
            />
            <button
              type="button"
              onClick={handleCloseDialog}
              className="lightbox-close-btn"
              aria-label="Cerrar"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="polaroid-caption">
            <h2 className="polaroid-place">
              {state.selectedPhoto.place || state.selectedPhoto.filename}
            </h2>
            {state.selectedPhoto.comment ? (
              <p className="polaroid-comment">{state.selectedPhoto.comment}</p>
            ) : null}
          </div>

          <div className="polaroid-stamp">
            <div className="polaroid-stamp-meta">
              <span className="polaroid-date">
                Capturada el {formatDate(state.selectedPhoto.date)}
              </span>
              <div className="polaroid-coords">
                <span className="polaroid-coord-item">
                  <span className="polaroid-label">Lat</span>
                  <span className="polaroid-value">
                    {state.selectedPhoto.lat.toFixed(6)}
                  </span>
                </span>
                <span className="polaroid-coord-sep" aria-hidden="true">
                  ·
                </span>
                <span className="polaroid-coord-item">
                  <span className="polaroid-label">Lon</span>
                  <span className="polaroid-value">
                    {state.selectedPhoto.lon.toFixed(6)}
                  </span>
                </span>
              </div>
            </div>

            <a
              href={`https://www.google.com/maps/search/?api=1&query=${state.selectedPhoto.lat},${state.selectedPhoto.lon}`}
              target="_blank"
              rel="noopener noreferrer"
              className="lightbox-maps-link"
            >
              Ver en Google Maps
            </a>
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
```

> Nota: Si `Lightbox.tsx` supera 150 líneas tras el formateo con `oxfmt`, extraer el bloque `<div className="polaroid-stamp">...</div>` a `PolaroidStamp.tsx` dentro de `Lightbox/` para cumplir estrictamente el límite de 150 líneas de `AGENTS.md`.

- [ ] **Step 3: Añadir estilos de la barra en `src/pages/ExplorerPage/components/Lightbox/Lightbox.css`**

Añadir justo después de `.polaroid-photo-frame`:

```css
.flight-modal-timer-track {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: rgba(28, 18, 10, 0.45);
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
  z-index: 12;
  overflow: hidden;
  pointer-events: none;
}

.flight-modal-timer-fill {
  width: 100%;
  height: 100%;
  background: linear-gradient(
    90deg,
    var(--color-accent, #c81e1e) 0%,
    var(--color-gold, #d97706) 100%
  );
  transform-origin: left center;
  will-change: transform;
  transition: opacity 0.2s ease;
}

.flight-modal-timer-track.is-paused .flight-modal-timer-fill {
  opacity: 0.72;
  box-shadow: 0 0 8px rgba(217, 119, 6, 0.65);
}
```

Y dentro de `@media (prefers-reduced-motion: reduce)` añadir `.flight-modal-timer-fill { transition: none; }`.

- [ ] **Step 4: Commit**

```bash
git add src/pages/ExplorerPage/components/Lightbox
git commit -m "feat(lightbox): render vintage countdown bar with hover/hold pause in flight mode"
```

---

### Task 2.3: Conectar `useRouteAnimation.ts` a la flag `FLIGHT_MODE_AUTO_MODAL_ENABLED`

**Files:**

- Modify: `src/hooks/useRouteAnimation.ts`

- [ ] **Step 1: Actualizar `src/hooks/useRouteAnimation.ts`**

1. Importar `FEATURE_FLAGS, useFeatureFlag` desde `../featureFlags`.
2. Añadir `const ARRIVAL_MODAL_DELAY_MS = 500`.
3. Leer `const autoModalEnabled = useFeatureFlag(FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED)` y reflejarlo en `autoModalEnabledRef`.
4. Memoizar mapa de lookup `photosById = useMemo(() => new Map(photos.map((p) => [p.id, p])), [photos])`.
5. Al aterrizar (`rawProgress >= 1`), sustituir el `landingTimerRef.current = window.setTimeout(...)` por:

```ts
const destinationPhoto = photosById.get(leg.to.id)
const shouldOpenAutoModal =
  autoModalEnabledRef.current && destinationPhoto !== undefined

landingTimerRef.current = window.setTimeout(
  () => {
    landingTimerRef.current = null
    if (!isPlayingRef.current) return
    if (shouldOpenAutoModal && destinationPhoto) {
      actions.openFlightArrivalModal(destinationPhoto)
      return
    }
    if (leg.index + 1 < legs.length) {
      actions.goToLeg(leg.index + 1)
    } else {
      actions.setIsPlaying(false)
    }
  },
  shouldOpenAutoModal ? ARRIVAL_MODAL_DELAY_MS : LANDING_PAUSE_MS,
)
```

- [ ] **Step 2: Commit**

```bash
git add src/hooks/useRouteAnimation.ts
git commit -m "feat(flight-mode): open arrival modal after landing when flag is enabled"
```

---

### Task 2.4: Tests inside-out en navegador real (`@yabbadabbadev/pepito`) y QA Visual

**Files:**

- Modify: `src/tests/flows/flight-mode.browser.test.tsx`

- [ ] **Step 1: Añadir tests de flujo completo en `src/tests/flows/flight-mode.browser.test.tsx`**

Importar `FEATURE_FLAGS` desde `../../featureFlags`, `CONFIGCAT_CDN_URL_PATTERN, TEST_CONFIGCAT_SDK_KEY, createConfigCatPayload` desde `../../mocks/configcat`, y `http, HttpResponse` desde `msw`. Añadir los siguientes tests dentro de `describe('Flight mode flow', ...)`:

```tsx
test('opens Polaroid modal with countdown bar on landing when flag is enabled, pauses on hover, and advances on early close', async () => {
  await page.viewport(1280, 800)
  const screen = await mount(
    <App
      featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
      enableLocalFlagOverrides={false}
    />,
    {
      path: '/',
      network: [
        http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
          HttpResponse.json(
            createConfigCatPayload({
              [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
            }),
          ),
        ),
      ],
    },
  )

  await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

  // Wait for leg 1 landing + arrival delay (~4s) to auto-open modal
  const dialog = screen.getByRole('dialog')
  await expect.element(dialog, { timeout: 10000 }).toBeVisible()

  const timerBar = screen.getByRole('progressbar', {
    name: 'Tiempo restante antes del siguiente destino',
  })
  await expect.element(timerBar).toBeVisible()

  // Hover over the Polaroid pauses the countdown
  await userEvent.hover(dialog.getByRole('heading'))
  await expect
    .poll(() =>
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.classList.contains('is-paused'),
    )
    .toBe(true)

  const pausedValue = Number(
    document
      .querySelector('[data-testid="flight-modal-timer"]')
      ?.getAttribute('aria-valuenow'),
  )
  await new Promise((resolve) => window.setTimeout(resolve, 350))
  const stillPausedValue = Number(
    document
      .querySelector('[data-testid="flight-modal-timer"]')
      ?.getAttribute('aria-valuenow'),
  )
  expect(Math.abs(stillPausedValue - pausedValue)).toBeLessThanOrEqual(2)

  // Closing early skips immediately to leg 2
  await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
  await expect.element(dialog).not.toBeVisible()

  const status = screen.getByRole('status')
  await expect
    .element(status.getByText(`2 / ${totalLegs}`, { exact: true }))
    .toBeVisible()
  await expect
    .element(screen.getByRole('button', { name: 'Pausar película' }))
    .toBeVisible()
}, 20000)

test('auto-closes modal when countdown finishes and stops playback on the last leg', async () => {
  await page.viewport(1280, 800)
  const screen = await mount(
    <App
      featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
      enableLocalFlagOverrides={false}
    />,
    {
      path: '/',
      network: [
        http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
          HttpResponse.json(
            createConfigCatPayload({
              [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
            }),
          ),
        ),
      ],
    },
  )

  await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

  // Jump directly to the last leg while playing
  const slider = screen.getByRole('slider', {
    name: 'Seleccionar salto de la ruta',
  })
  await userEvent.fill(slider, String(totalLegs - 1))

  // Wait for landing + modal auto-open
  const dialog = screen.getByRole('dialog')
  await expect.element(dialog, { timeout: 10000 }).toBeVisible()

  // Let the 5s countdown finish naturally -> modal closes and playback stops
  await expect.element(dialog, { timeout: 8000 }).not.toBeVisible()
  await expect
    .element(screen.getByRole('button', { name: 'Reproducir película' }))
    .toBeVisible()
}, 25000)

test('does not show countdown bar when opening a pin manually during flight mode', async () => {
  await page.viewport(1280, 800)
  const screen = await mount(
    <App
      featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
      enableLocalFlagOverrides={false}
    />,
    {
      path: '/',
      network: [
        http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
          HttpResponse.json(
            createConfigCatPayload({
              [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
            }),
          ),
        ),
      ],
    },
  )

  await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))
  const firstPin = document.getElementById(`pin-${photos[0].id}`)
  expect(firstPin).not.toBeNull()
  ;(firstPin as HTMLElement).click()

  await expect.element(screen.getByRole('dialog')).toBeVisible()
  await expect
    .element(
      screen.getByRole('progressbar', {
        name: 'Tiempo restante antes del siguiente destino',
      }),
    )
    .not.toBeInTheDocument()
})

// @ephemeral-ff: flightModeAutoModalEnabled
describe('[FF: flightModeAutoModalEnabled] flag disabled', () => {
  test('does not open Polaroid modal on landing and advances normally when flag is disabled', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={false}
      />,
      {
        path: '/',
        network: [
          http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
            HttpResponse.json(
              createConfigCatPayload({
                [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: false,
              }),
            ),
          ),
        ],
      },
    )

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

    const status = screen.getByRole('status')
    await expect
      .element(status.getByText(`2 / ${totalLegs}`, { exact: true }), {
        timeout: 12000,
      })
      .toBeVisible()
    await expect.element(screen.getByRole('dialog')).not.toBeVisible()
  }, 20000)
})
```

- [ ] **Step 2: Ejecutar toda la suite determinista**

Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
Expected: PASS (0 errores de lint/format/build/tests).

- [ ] **Step 3: QA en navegador real e informe visual HTML**

Verificar en navegador real (desktop `1280x800` e iPhone `390x844`) activando `?ff_flightModeAutoModalEnabled=true`, comprobando 0 errores de consola, teselas visibles, contraste de la barra sobre la foto, estado `.is-paused` al hacer hover y que no solapa el botón `Cerrar`.
Generar el informe comparativo antes (`master`) vs después con:
`node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/2026-12-13-flight-mode-auto-modal/index.html`

- [ ] **Step 4: Commit + CodeRabbit pre-PR + PR de Slice 2**

```bash
git add src/tests/flows/flight-mode.browser.test.tsx
git commit -m "test(flight-mode): cover auto-modal countdown, hover pause, early close and last leg"
```

Ejecutar `coderabbit review --agent --base <rama-base> --include-untracked` (sin `--use-credits`), resolver hallazgos `critical`/`major`, abrir PR referenciando `Closes #<subissue-2>` y adjuntar el enlace `file://` al informe visual.

---

## Slice 3: Retirada de la Feature Flag `flightModeAutoModalEnabled` (Obligatoria)

> **Subissue:** Slice 3 · **Dependencias:** Slice 2 mergeada, flag `flightModeAutoModalEnabled` activada a `true` en `Production Environment` (ConfigCat) y funcionalidad validada en producción antes de despachar esta slice · **Setup inicial en subworktree:** `npm ci`

### Task 3.1: Eliminar la flag del código, tests y ConfigCat

**Files:**

- Modify: `src/featureFlags/flags.ts`
- Modify: `src/hooks/useRouteAnimation.ts`
- Modify: `src/tests/flows/flight-mode.browser.test.tsx`

- [ ] **Step 1: Retirar `FLIGHT_MODE_AUTO_MODAL_ENABLED` de `src/featureFlags/flags.ts`**

Dejar `FEATURE_FLAGS = {} as const` y `DEFAULT_FEATURE_FLAGS = {} as const` vacíos (como en `master` tras la retirada de `flightModeEnabled`).

- [ ] **Step 2: Simplificar `src/hooks/useRouteAnimation.ts`**

Eliminar `LANDING_PAUSE_MS`, el import de `FEATURE_FLAGS`/`useFeatureFlag` y `autoModalEnabledRef`. Al aterrizar (`rawProgress >= 1`), abrir directamente `actions.openFlightArrivalModal(destinationPhoto)` tras `ARRIVAL_MODAL_DELAY_MS = 500` (con fallback a `goToLeg`/`setIsPlaying(false)` solo si por algún motivo defensivo `destinationPhoto` no existiera).

- [ ] **Step 3: Actualizar tests en `src/tests/flows/flight-mode.browser.test.tsx`**

Eliminar los overrides de `FLIGHT_MODE_AUTO_MODAL_ENABLED` en los tests permanentes de `flight-mode.browser.test.tsx` (ahora es el comportamiento por defecto) y borrar el bloque efímero `// @ephemeral-ff: flightModeAutoModalEnabled` (`describe('[FF: flightModeAutoModalEnabled] ...')`).

- [ ] **Step 4: Verificación determinista completa + CodeRabbit + PR de Slice 3**

Run: `npm test -- --run && npm run lint && npm run format:check && npm run build`
Expected: PASS.

```bash
git add src/featureFlags/flags.ts src/hooks/useRouteAnimation.ts src/tests/flows/flight-mode.browser.test.tsx
git commit -m "chore(flags): remove flightModeAutoModalEnabled feature flag after rollout"
```

Ejecutar `coderabbit review --agent --base master --include-untracked` (sin `--use-credits`) y abrir PR con `Closes #<subissue-3>`.

- [ ] **Step 5: Etiquetar `pending-delete` en ConfigCat y diferir el borrado al cooldown de 72h**

En la PR de Slice 3 **NO** borrar la flag en ConfigCat: etiquetarla con `pending-delete` vía MCP `configcat` anotando `retired-at: YYYY-MM-DD` y el número de PR en `hint`. El borrado definitivo (`delete-setting` o job automático) ocurre solo **después** del merge y deploy, una vez cumplidas ≥72h desde `retired-at` con **0 evaluaciones** en la telemetría `flagEvaluated` (Redis `ff:last_seen:production`) según `AGENTS.md`. Tras mergear Slice 3, cerrar la issue madre y proponer retrospectiva con `.agents/skills/retro/SKILL.md`.
