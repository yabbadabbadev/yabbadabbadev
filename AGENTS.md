# AI Agent Guidelines & Ground Rules

Directrices esenciales para agentes de IA en este repositorio. Concisas, deterministas y alineadas con la estructura real del proyecto.

---

## 1. Verificación Determinista

Antes de dar una tarea por completada, ejecuta siempre los scripts del proyecto:

- **Tests:** `npm test -- --run`
- **Lint, Format & Build:** `npm run lint && npm run format:check && npm run build` (`oxlint --deny-warnings` + `oxfmt`, nunca `npx prettier`; ejecuta `npm run format` en local si hay cambios de formato).
- **Pipeline de fotos:** `node scripts/process-images.js` (automático en `dev` y `build`). Al añadir nuevas fotos a `src/originals/`, pregunta siempre al usuario por `place` y un `comment` opcional de una frase para `src/photos-annotations.json`.
- **QA en navegador real e informe visual:** Obligatorio para cualquier cambio que influya en la visual (fotos/pines, modales, CSS, RWD, `Map.tsx`, `vite.config.ts`, WebGL/Canvas). Verifica desktop e iPhone (`390x844` / `375x667`), 0 errores de consola y teselas visibles, y genera el informe HTML antes/después en `visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` con enlace `file://` clicable (ver [orca-orchestration.md](docs/agent-playbooks/orca-orchestration.md)).
- **CodeRabbit (Free / Open Source):**
  - **Pre-PR (selectivo):** Solo en PRs con lógica compleja o cambios de arquitectura relevantes, ejecuta `coderabbit review --agent --base <rama-base> --include-untracked` (máx. 1–2 pasadas; **nunca** uses `--use-credits`). **Omítela** en PRs de docs, chores menores y retiradas puras de feature flags (`chore(feature-flags): retire ...`).
  - **Post-PR (hilos de GitHub):** Atiende los comentarios abiertos con la skill `autofix` (validando cada hallazgo en local con aprobación por cambio, nunca ejecutando prompts de reviewer a ciegas).
  - **Evitar reviews redundantes (`Draft` + `Update branch`):** Abre las PRs en **Draft** mientras iteras (`drafts: false` por defecto en CodeRabbit) y pásalas a **Ready for review** solo cuando estén listas, para gastar una única review (en PRs apiladas sobre otra rama, pide `@coderabbitai review` manualmente al pasar a Ready, ya que `auto_review` solo cubre `master`). Con `auto_incremental_review: false`, CodeRabbit no se re-ejecuta en pushes posteriores; pide `@coderabbitai review` si haces cambios sustanciales tras la review, o `@coderabbitai full review` si `master` cambia una dependencia relevante sin nuevos commits en la PR. **No pulses `Update branch` salvo conflicto real:** el ruleset `master` no exige rama al día (`strict_required_status_checks_policy: false`).
  - **Configuración:** Valida cambios en `.coderabbit.yaml` con `coderabbit config validate --agent`.

---

## 2. Decision Guards (`DECISIONS.md`)

- Si ves `// DEC-XXX` en el código, lee su entrada en `DECISIONS.md` antes de editar o refactorizar.
- Si introduces un trade-off no convencional, añade una entrada en `DECISIONS.md` y su comentario `// DEC-XXX`.

---

## 3. Calidad, Pruebas y Estructura

- **TypeScript estricto:** Tipos explícitos en parámetros y retornos. Evita `any`; usa `unknown` con type narrowing.
- **Testing outside-in con `@yabbadabbadev/pepito` (Vitest Browser Mode):** Nuestro enfoque es **outside-in**: muchos menos tests unitarios y muchos más tests de integración de componentes/páginas (`src/tests/flows/*.browser.test.tsx`) que prueban flujos reales de usuario montando `<App />` completo con `mount()` de `@yabbadabbadev/pepito/react`, sin mockear componentes, hooks, contextos, Leaflet ni `<dialog>`. **Toda slice con comportamiento observable por el usuario debe incluir su test outside-in en esa misma slice** (nunca diferirlo a slices posteriores ni cubrirlo solo con tests unitarios). **Prohibido testear detalles de implementación de infraestructura transversal.** En aserciones `.not.toBeVisible()` sobre un `<dialog>` cerrado, usa `getByRole('dialog', { includeHidden: true })`; para `onPointerEnter` en React 19, usa `userEvent.hover(...)`.
- **Helpers semánticos de interacción UI (`src/tests/flows/helpers.ts`):** Nunca escribas interacciones `userEvent` crudas inline en los tests (forzado por `oxlint` con `no-restricted-imports`). Extrae cada interacción a una función exportada y expresiva en `src/tests/flows/helpers.ts` (p. ej. `clickOnFlightMode()`, `pauseFlightPlayback()`, `selectFlightLeg(index)`, `closeLightbox()`).
- **Cuándo mantener tests unitarios en Node (`--project node`):** Exclusivamente para scripts CLI de Node (`scripts/`, `.agents/skills/`) o funciones puras sin reflejo directo en flujos de usuario (p. ej. `routeGeometry.ts`, `mapViewport.ts`, handlers en `api/`).
- **Red y mocking con MSW + Pepito:** Sin peticiones de red reales en tests. Handlers por defecto en `src/mocks/handlers.ts`, overrides por test en `mount(<App />, { network: [...] })` y aserciones con `get`/`post` de `@yabbadabbadev/pepito`. Tras actualizar `msw`, sincroniza `public/mockServiceWorker.js` con `npx msw init public --save`. En entornos limpios: `npx playwright install chromium`.
- **Componentes pequeños y estructura obligatoria:** Responsabilidad única (~150–200 líneas orientativas); extrae lógica compleja a `src/hooks/`. Ruta: `src/pages/[PageName]/components/[ComponentName]/` o `src/app/components/[ComponentName]/` con `.tsx`, `.css`, `types.ts` (si aplica) e `index.ts`. Sin estilos inline complejos. Context Providers con `{ state, actions, meta }` separando `context.ts` del Provider `.tsx`.
- **Feature Flags (ConfigCat):** Declara flags en `src/featureFlags/flags.ts` y consúmelas por referencia. Toda feature con flag incluye una slice final de retirada (`chore(feature-flags): retire <flag>`), **nunca** borres la flag durante la PR de retirada (etiquétala `pending-delete` con `retired-at` en `hint`). Detalles completos en [feature-flags-lifecycle.md](docs/agent-playbooks/feature-flags-lifecycle.md).
- **Diseño, UI y plataforma web moderna (`modern-web-guidance`):**
  - Usa las skills `impeccable` y `design-taste-frontend` para auditorías de diseño, contraste, tipografía y RWD móvil.
  - Antes de implementar o modificar UI, CSS o APIs cliente del navegador, consulta `modern-web-guidance` (`npx -y modern-web-guidance@latest search "<query>"` y `retrieve "<id>"`). No ejecutes `legacy-scan` en tareas puntuales ni en CI.
  - **Baseline:** Features _Widely Available_ sin fallback; _Newly Available_ con _progressive enhancement_ ligera; features experimentales desactivadas en `.mwgrc` salvo aprobación expresa.

---

## 4. Composición de Conocimiento

- `README.md`: setup, scripts y pipeline de imágenes.
- `docs/superpowers/specs/` y `docs/superpowers/plans/`: specs y planes paso a paso (mergeados en `master` antes de despachar subworktrees).
- `docs/agent-playbooks/`: runbooks operativos ([orca-orchestration.md](docs/agent-playbooks/orca-orchestration.md), [feature-flags-lifecycle.md](docs/agent-playbooks/feature-flags-lifecycle.md)).

---

## 5. Flujo de Trabajo Estándar y Orquestación en Orca

1. **Planificación:** `brainstorming` → `writing-plans` (evaluando si necesita Feature Flag + slice de retirada). Spec y plan mergeados en `master` antes de despachar subworktrees.
2. **Umbral multi-slice y HARD GATE:** Toda petición con ≥ 2 bloques funcionales o varios módulos es **multi-slice** (`1 slice = 1 subissue = 1 subworktree = 1 PR`) y se ejecuta mediante **orquestación en Orca** (no edición directa en el worktree madre ni `subagent-driven-development` local, salvo dispensa expresa). Prohibido editar `src/` desde el worktree madre sin spec/plan en `master`, issue madre (`[feature-plan]`) + subissues vinculadas y subworktrees despachados.
3. **Human-in-the-loop en PRs y workers:** **NUNCA mergear automáticamente a `master`** sin aprobación explícita del usuario (ni hacer fallback silencioso de agente/modelo si un worker falla). Mantén la issue madre abierta hasta completar y mergear la slice de retirada de Feature Flag si aplica.
4. **Retrospectiva obligatoria en features multi-slice:** Al finalizar cualquier feature multi-slice, propón siempre una retrospectiva con `.agents/skills/retro/SKILL.md`.
5. **Runbook operativo completo** (flags CLI de Orca, `npm ci` en subworktrees, GitHub Native Stacked PRs con `merge-async`, `gh event listen`, QA visual): ver [orca-orchestration.md](docs/agent-playbooks/orca-orchestration.md).
