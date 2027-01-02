# Spec: Visor Privado de Informes Visuales QA en PRs (`qa-viewer` + Vercel Blob)

> **Aviso histórico (obsoleto):** Este documento se conserva solo como referencia histórica. El diseño de visor privado en Vercel Blob fue sustituido por **GitHub PR Artifacts** (#241/#243).

**Fecha:** 2026-12-17
**Estado:** Borrador para revisión
**Contexto:** Los informes visuales generados por `scripts/generate-visual-report.mjs` en `visual-tests/<YYYY-MM-DD>-<slug>/` contienen un `index.html` interactivo más capturas y vídeos locales con rutas relativas. Orca Artifacts solo admite un único archivo público/unlisted, por lo que no sirve para carpetas con multimedia ni para informes privados.

## 1. Objetivo

Permitir publicar cualquier informe de `visual-tests/` desde local a un visor web **privado** (protegido con Vercel Authentication) y enlazarlo automáticamente en la PR de GitHub correspondiente, manteniendo **siempre intacta la copia local** en `visual-tests/` y limpiando los archivos remotos tras 30 días para mantenerse dentro del plan gratuito (Hobby) de Vercel Blob.

## 2. Arquitectura General

El sistema consta de cuatro piezas:

1. **Almacenamiento privado (`Vercel Blob`):**
   - Store privado (`access: 'private'`), compartido mediante `BLOB_READ_WRITE_TOKEN` entre el script de publicación local y el proyecto `qa-viewer`.
   - Prefijo único por informe: `reports/<report-slug>/<archivo-relativo>` (por ejemplo, `reports/2026-12-16-flight-mode-init-and-close-waypoints/index.html`).
   - Los archivos locales en `visual-tests/<report-slug>/` nunca se mueven ni se borran.

2. **Visor privado (`qa-viewer/` como segundo proyecto Vercel):**
   - Subdirectorio `qa-viewer/` dentro de este repositorio, conectado a un proyecto Vercel independiente (`Root Directory: qa-viewer`, _Ignored Build Step_ para redesplegar solo cuando cambie `qa-viewer/`).
   - **Vercel Deployment Protection:** `Vercel Authentication` activado en **All Deployments** (gratis en plan Hobby). Solo miembros del equipo en Vercel pueden abrir las URLs. Producción (`yabbadabba.dev`) no se ve afectada.
   - **Endpoint proxy (`GET /r/<report-slug>/<archivo...>`):**
     - Reescribe `/r/:slug` y `/r/:slug/` a `index.html`.
     - Lee el blob `reports/<slug>/<archivo>` con `BLOB_READ_WRITE_TOKEN` (usando `@vercel/blob`).
     - Devuelve `404` si el blob no existe o si el path intenta traversal (`..`).
     - Establece `Content-Type` adecuado (`text/html; charset=utf-8`, `image/png`, `image/webp`, `video/webm`, `video/mp4`, etc.) y `Cache-Control: private, max-age=300`.
     - Soporta peticiones `Range` (`206 Partial Content`) para reproducción fluida de vídeos en Chrome/Safari.

3. **Publicación desde local (`npm run qa:publish`):**
   - Script `scripts/publish-visual-report.mjs`:
     - Argumentos: `--dir <ruta-carpeta>` (obligatorio, dentro de `visual-tests/`), `--pr <numero>` (opcional), `--base-url <url>` (opcional, fallback a `QA_VIEWER_URL` en `.env`).
     - Valida que exista `index.html` dentro de `--dir` y que `BLOB_READ_WRITE_TOKEN` esté definido.
     - Recorre recursivamente los archivos de `--dir` y los sube a Vercel Blob bajo `reports/<nombre-carpeta>/` con `access: 'private'` y `allowOverwrite: true`.
     - Imprime la URL privada: `<base-url>/r/<nombre-carpeta>/`.
     - Si se indica `--pr <numero>`, publica o actualiza un comentario en la PR mediante `gh pr comment` / `gh api` usando un marcador oculto (`<!-- visual-qa-report:<nombre-carpeta> -->`) para evitar comentarios duplicados al re-subir.
   - Documentación en `docs/references/visual-qa.md` actualizando el flujo de QA visual para incluir `npm run qa:publish` tras generar el informe.

4. **Limpieza automática a los 30 días (`qa-viewer/` cron):**
   - Schedule diario en `qa-viewer` (`0 5 * * *` UTC, configurable en `vercel.json` / `@vercel/schedules`) que lista blobs bajo `reports/`, filtra los que tengan `uploadedAt` anterior a 30 días y los elimina con `del()`.
   - Protegido con `CRON_SECRET` estándar de Vercel para evitar invocaciones externas no autorizadas.
   - Solo elimina copias remotas en Vercel Blob; `visual-tests/` en local permanece intacto.

## 3. Requisitos no funcionales y límites (Plan Hobby)

- **Coste:** $0/mes dentro de los límites gratuitos de Vercel Hobby (1 GB/mes promedio de almacenamiento, 10.000 Simple Ops, 2.000 Advanced Ops, 10 GB transferencia, Vercel Authentication gratuito).
- **Seguridad:**
  - Sin secretos en código ni en los informes; `BLOB_READ_WRITE_TOKEN` vive en `.env` local (gitignorado) y en las variables de entorno del proyecto `qa-viewer` en Vercel.
  - Validación estricta de rutas en el proxy (`path.posix.normalize` / rechazo de `..` y caracteres fuera de `[a-zA-Z0-9._/-]`).
  - Cabeceras de seguridad mínimas en el proxy (`X-Content-Type-Options: nosniff`).
- **Testing:**
  - Tests unitarios/integración en Node para el script de publicación (validación de directorio, recolección de archivos, construcción de claves y marcador de comentario PR con mocks de Blob/gh) y para el handler proxy (normalización de rutas, path traversal, 404, headers `Content-Type` y `Range`) y el cron de limpieza (filtrado > 30 días).

## 4. Configuración manual requerida (fuera de código)

1. Crear Blob Store privado en Vercel (o reutilizar/crear uno dedicado para QA).
2. Crear segundo proyecto Vercel apuntando a `yabbadabbadev/artifacts` con `Root Directory = qa-viewer` y `Deployment Protection = All Deployments (Vercel Authentication)`.
3. Configurar `BLOB_READ_WRITE_TOKEN` y `CRON_SECRET` en el proyecto `qa-viewer`, y `BLOB_READ_WRITE_TOKEN` + `QA_VIEWER_URL` en `.env` local.
