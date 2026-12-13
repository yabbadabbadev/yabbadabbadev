# Modo Vuelo v3: Ritmo Cinemático, Zoom Continuo Adaptativo y Avión Vintage DC-3

**Fecha:** 2026-12-13  
**Estado:** Aprobado para planificación e implementación multi-slice  
**Rama de trabajo madre:** `alfupe/improve-flight-mode-2`

---

## 1. Contexto y Objetivos

El Modo Vuelo v2 resolvió la legibilidad de rutas con un salto `A → B` a la vez y un dock interactivo con transporte y slider. Sin embargo, al usarlo con el catálogo real de fotos (`src/photos-metadata.json`), presenta cuatro oportunidades claras de mejora:

1. **Ritmo demasiado rápido:** Con duraciones de `1600–2600 ms` y pausa de `750 ms`, los vuelos pasan demasiado deprisa para disfrutar el recorrido.
2. **Cambios de zoom bruscos y estáticos:** `Map.tsx` usa `zoomSnap: 0.25` y `useRouteAnimation.ts` fija un único `legZoom` por salto sin transición. El zoom salta abruptamente al empezar cada tramo y nunca se acerca en origen/destino ni se aleja durante el crucero.
3. **Pines solapados en saltos cercanos:** Para tramos muy cortos del catálogo real (Tenerife Taganana → Roque de las Bodegas `7.4 km`, La Palma `33 km`, Sri Lanka `66–78 km`), un zoom fijo `9.5` o un zoom out en crucero apila los pines polaroid unos encima de otros.
4. **Avión sencillo:** El SVG actual (`38×38`) es una silueta plana básica; merece un avión vintage de expedición (estilo DC-3 / Indiana Jones) con sombra proyectada dinámica según la altitud del vuelo.

---

## 2. Arquitectura Propuesta (Enfoque A)

Unificamos posición, zoom continuo, encuadre por `bounds` y efecto de altitud del avión dentro del mismo loop `requestAnimationFrame`:

```mermaid
flowchart LR
  subgraph Map["Map.tsx (Viewport continuo)"]
    M1["zoomSnap: 0, zoomDelta: 0.5"]
    M2["maplibreGL updateInterval: 16ms"]
  end

  subgraph Geometry["routeGeometry.ts (Puro / Testeable en Node)"]
    G1["computeLegDurationMs (3500–5500ms)"]
    G2["computeFlightZoomProfile(distanceKm, minZoom, fitZoom)"]
    G3["sampleArcPoint(arc, easedProgress)"]
    G4["evaluateFlightFrame(progress, profile, startZoom)"]
  end

  subgraph Layers["routeLayers.ts + Map.css (Avión DC-3)"]
    L1["createPlaneIcon (52x52 SVG + sombra)"]
    L2["updatePlaneTransform(marker, bearing, altitude, bankDeg)"]
  end

  subgraph Engine["useRouteAnimation.ts"]
    E1["getBoundsZoom(legBounds, padding)"]
    E2["requestAnimationFrame loop"]
    E3["map.setView(cameraCenter, zoom, animate: false)"]
  end

  Map --> Engine
  E1 --> G2
  G1 --> E2
  G2 --> G4
  G3 --> E2
  G4 --> E2
  E2 --> E3
  E2 --> L2
```

---

## 3. Diseño Detallado

### 3.1. Soporte de Zoom Continuo en `Map.tsx`

- Cambiar `zoomSnap` de `0.25` a `0` en `L.map(...)`, manteniendo `zoomDelta: 0.5` para que los botones `+/-` sigan avanzando en incrementos cómodos de `0.5`.
- Pasar `updateInterval: 16` a `L.maplibreGL({ style, attribution, updateInterval: 16 })` para reducir el throttling por defecto (`32ms`) y mantener sincronizado el mapa vectorial WebGL con la animación a 60 fps.
- `computeMinCoverZoom` (`src/utils/mapViewport.ts`) no cambia: sigue garantizando que el mapa cubra verticalmente el viewport sin bandas vacías.

### 3.2. Geometría, Ritmo y Perfil de Zoom Adaptativo (`src/utils/routeGeometry.ts`)

1. **Ritmo cinemático pausado:**
   - `computeLegDurationMs(distanceKm)`: interpola linealmente entre **`3500 ms`** (cortos) y **`5500 ms`** (largos `>= 10000 km`).
   - Pausa de aterrizaje en destino (`LANDING_PAUSE_MS` en `useRouteAnimation.ts`): **`1300 ms`**.
   - Resolución del arco (`ARC_STEPS`): **`96`** puntos (antes `56`).

2. **Interpolación continua sobre el arco (`sampleArcPoint`):**
   - En lugar de redondear `eased * (arc.length - 1)` al índice más cercano (lo que produce micro-saltos a velocidad lenta), `sampleArcPoint(arc, eased)` devuelve:
     - `point: [number, number]`: interpolación lineal exacta entre los dos vértices adyacentes.
     - `drawnPoints: [number, number][]`: prefijo del arco hasta el vértice anterior + `point` exacto actual.
     - `bearing: number`: rumbo calculado entre el punto anterior y el siguiente en la tangente local.
     - `bankDeg: number`: inclinación lateral suave (`[-8, 8]` grados) proporcional al cambio de rumbo local, atenuada al despegar y aterrizar.

3. **Perfil de zoom adaptativo por `bounds` (`computeFlightZoomProfile`):**
   - Entrada: `{ distanceKm: number; minZoom: number; fitZoom: number }`, donde `fitZoom` se obtiene en el hook a partir de `map.getBoundsZoom(legBounds, false, padding)` acotado a `[minZoom, MAX_FIT_ZOOM = 13.5]`.
   - Salida (`FlightZoomProfile`): `{ endpointZoom, cruiseZoom, isShortHop }`.
   - **Vuelos cortos (`distanceKm < 120` km — p. ej. Tenerife `7.4 km`, La Palma `33 km`, Sri Lanka `66–78 km`):**
     - `isShortHop = true`
     - `endpointZoom = clamp(fitZoom, Math.max(minZoom, 8.5), 13.5)`
     - `cruiseZoom = Math.max(minZoom, endpointZoom - 0.35)`
     - Efecto: ambos pines quedan siempre separados y legibles; el zoom apenas respira `0.35` niveles hacia fuera en mitad del salto.
   - **Vuelos medios y largos (`distanceKm >= 120` km):**
     - `isShortHop = false`
     - `endpointZoom = clamp(Math.max(fitZoom + 2.2, 8.8), Math.max(minZoom, 8.8), 10.2)`
     - `cruiseZoom = Math.max(minZoom, Math.max(endpointZoom - 4.0, Math.min(endpointZoom - 1.2, fitZoom + 0.4)))`
     - Efecto: despega cerca (`~8.8–10.2`), se aleja suavemente hasta un crucero panorámico adaptado al viewport y la distancia (con caída máxima de `4.0` niveles para mantener detalle geográfico en vuelos de `10.000 km`), y vuelve a acercarse suavemente al aterrizar.

4. **Evaluación frame-a-frame (`evaluateFlightFrame`):**
   - Curva de altitud: `altitude = Math.pow(Math.sin(Math.PI * progress), 1.35)` (`0` en despegue, `1` en crucero `progress = 0.5`, `0` en aterrizaje).
   - Zoom ideal del tramo: `idealZoom = endpointZoom - altitude * (endpointZoom - cruiseZoom)`.
   - **Handoff sin cortes desde `startZoom`:** si la cámara arranca desde un zoom distinto (p. ej. al pasar de un vuelo intercontinental a un salto de 7 km o al mover el slider), mezclamos `startZoom` hacia `idealZoom` con `smoothstep(0, 0.25, progress)`:
     `zoom = Math.max(minZoom, startZoom + (idealZoom - startZoom) * handoff)` durante el primer 25% y `idealZoom` el resto del tramo.
   - **Centro de cámara:**
     - En `isShortHop === true`: mezcla suave entre el punto medio del arco (`boundsCenter`) y la posición del avión (peso `0.7` centro + `0.3` avión) para mantener siempre encuadrados origen y destino sin desplazar los pines fuera de pantalla.
     - En `isShortHop === false`: sigue directamente la posición continua del avión.

### 3.3. Avión Vintage de Expedición DC-3 (`src/hooks/routeLayers.ts` + `Map.css`)

- Marcador `DivIcon` de `56×56` (`iconAnchor: [28, 28]`) compuesto por dos capas dentro del contenedor:
  1. **Sombra proyectada (`.route-plane-shadow`):** silueta oscura suave (`rgba(43, 29, 18, 0.34)` con `blur`) que se desplaza y atenúa dinámicamente según `altitude`:
     - En tierra (`altitude = 0`): offset `(2px, 3px)`, escala `0.90`, opacidad `0.34`.
     - En crucero (`altitude = 1`): offset `(10px, 14px)`, escala `0.80`, opacidad `0.18`.
  2. **Avión DC-3 (`.route-plane-rotator` / `.route-plane-svg`):** SVG detallado estilo expedición con:
     - Fuselaje crema pergamino (`#f7efe0`) con perfil aerodinámico y contorno tinta sepia (`#2b1d12`).
     - Alas cónicas con franjas carmesí (`#c81e1e`) y detalles estructurales sutiles.
     - Cabina acristalada oscura en proa y estabilizador de cola con acento carmesí.
     - Dos góndolas de motor en las alas con discos de hélice animados suavemente mediante CSS (`@keyframes prop-spin`), desactivados en `@media (prefers-reduced-motion: reduce)`.
- `updatePlaneTransform(marker, { bearing, altitude, bankDeg })` actualiza en cada frame la rotación (`bearing`), escala de altitud (`0.94 + altitude * 0.22`), ligera inclinación (`skewX` / `rotate`) y el desplazamiento de la sombra.

### 3.4. Accesibilidad (`prefers-reduced-motion: reduce`)

- Sin loop `requestAnimationFrame`: dibuja el arco completo, ambos puntos de parada, destaca el pin de destino y encuadra `legBounds` con `map.fitBounds(legBounds, { padding, maxZoom: 13.5, animate: false })` para garantizar que origen y destino queden siempre visibles y separados.
- Las animaciones CSS de las hélices quedan deshabilitadas bajo `prefers-reduced-motion: reduce`.

---

## 4. Plan de Slices (Orquestación en Orca)

Esta feature toca tres bloques funcionales diferenciados y se ejecuta como **3 slices en secuencia/paralelo** (`1 slice = 1 subissue = 1 subworktree = 1 PR`):

| Slice       | Alcance                                                                                                                                                                                                             | Dependencia                                        | Verificación principal                                                                            |
| :---------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | :------------------------------------------------- | :------------------------------------------------------------------------------------------------ |
| **Slice 1** | Motor de geometría, pacing (`3.5s–5.5s`), `sampleArcPoint`, `computeFlightZoomProfile` y `evaluateFlightFrame` en `src/utils/routeGeometry.ts` + tests unitarios en `src/pages/__tests__/routeGeometry.test.ts`     | Ninguna (base `master`)                            | `npm test -- --run --project node`                                                                |
| **Slice 2** | Avión vintage DC-3, sombra dinámica y `updatePlaneTransform` en `src/hooks/routeLayers.ts` + estilos en `src/pages/ExplorerPage/components/Map/Map.css`                                                             | Ninguna (base `master`, paralelizable con Slice 1) | `npm run lint && npm run build`                                                                   |
| **Slice 3** | Integración de cámara continua (`zoomSnap: 0`, `updateInterval: 16`) en `Map.tsx` y `useRouteAnimation.ts` + tests browser con `@yabbadabbadev/pepito` (`flight-mode.browser.test.tsx`) + QA visual desktop & móvil | Depende de Slice 1 y Slice 2                       | `npm test -- --run`, `npm run lint && npm run format:check && npm run build`, informe visual HTML |
