# Diseño — Modal automático con barra de cuenta atrás al aterrizar en Modo Vuelo

- **Fecha:** 2026-12-13
- **Rama base:** `alfupe/flight-mode-open-modal`
- **Estado:** Borrador para revisión

---

## 1. Contexto y Objetivo

En el Modo Vuelo actual (`useRouteAnimation.ts`), cuando el avión DC-3 completa un tramo y aterriza en el destino (`leg.to`), resalta el pin durante `LANDING_PAUSE_MS` (`1300 ms`) y pasa al siguiente tramo sin mostrar la fotografía del destino.

El objetivo de esta mejora es enriquecer la experiencia cinematográfica del Modo Vuelo:

1. Cada vez que el avión aterriza en un destino durante la reproducción automática (`isPlaying === true`), tras un breve respiro visual (`500 ms`), se abre automáticamente el modal Polaroid (`Lightbox`) con la foto de ese destino.
2. En el borde superior del marco de la fotografía aparece una barra fina de cuenta atrás (`5000 ms`) en estética vintage (rojo lacre → dorado) que se va vaciando de derecha a izquierda.
3. Cuando el usuario pasa el ratón por encima del modal o mantiene pulsado en pantalla táctil, la cuenta atrás se pausa para poder leer el comentario o ver la foto con calma; al soltar/salir, continúa desde el punto exacto donde se pausó.
4. Al vaciarse la barra —o si el usuario cierra el modal anticipadamente con `X`, clic en el backdrop o `Escape`—, el modal se cierra limpiamente y el Modo Vuelo continúa de inmediato al siguiente tramo (o finaliza la reproducción si era el último tramo).
5. La funcionalidad se desplegará inicialmente protegida por una Feature Flag de ConfigCat (`flightModeAutoModalEnabled`, default `false`), incluyendo una slice final dedicada a la retirada completa de la flag una vez validada.

---

## 2. Decisiones de Diseño (Evaluación de Feature Flag y Arquitectura)

### 2.1 Evaluación de Feature Flag (ConfigCat)

- **Decisión:** Sí requiere Feature Flag nueva.
- **Constante y clave:** `FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED = 'flightModeAutoModalEnabled'`.
- **Valor por defecto en código (`DEFAULT_FEATURE_FLAGS`):** `false` (rollout seguro / _dark launch_).
- **Configuración inicial en ConfigCat (MCP `configcat`):**
  - `Test Environment`: `true`
  - `Production Environment`: `false` (se activará tras QA y validación; posteriormente se retirará en la Slice 3).
- **Retirada obligatoria:** La Slice 3 eliminará la flag de `src/featureFlags/flags.ts`, retirará la rama condicional en `useRouteAnimation.ts`, actualizará tests/mocks y borrará la flag en ConfigCat vía MCP. La issue madre no se cerrará hasta completar y mergear la Slice 3.

### 2.2 Enfoque Arquitectónico Elegido (Enfoque A)

Se desacopla la procedencia de apertura del modal en `ExplorerProvider` (`photoModalSource: 'manual' | 'flight-auto' | null`) y se delega el reloj + progreso visual a un hook dedicado `useAutoAdvanceTimer` consumido por `Lightbox`.

**Por qué este enfoque y no otros:**

- Evita desincronización entre la barra visual y el cierre real al pausar/reanudar por hover o pulsación táctil (problema inherente a mezclar `setTimeout` con `@keyframes` CSS).
- Reutiliza `Lightbox` (estética Polaroid, `<dialog>` nativo, RWD móvil y accesibilidad) sin duplicar componentes.
- Mantiene cada archivo por debajo del límite de 150 líneas de `AGENTS.md`.

---

## 3. Diseño Detallado por Módulo

### 3.1 `ExplorerProvider` (`src/pages/ExplorerPage/components/ExplorerProvider/`)

Aprovechando este cambio, se extrae `context.ts` (contexto + hook `useExplorer`) para cumplir `react-refresh/only-export-components` sin deshabilitaciones de linter y mantener `ExplorerProvider.tsx` por debajo de 150 líneas.

- **Nuevo campo en `ExplorerState` (`types.ts`):**
  - `photoModalSource: 'manual' | 'flight-auto' | null`
- **Semántica de acciones (`ExplorerActions`):**
  - `setSelectedPhoto(photo: PhotoMetadata | null)`:
    - Si `photo !== null`: establece `selectedPhoto = photo`, `photoModalSource = 'manual'`, y pausa `isPlaying` si estaba activo (comportamiento actual al clicar un pin).
    - Si `photo === null`: establece `selectedPhoto = null`, `photoModalSource = null`.
  - `openFlightArrivalModal(photo: PhotoMetadata)`:
    - Solo actúa si `flightModeOpenRef.current && isPlayingRef.current`.
    - Establece `selectedPhoto = photo` y `photoModalSource = 'flight-auto'` **sin** pausar `isPlaying`.
  - `completeFlightModal()`:
    - Cierra el diálogo (`dialogRef.current?.close()` si `open`), limpia `selectedPhoto = null` y `photoModalSource = null`.
    - Si `flightModeOpenRef.current && isPlayingRef.current`:
      - Si `activeLegRef.current + 1 < totalLegsRef.current`: llama a `goToLeg(activeLegRef.current + 1)`.
      - Si era el último tramo: llama a `setIsPlaying(false)`.
  - **Cierre limpio en acciones de navegación/control:**
    - `closeFlightMode()`, `goToLeg()`, `nextLeg()`, `prevLeg()` y `togglePlay()` (cuando pausa) cierran cualquier modal `'flight-auto'` activo (`if (photoModalSourceRef.current === 'flight-auto') { dialogRef.current?.close(); setSelectedPhotoState(null); setPhotoModalSource(null); }`) para que nunca quede un modal abierto de un tramo anterior.

### 3.2 Integración con `Map.tsx`

- En el `useEffect` que observa `[state.selectedPhoto, state.photoModalSource, meta]`:
  - Cuando `state.selectedPhoto` es no nulo:
    - Si `state.photoModalSource === 'manual'` y `meta.mapInstance.current` existe: guarda `meta.lastMapStateRef.current` y ejecuta `map.setView([lat, lon], 10, { animate: true })` (comportamiento actual).
    - Si `state.photoModalSource === 'flight-auto'`: **no** guarda `lastMapStateRef` ni llama a `map.setView`, preservando el encuadre exacto del aterrizaje del DC-3.
    - En ambos casos, abre el diálogo con `if (dialog && !dialog.open) dialog.showModal()`.

### 3.3 Disparo al Aterrizar en `useRouteAnimation.ts`

- Constantes:
  - `LANDING_PAUSE_MS = 1300` (se mantiene mientras la flag pueda estar en `false`; se retira en Slice 3).
  - `ARRIVAL_MODAL_DELAY_MS = 500` (respiro visual entre el aterrizaje/highlight del pin y la apertura del modal).
- Consumo de la flag:
  - `const autoModalEnabled = useFeatureFlag(FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED)` (reflejado en `autoModalEnabledRef` para lectura segura dentro del callback de `requestAnimationFrame`).
- Al completarse un tramo (`rawProgress >= 1`):
  1. Dibuja `createStopDot(leg.to)` y activa `setActivePinHighlight(leg.to.id)`.
  2. Si `autoModalEnabledRef.current`:
     - Programa `landingTimerRef` con `ARRIVAL_MODAL_DELAY_MS` (`500 ms`).
     - Al cumplirse: si `!isPlayingRef.current`, no hace nada; si sigue reproduciendo, busca la `PhotoMetadata` correspondiente mediante `photosById.get(leg.to.id)` e invoca `actions.openFlightArrivalModal(photo)`.
  3. Si `!autoModalEnabledRef.current`:
     - Mantiene el `landingTimerRef` actual de `LANDING_PAUSE_MS` (`1300 ms`) que llama a `actions.goToLeg(leg.index + 1)` o `actions.setIsPlaying(false)`.
- **Modo `prefers-reduced-motion: reduce`:** Se mantiene sin cambios (dibuja el tramo estático y hace `fitBounds` sin auto-reproducir ni abrir modales automáticamente).
- **Navegación manual en pausa:** Cuando `isPlaying === false` y el usuario pulsa `Siguiente`/`Anterior` o mueve el slider, el avión vuela hasta el destino, aterriza y **no** abre el modal automáticamente.

### 3.4 Hook `useAutoAdvanceTimer` (`src/hooks/useAutoAdvanceTimer.ts`)

Hook puro y reutilizable con contrato claro:

```ts
export interface UseAutoAdvanceTimerOptions {
  active: boolean
  durationMs: number
  paused: boolean
  resetKey: string | number | null
  onComplete: () => void
}

export interface UseAutoAdvanceTimerResult {
  progress: number // 1 (lleno) -> 0 (vacío)
}
```

- Usa `requestAnimationFrame` acumulando deltas de tiempo real en `elapsedRef` solo cuando `active && !paused`.
- Al pasar `paused` de `true` a `false`, resetea `lastFrameTimeRef = null` para que el tiempo pausado nunca se sume al siguiente frame.
- Al cambiar `resetKey` o cuando `active` pasa a `false`, reinicia `elapsedRef = 0`, `completedRef = false` y `progress = 1`.
- Cuando `elapsed >= durationMs` y `!completedRef.current`: marca `completedRef.current = true`, fija `progress = 0` y llama a `onCompleteRef.current()` exactamente una vez.
- Limpia `cancelAnimationFrame` en unmount o desactivación.

### 3.5 Barra de Cuenta Atrás y Gestión de Cierre en `Lightbox`

- **Duración:** `FLIGHT_MODAL_DURATION_MS = 5000` (5 segundos).
- **Estado local en `Lightbox.tsx`:**
  - `isFlightAuto = state.selectedPhoto !== null && state.photoModalSource === 'flight-auto'`
  - `isTimerPaused` (boolean, se resetea a `false` cuando cambia `state.selectedPhoto?.id` o se cierra el modal).
- **Eventos de pausa sobre `.lightbox-wrapper` (solo activos cuando `isFlightAuto`):**
  - Ratón: `onPointerEnter` (si `e.pointerType === 'mouse'`) → `setIsTimerPaused(true)`; `onPointerLeave` (si `e.pointerType === 'mouse'`) → `setIsTimerPaused(false)`.
  - Táctil / lápiz: `onPointerDown` (si `e.pointerType !== 'mouse'`) → `setIsTimerPaused(true)`; `onPointerUp` y `onPointerCancel` → `setIsTimerPaused(false)`.
  - Cambio de pestaña / pérdida de foco al abrir Google Maps (`blur` / `visibilitychange` cuando `document.hidden`): pausa mientras la ventana no esté visible para evitar perder fotos si el usuario abre el enlace externo.
- **Cierre (`handleCloseDialog` y `onClose` nativo de `<dialog>`):**
  - Protegido contra doble ejecución (el `close()` programático dispara el evento nativo `onClose` de `<dialog>`): se verifica que `state.selectedPhoto !== null` (o un guard por ref) antes de despachar acciones.
  - Si `photoModalSource === 'flight-auto'`: invoca `actions.completeFlightModal()` (cierra y avanza al siguiente tramo al instante, o detiene reproducción en el último tramo).
  - Si `photoModalSource === 'manual'`: mantiene la lógica actual exacta (`actions.setSelectedPhoto(null)` y restaura `lastMapStateRef` si existía).
- **Diseño visual de la barra (`Lightbox.css`):**
  - Subcomponente ligero (o bloque JSX limpio) dentro de `.polaroid-photo-frame`, posicionado con `position: absolute; top: 0; left: 0; right: 0; height: 4px; z-index: 12;`.
  - Pista de fondo: `rgba(28, 18, 10, 0.45)` con `backdrop-filter: blur(2px)` para garantizar legibilidad sobre cielos claros y escenas oscuras.
  - Relleno (`.flight-modal-timer-fill`): `background: linear-gradient(90deg, var(--color-accent, #c81e1e) 0%, var(--color-gold, #d97706) 100%)`, `transform: scaleX(progress)`, `transform-origin: left center`, `will-change: transform`.
  - Estado `.is-paused`: ligera reducción de opacidad (`opacity: 0.72`) y sutil brillo dorado (`box-shadow: 0 0 8px rgba(217, 119, 6, 0.65)`) para confirmar visualmente que el temporizador está detenido.
  - Accesibilidad: `role="progressbar"`, `aria-label="Tiempo restante antes del siguiente destino"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={Math.round(progress * 100)}`.
  - En móvil (`max-width: 640px`): misma posición superior con altura `4px`, sin solapar el botón cerrar (`top: 10px; right: 10px`).

---

## 4. Casos Borde y Manejo de Errores

| Escenario                                                                                            | Comportamiento esperado                                                                                                                     |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Flag `flightModeAutoModalEnabled === false`                                                          | Comportamiento 100% idéntico al actual (`1300 ms` de pausa en aterrizaje, sin abrir modal).                                                 |
| Usuario cierra modal auto con `X`, backdrop o `Escape`                                               | Cierra el modal y avanza inmediatamente al siguiente tramo (o para `isPlaying` en el último tramo). Sin doble disparo por `dialog.onClose`. |
| Último tramo de la ruta (`leg.index === legs.length - 1`)                                            | Abre el modal de la última foto con timer de 5 s; al vaciarse (o cerrarse antes), cierra el modal y pone `isPlaying = false`.               |
| Usuario hace clic manual en un pin durante Modo Vuelo                                                | Pausa el Modo Vuelo (`isPlaying = false`), abre el modal en modo `'manual'` **sin** barra de timer y hace zoom al pin como hoy.             |
| Usuario navega con `prev`/`next`/slider estando en pausa                                             | El avión vuela al tramo seleccionado y aterriza sin abrir el modal automáticamente.                                                         |
| Usuario pulsa `Cerrar modo vuelo` mientras el modal auto está abierto (o durante el delay de 500 ms) | Cancela `landingTimerRef`, cierra el `<dialog>` y limpia `selectedPhoto` y `photoModalSource`.                                              |
| Usuario mantiene ratón encima / dedo pulsado en la Polaroid                                          | El progreso se congela exactamente en su porcentaje actual y se reanuda desde ahí al retirar el cursor/dedo.                                |

---

## 5. Estrategia de Testing y QA Visual

### 5.1 Tests en Navegador Real (`@yabbadabbadev/pepito` + Vitest Browser Mode)

En `src/tests/flows/flight-mode.browser.test.tsx` (y tests de `feature-flags.browser.test.tsx` donde aplique):

1. **Flag apagada (`flightModeAutoModalEnabled: false`):** Al aterrizar en reproducción, el modal **no** se abre y avanza al siguiente tramo tras la pausa normal.
2. **Flag encendida (`flightModeAutoModalEnabled: true`):**
   - Al aterrizar en reproducción automática, se abre el `<dialog>` con la foto de destino y una `progressbar` visible.
   - Al hacer hover (`pointerenter`) sobre la Polaroid, la barra se pausa (su `aria-valuenow` se mantiene estable mientras está en hover) y al salir continúa vaciándose.
   - Al cerrar manualmente el modal auto (`Cerrar` / `Escape`), el modal desaparece y el Modo Vuelo avanza de inmediato al siguiente tramo (`2 / N`).
   - Al dejar que la barra se vacíe completamente, el modal se cierra solo y avanza al siguiente tramo.
   - En el último tramo, al vaciarse o cerrarse, el modal se cierra y el botón vuelve a `Reproducir película` (`isPlaying = false`).
   - Al clicar un pin manualmente durante el Modo Vuelo, el vuelo se pausa y el modal **no** muestra `progressbar`.
   - En navegación manual estando en pausa (`next`/`prev`/slider), el modal no se abre automáticamente.

### 5.2 QA Visual en Navegador Real

- Verificación en desktop (`1280x800`) e iPhone (`390x844`) con 0 errores de consola y teselas visibles.
- Informe comparativo HTML antes (`master`) vs después generado con `node scripts/generate-visual-report.mjs` en `visual-tests/2026-12-13-flight-mode-auto-modal/index.html`, incluyendo capturas del modal Polaroid con barra activa y en estado pausado.

---

## 6. Descomposición en Slices (Orquestación en Orca)

Cada slice corresponde a 1 subissue en GitHub, 1 subworktree en Orca y 1 PR:

1. **Slice 1 — Feature Flag ConfigCat + Estado del modal en `ExplorerProvider` y `Map`:**
   - Añadir `FLIGHT_MODE_AUTO_MODAL_ENABLED` en `src/featureFlags/flags.ts` (default `false`) y crearla en ConfigCat (`Test = true`, `Production = false`) vía MCP.
   - Extraer `context.ts` en `ExplorerProvider`, añadir `photoModalSource`, `openFlightArrivalModal`, `completeFlightModal` y limpieza en acciones de control.
   - Actualizar `Map.tsx` para omitir `setView(..., 10)` y `lastMapStateRef` cuando `photoModalSource === 'flight-auto'`.
   - Verificar tests existentes en verde + lint/format/build.
2. **Slice 2 — `useAutoAdvanceTimer`, barra de cuenta atrás en `Lightbox` y disparo en `useRouteAnimation`:**
   - Implementar `src/hooks/useAutoAdvanceTimer.ts`.
   - Integrar la barra de progreso, pausa por hover/pulsación y cierre-avance en `Lightbox.tsx` / `Lightbox.css`.
   - Conectar `useRouteAnimation.ts` a la flag `FLIGHT_MODE_AUTO_MODAL_ENABLED` con `ARRIVAL_MODAL_DELAY_MS = 500`.
   - Añadir suite de tests en navegador real (`flight-mode.browser.test.tsx`) y generar informe de QA visual desktop + iPhone.
3. **Slice 3 — Retirada de la Feature Flag `flightModeAutoModalEnabled`:**
   - Eliminar `FLIGHT_MODE_AUTO_MODAL_ENABLED` de `src/featureFlags/flags.ts`, `useRouteAnimation.ts` (retirando el fallback `LANDING_PAUSE_MS`) y tests/mocks.
   - Borrar la flag en ConfigCat vía MCP `configcat`.
   - Verificar tests/lint/format/build y cerrar la issue madre.
