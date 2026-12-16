# Playbook: Orquestación en Orca, PRs Apiladas y QA Visual

Guía operativa detallada para features multi-slice en este repositorio. Referenciada desde `AGENTS.md`.

## 1. Flujo Multi-Slice (`1 slice = 1 subissue = 1 subworktree = 1 PR`)

1. **Diseño y planificación:** `brainstorming` → `writing-plans`. El spec (`docs/superpowers/specs/`) y el plan (`docs/superpowers/plans/`) deben estar **mergeados en `master`** antes de despachar subworktrees.
2. **Issues en GitHub:** Crea la issue madre (`gh issue create`, label `feature-plan` y prefijo `[feature-plan]` en el título) y una subissue por slice vinculadas en cuerpo / sub-issues antes de despachar workers.
3. **HARD GATE:** En cualquier feature multi-slice (≥ 2 bloques funcionales o varios módulos), está prohibido editar `src/` desde el worktree madre sin completar antes spec/plan en `master`, issues vinculadas y despacho en Orca (salvo dispensa explícita del usuario).
4. **Particionado:** Prioriza fronteras con **archivos disjuntos** para despachar en paralelo directamente contra `master` y evitar PRs apiladas innecesarias.
5. **Dependencias en subworktrees:** Los child worktrees nacen sin `node_modules/`. Incluye siempre `npm ci` en el spec antes de ejecutar tests o build.
6. **Comunicación inter-agentes:** Coordina worktree madre y subworktrees mediante `orca orchestration` (`worker-start`, `worker-read`, `send`, `check`).

## 2. Selección de Agente / Harness (Human-in-the-loop)

- Si el agente esperado falla al despachar un worker (`agent_unconfigured`, `disabled`, etc.), **NUNCA hagas fallback silencioso** a otro agente o modelo: detente y consulta siempre al usuario antes de cambiar de harness o modelo.
- Si se usa `--agent opencode`, verifica un modelo incluido en suscripción/gratuito o pide confirmación expresa si consume tokens de pago.
- Tras `worker-start`, comprueba con `worker-read` que el primer turno arrancó; si queda en idle, envía la tarea con `orca orchestration send`.
- Evita comandos `env | grep` en el spec para no disparar prompts bloqueantes.
- Al despachar workers desde Antigravity CLI, programa un timer de respaldo (`schedule`) para revisar `orca orchestration check` por si el wakeup de Orca llega con retraso.

## 3. Flags CLI Exactos

- Leer salida de worker: `orca orchestration worker-read --dispatch <id> --limit <n>`
- Eliminar worktree y rama: `orca worktree rm --worktree path:<path> --force --delete-branch` (si `gh pr merge --delete-branch` ya eliminó el child worktree local, omite este paso)
- Archivos modificados en una PR: `gh pr diff --name-only`

## 4. PRs Apiladas (GitHub Native Stacked PRs) y Wakeups

- En GitHub Native Stacked PRs, `PATCH base`, `update-branch`, `gh pr merge --auto` y `PUT .../merge` devuelven HTTP `403`/`422`:
  - Para actualizar una rama apilada: `git merge origin/master && git push` en local.
  - Para mergearla (**solo tras aprobación explícita del usuario**):
    1. Lanza `gh api -X PUT repos/<owner>/<repo>/pulls/<n>/merge-async -f merge_method=merge`.
    2. Comprueba el `uuid` devuelto con `gh api repos/<owner>/<repo>/pulls/<n>/merge-async/<uuid>` hasta confirmar `status: "merged"` antes de cerrar la slice o limpiar el subworktree (GitHub re-apunta automáticamente las hijas al mergear).
- Para esperar revisiones, checks o merges en PRs estándar tras activar `gh pr merge <n> --auto --merge` (solo con aprobación humana):
  - Prefiere `gh event listen --resource <pr-url> --event com.github.pull_request.review.submitted.v1,com.github.pull_request.check_suite.status.changed.v1,com.github.pull_request.state.changed.v1 --timeout 10m` (requiere `gh >= 2.105.0` y acceso a Event Streams; comprueba `gh pr view`/`gh pr checks` al conectar y tras cada evento, o usa `gh pr checks <n> --required --watch` como fallback si devuelve `403`).

## 5. QA en Navegador Real e Informe Visual HTML

Obligatorio para cualquier cambio que influya en la visual de la aplicación (fotos/pines, modales, CSS, RWD, `Map.tsx`, `vite.config.ts` o capas WebGL/Canvas):

1. Verifica en navegador real con el MCP `chrome-devtools` (o Chrome headless vía CDP como respaldo), comprobando **desktop** e **iPhone** (`390x844` / `375x667`), **0 errores de consola** y teselas visibles.
2. Genera siempre el informe HTML determinista y autosuficiente (compatible con `file://`, toggle **Deslizador vs Lado a lado**, vídeos sincronizados antes/después e índice automático `visual-tests/index.html`):
   ```bash
   node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html
   ```
3. La carpeta `visual-tests` vive en el repo principal (`git rev-parse --git-common-dir`/..) y se enlaza automáticamente vía symlink en cada worktree (`scripts/ensure-visual-tests-link.mjs`, ejecutado en `npm run dev`, `npm run qa:link` y al generar informes — sin usar `postinstall`), de modo que sigue gitignorada y **sobrevive al borrado de cualquier worktree**.
4. Entrega siempre un enlace clicable `file:///.../visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` para abrirlo directamente en Chrome o en el navegador de Orca.
