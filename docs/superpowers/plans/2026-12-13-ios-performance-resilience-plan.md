# Plan de Implementación: Rendimiento y resiliencia iOS Safari (#154)

> **Spec:** `docs/superpowers/specs/2026-12-13-ios-performance-resilience-design.md`
> **Issue madre:** `#154`
> **Orquestación:** 2 slices (`1 slice = 1 subissue = 1 subworktree = 1 PR`), apiladas o independientes sobre `master`.

---

## Slice 1: Red, caché HTTP, fuentes y code-splitting

**Objetivo:** Reducir el bloqueo del render inicial, habilitar caché HTTP inmutable en Vercel, precargar la conexión a OpenFreeMap y dividir el bundle monolítico de 1.56 MB.

### Archivos a modificar

1. `vercel.json`
   - Mantener la rewrite SPA `"source": "/(.*)" -> "/index.html"`.
   - Añadir bloque `headers`:
     - `/assets/(.*)` → `Cache-Control: public, max-age=31536000, immutable`
     - `/images/(.*)` → `Cache-Control: public, max-age=86400, stale-while-revalidate=604800`
2. `index.html`
   - Añadir `<link rel="preconnect" href="https://tiles.openfreemap.org" crossorigin />` y `<link rel="dns-prefetch" href="https://tiles.openfreemap.org" />`.
   - Convertir la hoja de Google Fonts a carga no bloqueante:
     ```html
     <link
       rel="preload"
       as="style"
       href="https://fonts.googleapis.com/css2?family=Bangers&family=Caveat:wght@600;700&family=Cinzel:wght@600;700&family=JetBrains+Mono:wght@400;500&family=Outfit:wght@400;500;600&display=swap"
       onload="this.onload=null;this.rel='stylesheet'"
     />
     <noscript>
       <link
         href="https://fonts.googleapis.com/css2?family=Bangers&family=Caveat:wght@600;700&family=Cinzel:wght@600;700&family=JetBrains+Mono:wght@400;500&family=Outfit:wght@400;500;600&display=swap"
         rel="stylesheet"
       />
     </noscript>
     ```
3. `vite.config.ts`
   - Añadir `build.rolldownOptions.output.codeSplitting` con grupos para:
     - `vendor-maplibre`: `/node_modules\/maplibre-gl/`
     - `vendor-leaflet`: `/node_modules\/(leaflet|@maplibre\/maplibre-gl-leaflet)/`
     - `vendor-react`: `/node_modules\/(react|react-dom|react-router|react-router-dom)/`
     - `vendor-configcat`: `/node_modules\/@configcat/`
   - Verificar con `npm run build` que los chunks se generan limpios sin romper `maplibre-gl-worker.mjs?url` (DEC-004).
4. `src/App.tsx`
   - Cargar `UploadPage` mediante `lazy(() => import('./pages/UploadPage').then((m) => ({ default: m.UploadPage })))` envuelto en `<Suspense fallback={null}>`.
   - Asegurar que el test `src/tests/flows/upload-page.browser.test.tsx` sigue pasando sin cambios.
5. `src/pages/ExplorerPage/components/Map/Map.tsx`
   - En el HTML del pin polaroid, añadir `decoding="async" width="40" height="38"` al `<img class="pin-image" />`.

### Verificación Slice 1

- `npm ci` (en subworktree nuevo)
- `npm test -- --run`
- `npm run lint && npm run format:check && npm run build`
- Comprobar en `dist/assets/` que existen los chunks separados (`vendor-react`, `vendor-leaflet`, `vendor-maplibre`, `vendor-configcat`) y el worker `maplibre-gl-worker-*.mjs`.
- Pasada local de CodeRabbit: `coderabbit review --agent --base master --include-untracked` (sin `--use-credits`).

---

## Slice 2: Rendimiento y resiliencia iOS Safari en MapLibre + limpieza ConfigCat

**Objetivo:** Eliminar la descarga triplicada del worker en Safari/iOS, capar la densidad de píxeles WebGL en pantallas `@3x`, proteger la carga del estilo con timeout/caché, garantizar recuperación ante cambios de viewport/background/pérdida de WebGL y eliminar el error de consola `[1000]` de ConfigCat.

### Archivos a modificar / crear

1. `DECISIONS.md`
   - Añadir entrada `DEC-008` justificando `setWorkerCount(1)` y `pixelRatio: Math.min(window.devicePixelRatio || 1, 2)` en MapLibre GL para iOS Safari.
2. `src/types/maplibre-gl-leaflet.d.ts`
   - Extender el tipo `MaplibreGL` (que extiende `L.Layer`) con `getMaplibreMap(): MapLibreMap | null` y `getCanvas(): HTMLCanvasElement`.
3. `src/pages/ExplorerPage/components/Map/vintageMapStyle.ts`
   - Añadir `timeoutMs` opcional (por defecto `6000`) a `loadVintageMapStyle(options?: { timeoutMs?: number })` usando `AbortController` + `setTimeout` con limpieza en `finally`, devolviendo un estilo inline mínimo de pergamino (`VINTAGE_FALLBACK_STYLE`) si vence o falla (evitando que MapLibre reintente la misma URL colgada).
   - Añadir caché en `sessionStorage` (`vintage-map-style-v1`) omitida cuando `import.meta.env.MODE === 'test'` (para no interferir con los assertions de red en Pepito). Si `sessionStorage` falla (modo privado restringido), degradar silenciosamente.
4. `src/hooks/useMapResilience.ts` (nuevo)
   - Helper/hook con responsabilidad única (≤ 150 líneas) que gestiona:
     - Listener `visibilitychange` (al volver a `visible`: `map.invalidateSize({ animate: false })` + `glMap?.resize()` + `glMap?.triggerRepaint()`).
     - Listener `pageshow` (si `event.persisted`: re-sincronizar `map.invalidateSize({ animate: false })` y re-crear la capa MapLibre si es necesario).
     - Listeners `webglcontextlost` (`event.preventDefault()`) y `webglcontextrestored` (re-sincronizar y repintar o reconstruir la capa GL).
     - Cleanup completo al desmontar.
5. `src/pages/ExplorerPage/components/Map/Map.tsx` (mantener ≤ 150 líneas)
   - Llamar `setWorkerCount(1)` junto a `setWorkerUrl(maplibreWorkerUrl)` con comentario `// DEC-008`.
   - Pasar `pixelRatio: Math.min(window.devicePixelRatio || 1, 2)` a `L.maplibreGL(...)`.
   - En `ResizeObserver`, llamar a `map.invalidateSize({ animate: false })` además de recalcular `minZoom`.
   - Conectar el helper de resiliencia (`attachMapResilience`) sobre el ciclo de vida del mapa y la capa MapLibre GL.
6. `src/featureFlags/FeatureFlagsProvider.tsx`
   - Eliminar la llamada síncrona a `syncFromClient(client)` anterior a `client.waitForReady()`, manteniendo `fallbackFlags` iniciales (_fail-open_) y actualizando únicamente cuando `waitForReady()` resuelve o `onConfigChanged` se dispara.
7. `src/tests/flows/explorer-map.browser.test.tsx` y `src/tests/flows/feature-flags.browser.test.tsx`
   - Añadir test en navegador real (Pepito) verificando:
     - Timeout / fallo de red en `OPENFREEMAP_BASE_STYLE_URL` no bloquea el mapa ni los pines.
     - Cambio de viewport (emulando barra de direcciones iOS) mantiene el mapa y pines funcionales.
     - Arranque con ConfigCat SDK key no emite `console.error` `[1000]` (habilitando logger de errores o verificando con un logger de prueba que no se registra `[1000]`, dado que en `MODE === 'test'` `resolveLogger()` usa `LogLevel.Off`).
     - Eventos `pageshow` (`persisted: true`), `visibilitychange` y `webglcontextlost`/`webglcontextrestored` no rompen el mapa y permiten recuperar el render.

### Verificación Slice 2

- `npm ci` (en subworktree nuevo)
- `npm test -- --run`
- `npm run lint && npm run format:check && npm run build`
- Pasada local de CodeRabbit: `coderabbit review --agent --base <rama-base> --include-untracked` (sin `--use-credits`).

---

## Verificación final e informe visual (Worktree madre)

- QA en navegador real (desktop `1440×900` e iPhone `390×844` con throttling móvil) comparando `master` vs rama final (Slice 2 sobre Slice 1).
- Medición comparativa de métricas (transferencia KB, peticiones worker, FCP, LCP, TBT, tiempo a primera tesela, 0 errores de consola).
- Generación del informe HTML con `node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/2026-12-13-ios-performance-resilience/index.html`.
- Dejar las PRs abiertas con el informe visual esperando aprobación humana (nunca mergear automáticamente).
