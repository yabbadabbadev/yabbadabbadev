# AI Agent Guidelines & Ground Rules

Directrices esenciales siempre activas. Los detalles operativos viven en `docs/references/` y `docs/agent-playbooks/` para cargarlos solo bajo demanda.

## 1. Verificación Determinista

Antes de cerrar cualquier tarea:

- **Tests:** `npm test -- --run`
- **Lint, Format & Build:** `npm run lint && npm run format:check && npm run build` (`oxlint --deny-warnings` + `oxfmt`, nunca `npx prettier`).
- **Fotos (`src/originals/`):** sigue `.agents/skills/upload-photos/SKILL.md` (`node scripts/process-images.js` y pregunta al usuario por `place` + `comment` opcional).
- **Cambios visuales:** verifica en navegador real (desktop + iPhone, 0 errores de consola, teselas visibles) y genera el informe HTML → [visual-qa.md](docs/references/visual-qa.md).
- **CodeRabbit / PRs:** **no ejecutes** `coderabbit review` en local salvo petición expresa (nunca `--use-credits`); abre PRs en **Draft** y pasa a Ready una sola vez → [coderabbit-pr-workflow.md](docs/references/coderabbit-pr-workflow.md).

## 2. Decision Guards (`DECISIONS.md`)

- Si ves `// DEC-XXX` en el código, lee su entrada en [DECISIONS.md](DECISIONS.md) antes de editar o refactorizar.
- Si introduces un trade-off no convencional, añade una entrada en `DECISIONS.md` y su comentario `// DEC-XXX`.

## 3. Estándares de Código, Testing y UI

- **TypeScript estricto:** Tipos explícitos en parámetros y retornos; evita `any` (`unknown` + narrowing).
- **Imports y componentes React:** Usa el alias `@/` para imports dentro de `src/` en lugar de rutas relativas multi-nivel (`../../`, `../../..`), sin cambiar imports que salgan fuera de `src/` (`scripts/`, `.agents/`, `package.json`). Evita `React.FC`/`FC` y declara componentes como funciones flecha con props tipadas y retorno explícito (`ReactElement`). Importa tipos y utilidades directamente desde `'react'` (`ReactElement`, `ReactNode`, `Fragment`, `ErrorInfo`, `RefObject`, etc.) en lugar de usar el namespace `React.*`.
- **Testing outside-in (`@yabbadabbadev/pepito`):** Toda slice con comportamiento observable incluye su test de flujo en `src/tests/flows/*.browser.test.tsx` usando `mount(<App />)` y helpers en `src/tests/flows/helpers.ts` (sin red real ni mocks internos) → [testing-outside-in.md](docs/references/testing-outside-in.md).
- **Componentes pequeños:** Responsabilidad única (~150–200 líneas), estilos en `.css` local y Providers `{ state, actions, meta }` → [component-architecture.md](docs/references/component-architecture.md).
- **Feature Flags (ConfigCat):** Declara flags en `src/services/featureFlags/flags.ts`; toda feature con flag incluye slice final de retirada (`pending-delete`, nunca borrar antes de validar en prod) → [feature-flags-lifecycle.md](docs/agent-playbooks/feature-flags-lifecycle.md).
- **UI y plataforma web:** Usa `impeccable`, `design-taste-frontend` y `modern-web-guidance` (Baseline _Widely Available_; sin `legacy-scan`).

## 4. Flujo Multi-Slice y Orquestación en Orca

1. **Planificación:** `brainstorming` → `writing-plans` (evaluando Feature Flag + slice de retirada). Spec y plan deben estar mergeados en `master` antes de despachar subworktrees.
2. **Umbral multi-slice y HARD GATE:** Toda petición con ≥ 2 bloques funcionales o varios módulos es **multi-slice** (`1 slice = 1 subissue = 1 subworktree = 1 PR`) vía **Orca**, no edición directa en el worktree madre (salvo dispensa expresa). Prohibido editar `src/` desde el worktree madre sin spec/plan en `master`, issue madre (`[feature-plan]`) + subissues y subworktrees despachados.
3. **Human-in-the-loop:** **NUNCA mergear a `master`** sin aprobación explícita del usuario ni hacer fallback silencioso de agente/modelo. Mantén la issue madre abierta hasta completar la slice de retirada de flag si aplica.
4. **Retrospectiva:** Al cerrar cualquier feature multi-slice, propón una retrospectiva con [retro/SKILL.md](.agents/skills/retro/SKILL.md).

## 5. Mapa de Documentación (Cargar Bajo Demanda)

| Documento                                                                     | Cuándo cargarlo                                    |
| ----------------------------------------------------------------------------- | -------------------------------------------------- |
| [testing-outside-in.md](docs/references/testing-outside-in.md)                | Tests en `src/tests/flows/`, helpers UI, MSW, Node |
| [component-architecture.md](docs/references/component-architecture.md)        | Nuevos componentes React, CSS, Context Providers   |
| [coderabbit-pr-workflow.md](docs/references/coderabbit-pr-workflow.md)        | Abrir/actualizar PRs, PRs apiladas, `autofix`      |
| [visual-qa.md](docs/references/visual-qa.md)                                  | QA en navegador real e informe HTML antes/después  |
| [orca-orchestration.md](docs/agent-playbooks/orca-orchestration.md)           | Despacho de workers, Stacked PRs, `gh event`       |
| [feature-flags-lifecycle.md](docs/agent-playbooks/feature-flags-lifecycle.md) | Alta, testing y retirada de Feature Flags          |
| [DECISIONS.md](DECISIONS.md)                                                  | Al encontrar `// DEC-XXX` o añadir trade-offs      |
| [README.md](README.md)                                                        | Setup local, scripts, env vars y despliegue        |
