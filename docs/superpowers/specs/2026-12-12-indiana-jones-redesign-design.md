# Diseño: Rediseño Indiana Jones ("Jump Around")

**Fecha:** 2026-12-12
**Estado:** Aprobado por el usuario
**Alcance:** Transformación estética y experiencial completa de _Jump Around_ a un mapa de expedición estilo _Indiana Jones_ (mapa antiguo sin API key, logo aventurero, pines mini-polaroid con chincheta roja, modal Polaroid clásico y ruta roja animada bajo demanda con avión vintage).

---

## 1. Objetivos y Restricciones

1. **Estética Indiana Jones fiel a las referencias:**
   - Mapa en tonos pergamino/tierra cálidos (`#e6cfa0` / `#d9b982`) con océanos azul-verdoso envejecido (`#8eb7b3`), fronteras en sepia (`#6e4b2a`) y tipografía oscura de tinta (`#362211`).
   - **Cero API keys:** Mantener `DEC-001` y `DEC-004` usando tiles vectoriales gratuitos de OpenFreeMap con `@maplibre/maplibre-gl-leaflet` y el worker explícito de `maplibre-gl`.
2. **Logo "Jump Around":**
   - `<h1>` semántico con tipografía de aventura inclinada (`Bangers`), degradado vertical amarillo-ámbar-rojo (`#ffe047` → `#f59e0b` → `#c81e1e`), trazo negro grueso y sombra 3D sólida.
   - Responsive en desktop y móvil (`390x844` / `375x667`), respetando `safe-area-inset`.
3. **Pines Mini-Polaroid con chincheta roja:**
   - Sustituir los círculos blancos por miniaturas tipo Polaroid crema con una chincheta roja carmesí superior y leve inclinación alterna (`-3deg` / `+3deg`), enderezándose y elevándose al hacer hover o seleccionar.
4. **Modal Polaroid clásico:**
   - Marco Polaroid en papel fotográfico cálido (`#faf6ee`) con pie inferior ancho.
   - Lugar y comentario escritos en tipografía manuscrita (`Caveat`), y sello discreto de expedición en la base con fecha, latitud/longitud (`JetBrains Mono`) y enlace a Google Maps.
   - Cierre con botón `×` (mínimo `44x44px` en móvil), tecla `Escape` y clic en el backdrop.
5. **Ruta roja animada bajo demanda:**
   - Por defecto, navegación libre del mapa sin overlays intrusivos.
   - Botón responsive compacto en la esquina inferior izquierda para iniciar/detener/limpiar la animación cronológica (`2024 → 2026`).
   - Al reproducir: ordena las fotos por `date` ascendente, agrupa paradas duplicadas en coordenadas idénticas (< 1 km), traza arcos geodésicos suaves en rojo carmesí (`#c81e1e`) con puntos en cada parada y anima un avión vintage SVG orientado al rumbo (`bearing`) con un indicador de etapa (`año · origen → destino`).
   - Respeta `prefers-reduced-motion: reduce` (muestra la ruta completa al instante sin animación continua).
   - Al pulsar cualquier pin durante la animación, la ruta se detiene limpiamente y abre la Polaroid.
6. **Sin emojis en código/UI:** Todos los iconos (avión, brújula/play, stop, limpiar, cerrar) son SVG limpios.
7. **Coherencia en `/upload` (`DEC-003`):** Se conserva oculto en el header pero accesible por URL directa, armonizado con la nueva paleta pergamino/sepia (eliminando gradientes morados heredados).

---

## 2. Arquitectura y Límites de Componentes

```mermaid
graph TD
    EP[ExplorerPage] --> PR[ExplorerProvider]
    PR --> MAP[Map]
    PR --> HDR[Header]
    PR --> RC[RouteControls]
    PR --> LB[Lightbox Polaroid]

    MAP --> VMS[vintageMapStyle.ts]
    MAP --> URA[useRouteAnimation hook]
    URA --> RG[routeGeometry.ts]
    RC --> PR
```

### Decisiones clave de diseño

- **Estilo del mapa sin API key (`DEC-005`):** En `src/pages/ExplorerPage/components/Map/vintageMapStyle.ts` se define `loadVintageMapStyle()` que obtiene `https://tiles.openfreemap.org/styles/positron`, transforma en memoria los colores de sus capas (`background`, `water`, `landcover`, `park`, `boundary`, `road`, `symbol`) a la paleta de mapa antiguo pergamino/tierra y devuelve el objeto `StyleSpecification` a `L.maplibreGL({ style })`. Si el `fetch` fallase en algún entorno offline/degradado, cae con elegancia a la URL `https://tiles.openfreemap.org/styles/positron` sin romper el mapa.
- **Desacoplamiento de la ruta animada:**
  - `src/utils/routeGeometry.ts`: funciones puras y 100% testables en Vitest (`buildChronologicalStops`, `interpolateGreatCircle`, `calculateBearing`).
  - `src/hooks/useRouteAnimation.ts`: encapsula el estado del ciclo `requestAnimationFrame`, las capas Leaflet (`L.polyline`, `L.circleMarker`, marcador SVG del avión) y la limpieza en desmontaje o selección de foto.
  - `ExplorerProvider`: expone `routeStatus` (`'idle' | 'playing' | 'completed'`), `currentLegLabel` (`string | null`) y acciones `startRoute`, `stopRoute`, `clearRoute` bajo el contrato `{ state, actions, meta }`.
  - `src/pages/ExplorerPage/components/RouteControls/`: botón responsive de control de ruta + pill de etapa actual.

---

## 3. Paleta y Tipografía

| Token                  | Valor                    | Uso                                             |
| ---------------------- | ------------------------ | ----------------------------------------------- |
| `--color-bg`           | `#e4cfa3`                | Fondo base pergamino                            |
| `--color-surface`      | `#f7efe0`                | Superficies crema / tarjetas / controles        |
| `--color-polaroid`     | `#faf6ee`                | Marco de papel fotográfico Polaroid             |
| `--color-text`         | `#2b1d12`                | Tinta espresso principal                        |
| `--color-text-muted`   | `#6b4f35`                | Tinta sepia secundaria                          |
| `--color-accent`       | `#c81e1e`                | Rojo carmesí (ruta, chinchetas, CTAs primarios) |
| `--color-accent-hover` | `#9f1616`                | Hover carmesí                                   |
| `--color-gold`         | `#d97706`                | Ámbar/dorado de acento secundario y foco        |
| `--color-border`       | `rgba(74, 48, 24, 0.24)` | Bordes sepia suaves                             |

**Google Fonts (`index.html` / `src/index.css`):**

- `Bangers`: Wordmark _"Jump Around"_ estilo cartel de aventura.
- `Cinzel` (600, 700): Etiquetas y sellos de expedición.
- `Caveat` (600, 700): Lugar y comentario manuscrito en la Polaroid.
- `Outfit` (400, 500, 600): UI base legible.
- `JetBrains Mono` (400, 500): Coordenadas geográficas estampadas.

---

## 4. Descomposición en Slices

| Slice       | Responsabilidad                                                                                                                        | Archivos principales                                                                                                                                                                                                                                                           | Dependencias                                                        |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------- |
| **Slice 1** | Paleta pergamino, Google Fonts, Logo _"Jump Around"_ estilo Indiana Jones, controles base Leaflet y armonización de `/upload`          | `index.html`, `src/index.css`, `src/pages/ExplorerPage/components/Header/*`, `src/pages/UploadPage/UploadPage.css`                                                                                                                                                             | Ninguna                                                             |
| **Slice 2** | Mapa antiguo OpenFreeMap sin API key (`vintageMapStyle.ts` + `DEC-005`), viñeta pergamino y pines mini-polaroid con chincheta roja     | `DECISIONS.md`, `src/pages/ExplorerPage/components/Map/vintageMapStyle.ts`, `src/pages/ExplorerPage/components/Map/Map.tsx`, `src/pages/ExplorerPage/components/Map/Map.css`, `src/pages/__tests__/Map.test.tsx`, `src/pages/__tests__/vintageMapStyle.test.ts`                | Ninguna (pines CSS en `Map.css` para evitar conflictos con Slice 1) |
| **Slice 3** | Modal Polaroid clásico con pie manuscrito, sello de coordenadas y RWD móvil                                                            | `src/pages/ExplorerPage/components/Lightbox/Lightbox.tsx`, `src/pages/ExplorerPage/components/Lightbox/Lightbox.css`, `src/pages/__tests__/Lightbox.test.tsx`                                                                                                                  | Ninguna (usa tokens con fallbacks seguros si se prueba aislada)     |
| **Slice 4** | Ruta roja animada bajo demanda: geometría cronológica, `useRouteAnimation`, avión SVG, `ExplorerProvider` y `RouteControls` responsive | `src/utils/routeGeometry.ts`, `src/hooks/useRouteAnimation.ts`, `src/pages/ExplorerPage/components/ExplorerProvider/*`, `src/pages/ExplorerPage/components/RouteControls/*`, `src/pages/ExplorerPage/components/Map/Map.tsx`, `src/pages/ExplorerPage/ExplorerPage.tsx`, tests | Tras mergear Slices 1–3 en `master`                                 |

---

## 5. Verificación y QA Visual

1. **Tests unitarios + Lint + Build:** `npm test -- --run && npm run lint && npm run build` en cada slice y tras la integración final.
2. **QA en navegador real (Desktop `1440x900` + iPhone `390x844`):**
   - 0 errores de consola y 0 errores de red/worker.
   - Teselas vectoriales visibles con paleta pergamino/océano azulado.
   - Logo _"Jump Around"_, pines mini-polaroid y modal Polaroid sin recortes ni solapamientos en desktop y móvil.
   - Reproducción bajo demanda de la ruta roja animada + detención limpia al clicar un pin.
3. **Informe HTML visual antes/después:** Generado en `visual-tests/indiana-jones-redesign/` (gitignorado) con capturas antes (`master` previo) vs después (desktop + iPhone, mapa + modal) y **vídeo antes/después** mostrando la animación de la línea roja y el avión.
