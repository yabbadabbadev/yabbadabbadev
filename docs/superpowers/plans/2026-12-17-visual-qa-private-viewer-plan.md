# Visor Privado de Informes Visuales QA (`qa-viewer` + Vercel Blob) — Plan de Implementación

> **Aviso histórico (obsoleto):** Este documento se conserva solo como referencia histórica. El plan de visor privado en Vercel Blob fue sustituido por **GitHub PR Artifacts** (#241/#243).

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Servir informes visuales de `visual-tests/` de forma privada en Vercel (bajo Vercel Authentication) y publicarlos desde local en comentarios de PR con limpieza remota automática a los 30 días, conservando siempre la copia local.

**Architecture:** Un subproyecto independiente `qa-viewer/` en el mismo repositorio (desplegado como 2º proyecto Vercel con `Root Directory: qa-viewer` y `Deployment Protection: All Deployments`) hace proxy autenticado a un Store privado de Vercel Blob (`reports/<slug>/<archivo>`) y ejecuta un cron diario de borrado para blobs con más de 30 días. Desde local, `scripts/publish-visual-report.mjs` (`npm run qa:publish`) sube la carpeta de `visual-tests/` sin borrarla y publica/actualiza el enlace privado en la PR mediante `gh pr comment`.

**Architecture Diagram:**

```mermaid
flowchart LR
    Local["Local: visual-tests/<slug>/"] -->|"npm run qa:publish"| Script["scripts/publish-visual-report.mjs"]
    Script -->|"put() access: private"| Blob["Vercel Blob (reports/<slug>/*)"]
    Script -->|"gh pr comment (marcador HTML)"| PR["GitHub PR"]
    PR -->|"Click enlace privado"| Auth["Vercel Authentication (All Deployments)"]
    Auth -->|"Usuario del equipo"| Proxy["qa-viewer/api/view.ts (/r/<slug>/*)"]
    Proxy -->|"get() con BLOB_READ_WRITE_TOKEN"| Blob
    Cron["qa-viewer/api/cleanup.ts (cron diario)"] -->|"list() + del() (> 30 días)"| Blob
```

**Evaluación de Feature Flag:** No aplica. Esta feature es tooling interno de QA (`qa-viewer/`, `scripts/publish-visual-report.mjs`, `docs/references/visual-qa.md`) y no modifica `src/` ni el comportamiento en producción de `yabbadabba.dev`.

**Tech Stack:** Node.js (ESM), TypeScript, `@vercel/blob`, Vercel Functions (`@vercel/node` / Web Request-Response), Vitest (tests Node), `gh` CLI.

---

## Slices

- **Slice 1:** Subproyecto `qa-viewer/` (proxy `/r/:slug/*` a Vercel Blob privado con soporte `Range` + cron diario de retención 30 días + tests Node).
- **Slice 2:** Script local `scripts/publish-visual-report.mjs` (`npm run qa:publish`) + comentario idempotente en PR + `.env.example` + actualización de `docs/references/visual-qa.md` + tests Node.

---

### Slice 1: Subproyecto `qa-viewer/` (Proxy Privado + Cron 30 días)

**Files:**

- Create: `qa-viewer/package.json`
- Create: `qa-viewer/tsconfig.json`
- Create: `qa-viewer/vercel.json`
- Create: `qa-viewer/lib/reportPath.ts`
- Create: `qa-viewer/api/view.ts`
- Create: `qa-viewer/api/cleanup.ts`
- Test: `qa-viewer/tests/view.test.ts`
- Test: `qa-viewer/tests/cleanup.test.ts`

- [ ] **Step 1: Scaffold `qa-viewer/` config (`package.json`, `tsconfig.json`, `vercel.json`)**

  - `qa-viewer/package.json`: dependencias `@vercel/blob`, devDependencies `typescript`, `@types/node`, `vitest`, scripts `test: "vitest run"`, `typecheck: "tsc --noEmit"`.
  - `qa-viewer/vercel.json`:
    - `rewrites`: `"/r/:slug"` y `"/r/:slug/"` → `"/api/view?slug=:slug&file=index.html"`, `"/r/:slug/:path*"` → `"/api/view?slug=:slug&file=:path*"`.
    - `crons`: `[{ "path": "/api/cleanup", "schedule": "0 5 * * *" }]`.

- [ ] **Step 2: Write failing tests for path validation and proxy (`qa-viewer/tests/view.test.ts`)**

  Cubrir:
  - Normalización de `slug` y `file` (resuelve `index.html` por defecto).
  - Rechazo (`400`) de path traversal (`..`, barras invertidas, caracteres fuera de `[a-zA-Z0-9._/-]`).
  - `404` cuando el blob no existe.
  - `200` con `Content-Type` correcto (`text/html; charset=utf-8`, `image/png`, `video/webm`, `video/mp4`) y `X-Content-Type-Options: nosniff`, `Cache-Control: private, max-age=300`.
  - Soporte de cabecera `Range` (`206 Partial Content` + `Content-Range`) para reproducción de vídeo.

- [ ] **Step 3: Implement `qa-viewer/lib/reportPath.ts` and `qa-viewer/api/view.ts`**

  - `parseReportBlobKey(slug: unknown, file: unknown): string | null` con validación estricta.
  - Handler `GET` usando `get` de `@vercel/blob` (o fetch autenticado según SDK) y respuesta Web `Response`.

- [ ] **Step 4: Write failing tests for 30-day retention cron (`qa-viewer/tests/cleanup.test.ts`)**

  Cubrir:
  - Rechazo (`401`) si falta o no coincide `Authorization: Bearer <CRON_SECRET>`.
  - Listado paginado bajo prefijo `reports/`.
  - Borrado (`del`) exclusivo de blobs con `uploadedAt` > 30 días respecto a `now`, manteniendo los ≤ 30 días.

- [ ] **Step 5: Implement `qa-viewer/api/cleanup.ts`**

  - Verifica `CRON_SECRET`, lista `reports/` en páginas, filtra `now - uploadedAt > 30 * 24 * 60 * 60 * 1000`, llama a `del(urls)` en lotes y devuelve resumen JSON `{ deletedCount, keptCount }`.

- [ ] **Step 6: Verify Slice 1**

  - `cd qa-viewer && npm test && npm run typecheck`
  - `npm run lint && npm run format:check` desde la raíz.

---

### Slice 2: Publicador Local `npm run qa:publish` y Documentación

**Files:**

- Create: `scripts/publish-visual-report.mjs`
- Test: `scripts/__tests__/publish-visual-report.test.mjs` (o en `src/tests/` según config de Vitest)
- Modify: `package.json` (añadir script `"qa:publish": "node scripts/publish-visual-report.mjs"`)
- Modify: `.env.example` (documentar `BLOB_READ_WRITE_TOKEN` y `QA_VIEWER_URL`)
- Modify: `docs/references/visual-qa.md` (documentar paso `npm run qa:publish -- --dir ... --pr ...` indicando que conserva siempre la copia local)

- [ ] **Step 1: Write failing tests for `scripts/publish-visual-report.mjs`**

  Cubrir:
  - Validación de `--dir` (existe, contiene `index.html`, no está vacío).
  - Recolección recursiva de archivos y generación de claves `reports/<slug>/<relPath>`.
  - Subida con `access: 'private'` y **sin** borrar ningún archivo local.
  - Construcción de URL privada `<QA_VIEWER_URL>/r/<slug>/`.
  - Construcción del comentario Markdown con marcador `<!-- visual-qa-report:<slug> -->` y actualización idempotente si ya existe comentario previo en la PR.

- [ ] **Step 2: Implement `scripts/publish-visual-report.mjs`**

  - Parseo de `--dir`, `--pr`, `--base-url`.
  - Lectura de `BLOB_READ_WRITE_TOKEN` y `QA_VIEWER_URL` (de `process.env` o `.env` local si no están cargadas).
  - Subida vía `@vercel/blob` `put(...)` con `access: 'private'` y `allowOverwrite: true`.
  - Si `--pr` está presente: consulta comentarios de la PR vía `gh api repos/{owner}/{repo}/issues/<pr>/comments` y crea o edita el comentario con el marcador oculto.

- [ ] **Step 3: Update `package.json`, `.env.example`, and `docs/references/visual-qa.md`**

  - Añadir `"qa:publish"` en `package.json`.
  - Añadir `BLOB_READ_WRITE_TOKEN` y `QA_VIEWER_URL` comentadas en `.env.example`.
  - Documentar en `docs/references/visual-qa.md` el comando `npm run qa:publish` y la nota explícita de que la copia local en `visual-tests/` se conserva siempre.

- [ ] **Step 4: Verify Slice 2 & full repo checks**

  - `npm test -- --run`
  - `npm run lint && npm run format:check && npm run build`

---

## Notas de Despliegue Inicial (Setup manual en Vercel)

1. Crear Blob Store **privado** en Vercel y copiar `BLOB_READ_WRITE_TOKEN`.
2. Crear proyecto Vercel `qa-viewer` apuntando a `yabbadabbadev/artifacts` con:
   - `Root Directory`: `qa-viewer`
   - `Ignored Build Step`: `git diff --quiet HEAD^ HEAD -- ./` (para no redesplegar en cambios fuera de `qa-viewer/`)
   - `Deployment Protection`: `Vercel Authentication` en **All Deployments**.
   - Variables de entorno: `BLOB_READ_WRITE_TOKEN` y `CRON_SECRET`.
3. Añadir `BLOB_READ_WRITE_TOKEN` y `QA_VIEWER_URL=https://<tu-proyecto-qa-viewer>.vercel.app` en `.env` local.
