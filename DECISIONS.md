# Registro de Decisiones de Arquitectura (Decision Guards)

Este documento es el registro completo de las decisiones de diseño deliberadas en este repositorio que pueden parecer subóptimas o erróneas a primera vista, pero que tienen una justificación técnica o de negocio importante.

**Regla para Agentes de IA:**

- En el código, los comentarios existen **solo** para el _porqué_ no obvio (bugs de terceros, invariantes raros), nunca para narrar el _qué_.
- `// DEC-XXX` se reserva en el código para un **puntero de una sola línea** allí donde sin contexto la implementación parecería un bug o una restricción arbitraria (`DEC-004`, `DEC-007`, `DEC-008`, `DEC-009`, `DEC-010`). La justificación completa vive aquí y en el historial de git.
- Si encuentras un comentario con el prefijo `// DEC-XXX` en el código, DEBES buscar su entrada correspondiente en este archivo y respetar la lógica descrita antes de sugerir o realizar cualquier modificación.

---

## DEC-001

- **Ubicación**: `src/pages/ExplorerPage/components/Map/Map.tsx`
- **Tema**: Tiles vectoriales oscuros de OpenFreeMap sin API key mediante `@maplibre/maplibre-gl-leaflet`.
- **Justificación**: Sustituye a los tiles de CARTO, que ahora requieren API key. OpenFreeMap ofrece estilo oscuro gratuito y sin credenciales, manteniendo Leaflet como capa de marcadores e interacción.

## DEC-002

- **Ubicación**: `scripts/process-images.js`, `src/photos-metadata.json`, `.gitignore`
- **Tema**: Extracción de metadatos EXIF y redimensionado de imágenes en tiempo de build.
- **Justificación**: Procesar `src/originals/` en build (`node scripts/process-images.js`) genera `src/photos-metadata.json` y los derivados en `public/images/` (ignorados en Git), evitando subir binarios redimensionados al repositorio y eliminando parseo EXIF en el cliente.

## DEC-003

- **Ubicación**: `src/App.tsx`, `src/pages/ExplorerPage/components/Header/Header.tsx`
- **Tema**: Ruta `/upload` preservada en el router sin enlace visible en `Header`.
- **Justificación**: La herramienta EXIF de `/upload` sigue accesible por URL directa para uso del autor, pero se oculta de la navegación principal en `Header` para mantener limpia la interfaz pública del mapa.

## DEC-004

- **Ubicación**: `src/pages/ExplorerPage/components/Map/Map.tsx`
- **Tema**: Configuración explícita de `setWorkerUrl(maplibreWorkerUrl)` importando `maplibre-gl/dist/maplibre-gl-worker.mjs?url`.
- **Justificación**: Bajo Vite 8, el pre-bundling de dependencias (`optimizeDeps`) y el build de producción rompen la resolución automática del Web Worker de `maplibre-gl` (`Error: Worker failed to load`), dejando el mapa en negro aunque los tests unitarios con mocks pasen. Importar el worker con `?url` y pasarlo a `setWorkerUrl()` garantiza su carga en dev y en producción.

## DEC-005

- **Ubicación**: `src/pages/ExplorerPage/components/Map/vintageMapStyle.ts`, `src/pages/ExplorerPage/components/Map/Map.tsx`
- **Tema**: Re-coloración en memoria del estilo vectorial `positron` de OpenFreeMap para obtener estética de mapa antiguo sin API key.
- **Justificación**: Los estilos cartográficos vintage de terceros (Stadia/MapTiler/Mapbox) exigen API key o cuotas. Descargar `https://tiles.openfreemap.org/styles/positron` y clonar/re-colorear sus capas en cliente (`background`, `water`, `landcover`, `park`, `boundary`, `transportation`, `symbol`) produce un mapa pergamino con océanos azul-verdoso envejecido y etiquetas vectoriales nítidas con cero credenciales, manteniendo un fallback seguro a la URL base si el `fetch` falla.

## DEC-006

- **Ubicación**: `src/featureFlags/client.ts`, `src/featureFlags/FeatureFlagsProvider.tsx`
- **Tema**: Uso directo de `@configcat/sdk/browser` con `FeatureFlagsProvider` propio (en lugar de `configcat-react`).
- **Justificación**: Encapsular `@configcat/sdk/browser` en un Provider `{ state, actions, meta }` permite arrancar sin errores ni llamadas de red cuando `VITE_CONFIGCAT_SDK_KEY` no está configurada (local/CI), evaluar flags de forma síncrona con `client.snapshot()`, soportar overrides locales en desarrollo (`LocalOverRemote`) y liberar timers en tests con `client.dispose()`.

## DEC-007

- **Ubicación**: `src/pages/ExplorerPage/components/Map/Map.tsx`, `src/types/maplibre-gl-leaflet.d.ts`
- **Tema**: Zoom continuo (`zoomSnap: 0`), `updateInterval: 16` en MapLibre GL y limpieza de `_animatingZoom` antes de `map.remove()`.
- **Justificación**: El Modo Vuelo v3 anima el zoom frame a frame en `requestAnimationFrame` siguiendo una curva de altitud; con `zoomSnap > 0` Leaflet redondea a escalones bruscos y el throttle por defecto (`32ms`) de `@maplibre/maplibre-gl-leaflet` introduce saltos. Con `zoomSnap: 0` (manteniendo `zoomDelta: 0.5` para los botones `+/-`), `fitBounds` inicial usa `animate: false` y el cleanup limpia `_animatingZoom = false` antes de `map.remove()` para evitar errores de transición de zoom fraccionario al desmontar en tests y navegaciones rápidas.

## DEC-008

- **Ubicación**: `src/pages/ExplorerPage/components/Map/Map.tsx`
- **Tema**: Fijar `setWorkerCount(1)` y capar `pixelRatio: Math.min(window.devicePixelRatio || 1, 2)` en MapLibre GL para iOS Safari.
- **Justificación**: En Safari/iOS, `maplibre-gl` v6 eleva el pool de workers hasta 3 (`min(floor(cores/2), 3)`), provocando 3 descargas simultáneas de `maplibre-gl-worker.mjs` (~512 KB × 3) y triplicando el heap JS en WebKit. Además, en pantallas iPhone `@3x`, renderizar el canvas WebGL a `devicePixelRatio: 3` consume ~2.25× más píxeles que `@2x` (+55% de memoria GPU), elevando el riesgo de OOM/Jetsam y pérdida de contexto WebGL. Limitar a 1 worker y `pixelRatio <= 2` mantiene nitidez Retina indistinguible mientras reduce transferencia inicial, memoria JS y presión de GPU.

## DEC-009

- **Ubicación**: `src/pages/ExplorerPage/components/Map/resilientGlLayer.ts`
- **Tema**: Subclase `SafeMaplibreGL` que cancela el `requestAnimationFrame` pendiente de `_transitionEnd` en `onRemove` y comprueba `this._map`/`this._glMap` antes de sincronizar o desmontar.
- **Justificación**: `@maplibre/maplibre-gl-leaflet@0.1.4` agenda un `L.Util.requestAnimFrame` en `_transitionEnd` (invocado también desde `_resize` tras un `resize` del viewport) sin guardar el identificador, sin cancelarlo en `onRemove` y sin validar que `_map` y `_glMap` sigan vivos (tampoco en el callback `once('moveend')` que llama a `_zoomEnd`). Si el mapa se desmonta en el mismo frame que un `resize` o fin de transición (en navegación rápida real o entre tests de navegador con `page.viewport`), el callback lanza `TypeError: Cannot read properties of null (reading 'getZoom')`. Además, si `_initGL()` lanza al añadir la capa, `onRemove` debe tolerar `_glMap` nulo y limpiar el contenedor huérfano sin llamar a `_glMap.remove()`. Subclasear `L.MaplibreGL` evita mutar el prototipo global.

## DEC-010

- **Ubicación**: `src/pages/ExplorerPage/components/Map/resilientGlLayer.ts`
- **Tema**: Degradación silenciosa al mapa base pergamino de Leaflet cuando falta WebGL2 o falla la creación del contexto.
- **Justificación**: `maplibre-gl` v6 requiere WebGL2 y lanza `GPUInitializationError` en `_setupPainter()` si `getContext('webgl2')` devuelve `null` (p. ej. crawlers headless sin GPU o dispositivos/navegadores restringidos). Sin capturar el error, escapa como `unhandledrejection` en Sentry (`YABBADABBADEV-3`) y deja el contenedor y la capa huérfanos. Si no existe `WebGL2RenderingContext`, se evita incluso el `fetch` al estilo de OpenFreeMap; si falla al montar la capa, se limpia el layer/contenedor y los listeners de resiliencia, manteniendo operativos el fondo pergamino, el overlay, los pines, el lightbox y los controles sin peticiones externas adicionales.
