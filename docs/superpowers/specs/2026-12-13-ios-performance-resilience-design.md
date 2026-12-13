# Especificación: Rendimiento y resiliencia de carga en iOS Safari (#154)

- **Issue madre:** [#154 — Tarda en cargar mucho en iOS o no carga hasta pulsar en refresh](https://github.com/yabbadabbadev/yabbadabbadev/issues/154)
- **Fecha:** 2026-12-13
- **Feature Flag (ConfigCat):** **No aplica.** Se trata de correcciones de rendimiento, caché HTTP y recuperación ante bloqueos en iOS Safari que deben aplicarse de forma incondicional a todos los usuarios (no hay rollout gradual ni funcionalidad oculta).

---

## 1. Diagnóstico y línea base medida

Auditoría realizada sobre producción (`https://yabbadabba.dev`) con perfil móvil iPhone (`390×844 @3x`, red 1.6 Mbps / 150 ms RTT, CPU 4×):

| Métrica                                | Línea base                                    |
| -------------------------------------- | --------------------------------------------- |
| Transferencia inicial                  | 4,276 KB (~4.2 MB) en 40 peticiones           |
| FCP / LCP                              | 3,336 ms                                      |
| TBT (Total Blocking Time)              | 1,096 ms (11 _long tasks_, máx. 490 ms)       |
| Aparición del canvas MapLibre          | 4,526 ms                                      |
| Primera tesela vectorial (`0/0/0.pbf`) | 5,784 ms                                      |
| Primer mapa con etiquetas útil         | ~7,800–8,265 ms                               |
| Errores / warnings consola             | 1 error ConfigCat `[1000]` + 4 warnings WebGL |

### Causas raíz

1. **3 descargas simultáneas sin caché del worker de MapLibre (1.53 MB extra):**
   - `maplibre-gl` v6 usa `workerCount = 1` por defecto en Chrome/Firefox, pero en Safari/iOS lo eleva a `min(floor(cores/2), 3)` → 3 workers paralelos descargando `maplibre-gl-worker.mjs` (512 KB × 3) y triplicando el heap JS en WebKit.
   - `vercel.json` no declara `headers` de `Cache-Control`, por lo que Vercel sirve `/assets/*` con `max-age=0, must-revalidate`.
2. **Waterfall serial de 4 pasos:**
   - Bundle único `index.js` de 1.56 MB (457 KB gzip) sin code-splitting ni lazy-loading de `UploadPage`.
   - 5 familias de Google Fonts cargadas de forma render-blocking en `index.html`.
   - Sin `<link rel="preconnect" href="https://tiles.openfreemap.org" crossorigin>`.
   - `loadVintageMapStyle()` no arranca hasta montar `useEffect` y bloquea la instanciación de `L.maplibreGL()`.
3. **Canvas WebGL sobredimensionado en iPhone `@3x`:**
   - `1404×3039` px (~4.27 Mpx) por `devicePixelRatio: 3` + `padding: 0.1` de `@maplibre/maplibre-gl-leaflet`, elevando presión de memoria GPU en iOS.
4. **Bloqueos en iOS hasta pulsar Refresh:**
   - `loadVintageMapStyle()` carece de timeout (`AbortController`), pudiendo colgar indefinidamente en redes móviles/QUIC/in-app browsers y dejando el mapa sin capa WebGL.
   - `ResizeObserver` en `Map.tsx` actualiza `minZoom` pero nunca llama a `map.invalidateSize()` cuando cambia `100dvh` (barra de direcciones de iOS Safari).
   - Ausencia de recuperación ante `webglcontextlost`, `visibilitychange` (vuelta de segundo plano cuando iOS mata workers) y `pageshow` (`event.persisted`, restauración desde bfcache).
5. **Error de consola en arranque en frío de ConfigCat:**
   - `FeatureFlagsProvider.tsx` evalúa `syncFromClient(client)` antes de `client.waitForReady()`, disparando `ConfigCat - ERROR - [1000]`.

---

## 2. Arquitectura de la solución (2 slices)

### Slice 1 — Red, caché HTTP, fuentes y code-splitting

- **`vercel.json`**: Cabeceras `Cache-Control: public, max-age=31536000, immutable` para `/assets/(.*)` y `public, max-age=86400, stale-while-revalidate=604800` para `/images/(.*)`.
- **`index.html`**:
  - Añadir `<link rel="preconnect" href="https://tiles.openfreemap.org" crossorigin />` y `<link rel="dns-prefetch" href="https://tiles.openfreemap.org" />`.
  - Cargar las Google Fonts de forma no bloqueante (`rel="preload" as="style"` + `onload` / `<noscript>` fallback) manteniendo exactamente las mismas tipografías (`Bangers`, `Caveat`, `Cinzel`, `JetBrains Mono`, `Outfit`).
- **`vite.config.ts` y `src/App.tsx`**:
  - Configurar `build.rolldownOptions.output.codeSplitting` (grupos por vendor: `vendor-react`, `vendor-leaflet`, `vendor-maplibre`, `vendor-configcat`) para permitir descarga paralela y caché estable por librería.
  - Cargar `UploadPage` con `React.lazy` + `<Suspense fallback={null}>` para sacarla del bundle inicial de `/`.
- **`src/pages/ExplorerPage/components/Map/Map.tsx`**:
  - Añadir `decoding="async"` y dimensiones explícitas `width="40" height="38"` en los `<img>` de los pines polaroid.

### Slice 2 — Rendimiento y resiliencia iOS Safari en MapLibre + limpieza ConfigCat

- **`DECISIONS.md` (`DEC-008`)**: Documentar `setWorkerCount(1)` y el límite `pixelRatio: Math.min(window.devicePixelRatio || 1, 2)` en MapLibre GL para evitar triplicar descargas/RAM en Safari/iOS y prevenir OOM/Jetsam.
- **`src/pages/ExplorerPage/components/Map/vintageMapStyle.ts`**:
  - Timeout configurable con `AbortController` (por defecto `6000` ms) en `loadVintageMapStyle()` con fallback inmediato a un estilo inline mínimo de pergamino (`{ version: 8, sources: {}, layers: [{ id: 'background', type: 'background', paint: { 'background-color': '#e6cfa0' } }] }`) si vence o falla, evitando que MapLibre vuelva a colgarse solicitando la misma URL caída (y permitiendo reintentar el estilo al recuperar conectividad/visibilidad).
  - Caché ligera en `sessionStorage` (desactivada en `MODE === 'test'` para mantener determinismo en Pepito) con invalidación segura ante JSON corrupto.
- **`src/pages/ExplorerPage/components/Map/Map.tsx` y `src/hooks/useMapResilience.ts`** (para respetar el límite de 150 líneas por archivo):
  - `setWorkerCount(1)` junto a `setWorkerUrl(maplibreWorkerUrl)`.
  - `pixelRatio: Math.min(window.devicePixelRatio || 1, 2)` en `L.maplibreGL(...)`.
  - Llamar a `map.invalidateSize({ animate: false })` en `ResizeObserver` cuando cambian las dimensiones del contenedor.
  - Recuperación iOS Safari: listeners de `visibilitychange`, `pageshow` (`event.persisted`) y `webglcontextlost` / `webglcontextrestored` sobre el canvas WebGL para re-sincronizar tamaño/repintado o re-montar la capa MapLibre si el contexto o los workers se pierden.
- **`src/featureFlags/FeatureFlagsProvider.tsx`**:
  - Evitar llamar a `syncFromClient(client)` antes de `client.waitForReady()` (ya tenemos `fallbackFlags` inicializados en estado con _fail-open_ inmediato), eliminando el error de consola `[1000]` en cada carga.
- **`src/types/maplibre-gl-leaflet.d.ts`**:
  - Tipar `getMaplibreMap()` en la interfaz `MaplibreGL` sin usar `any`.
- **Tests en navegador real (Pepito)** y **QA visual + comparativa de métricas antes/después**.

---

## 3. Criterios de aceptación

- `npm test -- --run`, `npm run lint`, `npm run format:check`, `npm run build` pasan sin errores.
- 0 errores de consola en carga normal (eliminado ConfigCat `[1000]`).
- Reducción significativa de transferencia inicial (1× worker en lugar de 3×, chunks separados, caché inmutable), menor TBT y tiempo a primera tesela.
- Timeout y fallback de estilo probados en navegador real (Pepito) sin bloquear el mapa ni los pines.
- Recuperación ante resize / `webglcontextlost` / `pageshow` (`persisted`) verificada en tests de navegador.
- Informe visual + métricas antes (`master`) vs después generado en `visual-tests/`.
