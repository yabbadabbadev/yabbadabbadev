# Diseño: Mapa Full-Viewport en Móvil y Modo Vuelo v2

**Fecha:** 2026-12-12
**Rama:** `alfupe/improve-flight-mode`
**Estado:** Aprobado para planificación

---

## 1. Contexto y Problemas a Resolver

1. **Barras horizontales en móvil vertical (`390×844`):**
   - Al cargar la aplicación en un dispositivo móvil vertical, `Map.tsx` ejecuta `map.fitBounds(bounds, { padding: [50, 50] })` sobre pines repartidos desde Colombia (`-75.7°`) hasta China (`+116.0°`).
   - Para encajar ~192° de longitud en `290px` útiles, Leaflet baja a **zoom 1**, donde la altura completa del planeta en proyección Web Mercator es `256 * 2^1 = 512px`, inferior a los `844px` del viewport. Esto deja ~`166px` de barras horizontales vacías (pergamino sin mapa) arriba y abajo.
   - Además, sin `maxBounds` vertical, el usuario puede arrastrar el mapa por encima/debajo de los polos exponiendo esas mismas franjas.

2. **Modo Vuelo actual poco legible y demasiado alejado:**
   - `useRouteAnimation.ts` acumula todas las polilíneas (`committedPoints`) en el mapa, generando una telaraña de líneas rojas cruzadas conforme avanzan los saltos.
   - Cada tramo encuadra simultáneamente origen y destino con `fitBounds(legBounds, { maxZoom: 6 })`, lo que en vuelos intercontinentales (p. ej. Colombia → Suiza o Tenerife → China) cae a zoom 2–3 y hace que el avión resulte diminuto y pierda impacto cinematográfico.
   - El control actual solo ofrece `Iniciar / Detener / Repetir / Limpiar`, sin forma de navegar salto a salto ni de usar un slider de tramos junto a la reproducción continua ("película").

---

## 2. Objetivos

- **Cobertura 100% del viewport en cualquier orientación y tamaño de pantalla:** Cero barras horizontales arriba/abajo al cargar, al hacer zoom-out o al arrastrar verticalmente.
- **Modo Vuelo v2 cinematográfico (saltos A → B):**
  - Mostrar **una única línea roja activa** por salto (del origen `A` al destino `B`); al pasar al siguiente salto, el antiguo `B` pasa a ser el nuevo `A` y se limpia la línea anterior.
  - **Cámara seguidora cercana** a 60fps con zoom adaptado a la distancia del salto, y breve pausa al aterrizar destacando el pin de destino.
  - **Dock desplegable inferior** con Play/Pausa ("reproducir la película"), Anterior/Siguiente (`‹` / `›`), slider discreto de saltos (`1..N`), etiqueta del salto actual y botón Cerrar (`×`).

---

## 3. Diseño Detallado

### 3.1. Mapa Full-Viewport sin Barras (`Map.tsx` + utilidad `mapViewport.ts`)

1. **Cálculo de `minZoom` dinámico:**
   - Nueva función pura `computeMinCoverZoom(viewportHeight: number, tileSize = 256, snapStep = 0.25): number` en `src/utils/mapViewport.ts`:
     - Si `viewportHeight <= 0`, devuelve `2`.
     - Calcula `raw = Math.log2(viewportHeight / tileSize)`.
     - Redondea hacia arriba al múltiplo de `snapStep` más cercano (`Math.ceil(raw / snapStep) * snapStep`) y garantiza un mínimo absoluto de `1.5` (en `844px` devuelve `1.75`, altura Mercator `≈ 861px > 844px`; en `1080px` devuelve `2.25`).
2. **Configuración de Leaflet en `Map.tsx`:**
   - `zoomSnap: 0.25`, `zoomDelta: 0.5`.
   - `minZoom: computeMinCoverZoom(containerHeight)`.
   - `maxBounds: L.latLngBounds(L.latLng(-85, -Infinity), L.latLng(85, Infinity))` con `maxBoundsViscosity: 1.0` y `worldCopyJump: true`.
   - Al aplicar `minZoom` antes de `map.fitBounds(bounds, { padding: [50, 50] })`:
     - En desktop panorámico siguen cabiendo todos los pines.
     - En móvil vertical el zoom queda acotado a `minZoom`, centrando el encuadre en el núcleo de los pines (Europa/Atlántico) con pan horizontal fluido hacia América y Asia y **cero barras**.
3. **Adaptación a cambios de tamaño / orientación:**
   - `ResizeObserver` sobre `meta.mapRef.current` (con fallback seguro si no existe en entornos de test) que actualiza `map.setMinZoom(nextMinZoom)` y, si `map.getZoom() < nextMinZoom`, aplica `map.setZoom(nextMinZoom, { animate: false })`.

---

### 3.2. Geometría y Parámetros de Cámara (`src/utils/routeGeometry.ts`)

Ampliar `routeGeometry.ts` con tipos y funciones puras deterministas:

- **`RouteLeg`**:
  ```ts
  export interface RouteLeg {
    index: number
    from: RouteStop
    to: RouteStop
    distanceKm: number
    arc: [number, number][]
    label: string // p.ej. "2025 · Tenerife → China"
  }
  ```
- **`buildRouteLegs(stops: RouteStop[], arcSteps = 56): RouteLeg[]`**:
  - Construye los `N = stops.length - 1` tramos consecutivos `stops[i] -> stops[i + 1]`, calculando `distanceKm = haversineKm(from, to)`, `arc = interpolateRouteArc(from, to, arcSteps)` y `label = `${to.year} · ${from.label} → ${to.label}``.
- **`computeLegZoom(distanceKm: number, minZoom: number): number`**:
  - Zoom cercano y legible según longitud del salto, siempre `>= minZoom`:
    - `distanceKm < 150`: `9.5` (saltos locales: Tenerife ↔ La Palma, Kandy ↔ Ella)
    - `distanceKm < 800`: `7.5` (saltos regionales cortos)
    - `distanceKm < 2500`: `6.25` (saltos europeos / continentales)
    - `distanceKm >= 2500`: `5.25` (vuelos intercontinentales: el avión y el relieve/países se ven claramente mientras cruza)
- **`computeLegDurationMs(distanceKm: number): number`**:
  - Duración suave entre `1600ms` (saltos cortos) y `2600ms` (vuelos largos intercontinentales), para que los saltos cortos no vayan demasiado lentos ni los largos resulten eternos.

---

### 3.3. Estado de Sesión de Vuelo (`ExplorerProvider`)

Reemplazar el estado binario anterior (`routeStatus: 'idle' | 'playing' | 'completed'`) por un modelo de sesión explícito en `ExplorerProvider/types.ts` y `ExplorerProvider.tsx`:

- **Estado (`ExplorerState`)**:
  - `selectedPhoto: PhotoMetadata | null`
  - `flightModeOpen: boolean` (si el dock y el modo vuelo están activos)
  - `isPlaying: boolean` (si la película avanza automáticamente de salto en salto)
  - `activeLegIndex: number` (`0..totalLegs - 1`)
  - `legPlayRequestId: number` (contador incremental para disparar la animación del salto actual al pulsar slider, `‹`, `›` o repetir)
  - `totalLegs: number`
  - `currentLegLabel: string | null`
- **Acciones (`ExplorerActions`)**:
  - `openFlightMode()`: abre el dock, fija `activeLegIndex = 0`, `isPlaying = true`, incrementa `legPlayRequestId`.
  - `closeFlightMode()`: cierra el dock (`flightModeOpen = false`), `isPlaying = false`, limpia `currentLegLabel` y restaura la vista general (`fitBounds` respetando `minZoom`).
  - `togglePlay()`:
    - Si está en play → pausa (`isPlaying = false`).
    - Si está en pausa → activa play (`isPlaying = true`); si ya había terminado el último salto, reinicia desde `0`; incrementa `legPlayRequestId`.
  - `goToLeg(index: number)`: acota `index` a `[0, totalLegs - 1]`, fija `activeLegIndex = index` e incrementa `legPlayRequestId` (mantiene `isPlaying` actual: si estaba en pausa, anima solo ese salto y se detiene al llegar a B; si estaba en play, continúa la película desde ese salto).
  - `nextLeg()` / `prevLeg()`: atajos sobre `goToLeg(activeLegIndex ± 1)`.
  - `setTotalLegs(count: number)` / `setCurrentLegLabel(label: string | null)` / `setIsPlaying(playing: boolean)`.
  - Al seleccionar una foto (`setSelectedPhoto(photo)` con `photo !== null`): si `isPlaying` es `true`, pausa la película (`isPlaying = false`) sin cerrar el dock para que el usuario pueda inspeccionar la foto y retomar después.

---

### 3.4. Motor de Animación A → B (`useRouteAnimation.ts` + `routeLayers.ts`)

1. **Una sola línea activa:**
   - Al entrar en el efecto para `(flightModeOpen, activeLegIndex, legPlayRequestId)`:
     - Si `!flightModeOpen`: limpia capas (`layerGroupRef`), quita clase `.active` de todos los pines y devuelve el mapa a `meta.boundsRef.current` (si existe).
     - Si `flightModeOpen`: limpia la capa anterior, toma `leg = legs[activeLegIndex]`, actualiza `currentLegLabel`.
2. **Renderizado y seguimiento de cámara:**
   - Dibuja el punto de origen `A` (`createStopDot(leg.from)`), una única polilínea roja (`ROUTE_POLYLINE_OPTIONS`) iniciada en `A`, y el marcador de avión (`createPlaneIcon(initialBearing)` con icono ligeramente más legible `38×38`).
   - Calcula `legZoom = computeLegZoom(leg.distanceKm, map.getMinZoom())` y `durationMs = computeLegDurationMs(leg.distanceKm)`.
   - Posiciona la cámara inicialmente en `A` a `legZoom` (`map.setView([leg.from.lat, leg.from.lon], legZoom, { animate: false })`).
   - En cada frame (`requestAnimationFrame`):
     - Interpola `progress = easeInOutCubic(elapsed / durationMs)` (aceleración al despegar y frenada suave al aterrizar).
     - Actualiza la polilínea solo con los puntos del arco actual (`leg.arc.slice(0, pointIdx + 1)`).
     - Mueve el avión a `currPt`, actualiza su rumbo (`updatePlaneRotation`) y sigue al avión con `map.setView(currPt, legZoom, { animate: false })`.
3. **Aterrizaje en B y transición al siguiente salto:**
   - Al alcanzar `progress === 1`:
     - Añade el punto de destino `B` (`createStopDot(leg.to)`), deja el arco A → B completo visible y destaca el pin polaroid correspondiente a `leg.to.id` añadiendo temporalmente la clase `.active`.
     - Mantiene una pausa de aterrizaje de `750ms` (`setTimeout` limpio en cleanup).
     - Si sigue `isPlaying === true`:
       - Si `activeLegIndex + 1 < legs.length`: avanza a `goToLeg(activeLegIndex + 1)`.
       - Si era el último salto: fija `isPlaying = false` (queda en el último destino con el botón listo para repetir o mover el slider).
4. **Accesibilidad (`prefers-reduced-motion`):**
   - Dibuja directamente el arco A → B completo, los puntos A y B, destaca el pin de B y centra el mapa en B a `legZoom` sin animación por frames.

---

### 3.5. Interfaz del Dock Desplegable (`RouteControls.tsx` + `RouteControls.css`)

- **Estado cerrado (`!flightModeOpen`):**
  - Un único botón pill flotante abajo a la izquierda (`data-testid="route-open-btn"`): icono avión + `"Modo vuelo"`.
- **Estado abierto (`flightModeOpen`):**
  - Dock flotante compacto en pergamino cálido (`#f7efe0` con borde tinta/sepia y sombra sutil, coherente con el mapa vintage), ubicado en la zona inferior izquierda/central con margen seguro para no solapar el control de zoom (`bottomright`) ni la atribución de Leaflet en móvil (`390×844`):
    - **Fila superior:**
      - Indicador de progreso y tramo (`data-testid="route-leg-badge"`): `3 / 15 · 2025 · Tenerife → China` (con `text-overflow: ellipsis`).
      - Botón cerrar (`×`, `aria-label="Cerrar modo vuelo"`, `data-testid="route-close-btn"`).
    - **Fila inferior (transporte + slider):**
      - Botón **Anterior (`‹`)** (`data-testid="route-prev-btn"`, deshabilitado en salto `0`).
      - Botón **Play / Pausa** (`data-testid="route-play-btn"`, alterna icono/estado `aria-label="Pausar película"` / `"Reproducir película"`).
      - Botón **Siguiente (`›`)** (`data-testid="route-next-btn"`, deshabilitado en el último salto).
      - **Slider nativo estilizado** (`<input type="range" min={0} max={totalLegs - 1} step={1} value={activeLegIndex} />`, `data-testid="route-leg-slider"`, `aria-label="Seleccionar salto de la ruta"`) con pista vintage y thumb rojo carmesí `#c81e1e` (área táctil `>= 44px` en móvil).

---

## 4. Plan de Verificación

1. **Tests unitarios (TDD con Vitest):**
   - `mapViewport.test.ts`: cálculo de `computeMinCoverZoom` para móvil (`667px`, `844px`), tablet y desktop.
   - `routeGeometry.test.ts`: `buildRouteLegs`, `computeLegZoom`, `computeLegDurationMs`.
   - `ExplorerProvider.test.tsx`: ciclo de vida de `openFlightMode`, `closeFlightMode`, `togglePlay`, `goToLeg`, `nextLeg`, `prevLeg` y pausa al abrir Lightbox.
   - `useRouteAnimation.test.tsx`: limpieza de línea anterior (solo 1 polilínea activa por salto), seguimiento de cámara (`setView` con zoom cercano), pausa en aterrizaje, avance automático en modo película y soporte `prefers-reduced-motion`.
   - `RouteControls.test.tsx`: render cerrado vs abierto, interacción con Play/Pausa, `‹ / ›`, slider y cierre.
   - `Map.test.tsx`: configuración de `minZoom`, `maxBounds`, `zoomSnap` y `ResizeObserver`.
2. **Checks de calidad:**
   - `npm test -- --run`
   - `npm run lint && npm run build`
3. **QA en navegador real e informe visual HTML:**
   - Capturas antes (`master`) vs después (rama `alfupe/improve-flight-mode`) en desktop (`1440×900`) e iPhone (`390×844` vertical):
     - Vista inicial en móvil vertical (sin barras horizontales).
     - Modo vuelo abierto en mitad de un salto A → B (una única línea roja, avión cercano, dock con slider visible y sin solapes).
   - 0 errores de consola y teselas vectoriales visibles.
   - Informe generado con `node scripts/generate-visual-report.mjs` en `visual-tests/2026-12-12-mobile-viewport-flight-mode-v2/index.html`.
