# AI Agent Guidelines & Ground Rules

Directrices esenciales para agentes de IA en este repositorio. Concisas, deterministas y alineadas con la estructura real del proyecto.

---

## 1. Verificación Determinista

Antes de dar una tarea por completada, ejecuta siempre los scripts del proyecto:

- **Tests:** `npm test -- --run`
- **Lint, Format & Build:** `npm run lint && npm run format:check && npm run build` (`oxlint` + `oxfmt`, nunca `npx prettier`; ejecuta `npm run format` en local antes de commitear si hay cambios de formato).
- **Pipeline de fotos:** `node scripts/process-images.js` (automático en `dev` y `build`). Al añadir nuevas fotos a `src/originals/` de forma agéntica, pregunta siempre al usuario por `place` (lugar) y un `comment` opcional de una frase para registrarlos en `src/photos-annotations.json` antes de cerrar la tarea.
- **QA en navegador real e informe visual:** Obligatorio para cualquier cambio que influya en la visual de la aplicación (nuevas fotos/pines, modales, CSS, RWD, mapa `Map.tsx`, `vite.config.ts` o capas WebGL/Canvas, para verificar estética, contraste, RWD y comparativa visual antes/después). Verifica en navegador real con el MCP de Chrome DevTools (`chrome-devtools`, o Chrome headless vía CDP como respaldo), comprobando desktop e iPhone (`390x844` / `375x667`), 0 errores de consola y teselas visibles. Genera el **informe de QA en HTML** usando siempre el generador determinista `node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` (autosuficiente, compatible con `file://`, con toggle interactivo **Deslizador vs Lado a lado**, vídeos sincronizados antes/después e índice automático `visual-tests/index.html`). La carpeta `visual-tests` vive en el repo principal (`git rev-parse --git-common-dir`/..) y se enlaza automáticamente vía symlink en cada worktree (`scripts/ensure-visual-tests-link.mjs`, ejecutado explícitamente en `npm run dev`, `npm run qa:link` y al generar informes — sin usar `postinstall`), de modo que sigue gitignorada y **sobrevive al borrado de cualquier worktree**. Incluye siempre un enlace clicable `file:///.../visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` para abrirlo directamente en Chrome o en el navegador de Orca.
- **CodeRabbit (Free / Open Source):**
  - **Pre-PR (selectivo):** Antes de abrir una PR con cambios relevantes, ejecuta una pasada local con la skill `code-review` (`coderabbit review --agent --base master --include-untracked` o contra la rama base de la slice) para resolver hallazgos `critical` y `major` incluyendo archivos nuevos sin `git add` (máx. 1–2 pasadas; **nunca** uses `--use-credits` para respetar la cuota gratuita).
  - **Post-PR (hilos de GitHub):** Atiende los comentarios abiertos de CodeRabbit en PRs usando la skill `autofix` (validando cada hallazgo en local con aprobación por cambio, sin ejecutar prompts de reviewer a ciegas, y pasando tests/lint/build antes del push).
  - **Configuración:** Valida cualquier cambio en `.coderabbit.yaml` con `coderabbit config validate --agent` (skill `coderabbit-config`).

---

## 2. Decision Guards (`DECISIONS.md`)

- Si ves `// DEC-XXX` en el código, lee su entrada en `DECISIONS.md` antes de editar o refactorizar.
- Si introduces un trade-off no convencional, añade una entrada en `DECISIONS.md` y su comentario `// DEC-XXX`.

---

## 3. Calidad, Pruebas y Estructura

- **TypeScript estricto:** Tipos explícitos en parámetros y retornos. Evita `any`; usa `unknown` con type narrowing si es necesario.
- **Testing outside-in con `@yabbadabbadev/pepito` (Vitest Browser Mode):** Por defecto, toda funcionalidad, flujo de usuario o cambio de UI se prueba **outside-in** en navegador real (Chromium via Vitest Browser Mode) en `src/tests/flows/*.browser.test.tsx`, montando `<App />` completo con `mount()` de `@yabbadabbadev/pepito/react` y sin mockear componentes, hooks, contextos, Leaflet ni `<dialog>`. **Prohibido testear detalles de implementación de infraestructura transversal** (como la fontanería interna de ConfigCat o helpers internos de overrides).
- **Convención de testing outside-in con Feature Flags:** Cuando una feature esté protegida por una flag, **NO** crees suites dedicadas a testear la librería de flags; pruébala dentro del propio flujo de usuario de la feature (`src/tests/flows/<feature>.browser.test.tsx`):
  - **Tests positivos (flag ON):** prueban el flujo completo del usuario con la feature activa. Son **permanentes**; al retirar la flag solo se quita el override de ConfigCat y el test permanece.
  - **Tests negativos / efímeros (flag OFF):** prueban que con la flag apagada el usuario no ve ni accede a la feature. Agrúpalos siempre en un bloque marcado con `// @ephemeral-ff: <FLAG_NAME>` y `describe('[FF: <FLAG_NAME>] ...')` para localizarlos y eliminarlos por completo al retirar la flag.
- **Cuándo mantener tests unitarios en Node (`--project node`):** Exclusivamente para scripts CLI de Node (`scripts/`, `.agents/skills/`) o funciones utilitarias puras sin reflejo directo en flujos de usuario (p. ej. matemática geodésica en `routeGeometry.ts` o cálculo puro en `mapViewport.ts`).
- **Red y mocking con MSW + Pepito:** Sin peticiones de red reales en tests. Centraliza los handlers por defecto en `src/mocks/handlers.ts` (consumidos por `setupNetwork(handlers)` en `setupBrowserTests.ts`), usa overrides por test en `mount(<App />, { network: [http.get(...)] })` (importando `mount` desde `@yabbadabbadev/pepito/react`) y verifica el tráfico con los matchers de Pepito (`get`/`post` importados desde `@yabbadabbadev/pepito`: `toHaveBeenRequested`, `toHaveBeenIntercepted`, `toHaveRespondedWith`, `toHaveNoUnhandledRequests`). Tras actualizar `msw`, sincroniza `public/mockServiceWorker.js` con `npx msw init public --save`. En entornos limpios, instala Chromium con `npx playwright install chromium`.
- **Componentes pequeños:** Responsabilidad única y máximo 150 líneas por archivo. Extrae lógica compleja o efectos a custom hooks (`src/hooks/`).
- **Estructura obligatoria de componentes:**
  - Ruta: `src/pages/[PageName]/components/[ComponentName]/` o `src/app/components/[ComponentName]/`
  - Archivos: `[ComponentName].tsx`, `[ComponentName].css`, `types.ts` (si aplica) e `index.ts` (`export * from './[ComponentName]'`).
  - Estilos en el `.css` local; prohíbese usar estilos inline complejos.
  - Estado interactivo complejo desacoplado vía Context Provider con interfaz `{ state, actions, meta }`, separando `context.ts` + hooks del Provider `.tsx` para cumplir `oxlint` (`react-refresh/only-export-components`) y el límite de 150 líneas.
- **Feature Flags (ConfigCat — Forever Free):** Declara toda flag como constante en `FEATURE_FLAGS` y su valor seguro por defecto en `DEFAULT_FEATURE_FLAGS` (`src/featureFlags/flags.ts`), y consúmela siempre por referencia (`useFeatureFlag(FEATURE_FLAGS.MY_FLAG)`), nunca con strings literales hardcodeados. Gestiona flags en `Test Environment` y `Production Environment` vía el MCP `configcat` respetando el límite de 10 flags del plan gratuito. **NUNCA borres una flag en ConfigCat durante la PR de retirada** (ni antes del merge ni inmediatamente tras él, porque clientes SPA cacheados pueden seguir evaluándola): etiquétala con el tag `pending-delete` en ConfigCat anotando `retired-at: YYYY-MM-DD` y la PR en `hint`. El borrado definitivo ocurre solo **después del merge** y únicamente cuando el reporter de telemetría (`flagEvaluated` → Redis `ff:last_seen:production`, #187) lleve desplegado al menos un cooldown completo (72h, habilitado explícitamente con `FF_CLEANUP_ENABLED=true`), hayan pasado ≥72h desde `retired-at`, se confirmen **0 evaluaciones en las últimas 72 horas** (`FF_RETIRE_COOLDOWN_HOURS`) y la flag ya no exista en `src/featureFlags/flags.ts` (nunca uses descargas de `config_v6.json` como proxy).
- **Diseño y UI:** Uso obligatorio de las skills `impeccable` y `design-taste-frontend` para auditorías de diseño, contraste, tipografía, RWD móvil y evitar estética genérica (_AI slop_).

---

## 4. Composición de Conocimiento

- Consulta `README.md` para setup, scripts y pipeline de imágenes.
- Usa `docs/superpowers/specs/` para especificaciones y `docs/superpowers/plans/` para planes paso a paso en tareas complejas. Cualquier plan referenciado en issues de GitHub debe estar mergeado en `master` antes de despachar subworktrees.
- Extrae aprendizajes duraderos en `docs/` cuando aporten valor a futuras sesiones.

---

## 5. Flujo de Trabajo Estándar (Modus Operandi) y Orquestación en Orca

1. **Diseño y Planificación:** `brainstorming` -> `writing-plans` (especificación y plan en `master` antes de despachar subworktrees).
   - **Evaluación obligatoria de Feature Flag (ConfigCat) y slice de retirada:** En cada feature nueva, decide explícitamente durante `brainstorming` si necesita Feature Flag (rollout gradual, riesgo en producción o desacoplar deploy de release). Si lleva flag, el plan y las subissues de GitHub **DEBEN** incluir una **última slice dedicada a la retirada de la flag** (eliminar ramas condicionales, quitarla de `src/featureFlags/flags.ts`, eliminar los bloques `@ephemeral-ff: <FLAG_NAME>` y overrides de tests, y **etiquetarla con `pending-delete` en ConfigCat** vía MCP anotando `retired-at: YYYY-MM-DD` en `hint`, sin borrarla todavía). **Un plan y su issue madre NO se pueden cerrar hasta que la slice de retirada de la flag esté completada y mergeada** (salvo _kill switches_ permanentes justificados explícitamente en el spec). El borrado definitivo en ConfigCat ocurre solo **después del merge**, una vez que el job diario compruebe ausencia en `src/featureFlags/flags.ts` y **0 evaluaciones en las últimas 72 horas** en la telemetría `flagEvaluated` (Redis `ff:last_seen`, #187).
   - **Umbral obligatorio multi-slice:** Toda petición con **2 o más bloques funcionales** o que toque varios módulos/componentes se considera **multi-slice** y **DEBE** dividirse en slices (`1 slice = 1 subissue = 1 subworktree = 1 PR`). Solo hotfixes o cambios triviales de 1 única slice pueden implementarse directamente en el worktree actual.
   - **Precedencia sobre skills globales:** Tras `writing-plans`, la ejecución en este repositorio se realiza mediante **orquestación en Orca** (`orca orchestration`) y **NO** mediante edición directa en el worktree madre ni `subagent-driven-development` local, salvo autorización expresa del usuario.
   - **HARD GATE antes de editar `src/`:** En cualquier feature multi-slice queda **PROHIBIDO** escribir código en `src/` desde el worktree madre sin haber completado antes: (a) spec y plan mergeados en `master`, (b) issue madre y subissues creadas y vinculadas en GitHub, y (c) subworktrees despachados en Orca (salvo dispensa explícita del usuario).
2. **Issues en GitHub:** Crea la issue madre y una subissue por cada slice con `gh issue create` (vinculándolas en el cuerpo / sub-issues de GitHub) antes de despachar workers.
3. **Orquestación en Orca (1 slice = 1 subworktree = 1 PR):** El worktree madre coordina subworktrees por slice (en paralelo si son independientes, en serie/apilados si tienen dependencias) usando `orca orchestration` (`worker-start`, `worker-read`, `send`, `check`).
4. **Comunicación inter-agentes:** Coordinación activa entre worktree madre y subworktrees mediante `orca orchestration send` y `orca orchestration check`.
5. **QA en navegador real e informe visual (antes de pedir revisión):** Validación en desktop e iPhone y generación del informe HTML antes (`master`) vs después (rama PR) en `visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` (compartido con el repo principal vía symlink automático para sobrevivir al borrado de worktrees), entregando siempre el enlace clicable `file://` para abrirlo en Chrome o en el navegador de Orca.
6. **Human-in-the-loop en PRs, CodeRabbit y limpieza:** Cada slice abre su propia PR contra `master` (o apilada sobre la rama padre si depende de otra slice), referenciando su subissue (`Closes #<id>`). Incluye en el cierre de cada slice con cambios relevantes la pasada local pre-PR de CodeRabbit (`coderabbit review --agent --base <rama-base> --include-untracked`, sin `--use-credits`) y, una vez abierta la PR, atiende los hilos abiertos de CodeRabbit en GitHub con `autofix` antes de pedir revisión final (evitando bloqueos de merge por hilos sin resolver). **NUNCA mergear automáticamente a `master` sin aprobación explícita del usuario:** deja las PRs abiertas junto con el informe de QA visual esperando revisión humana; solo tras su autorización expresa se mergean (o las mergea el propio usuario en GitHub) y se cierran/limpian los subworktrees asociados. Si la feature tiene una slice de retirada de Feature Flag pendiente, mantén la issue madre abierta hasta completar esa retirada.
7. **Retrospectiva obligatoria en features multi-slice:** Al finalizar la implementación de cualquier feature compuesta por varias slices, **propón siempre realizar una retrospectiva** usando la skill del proyecto `.agents/skills/retro/SKILL.md` (Matt Pocock `retro`) para capturar mejoras en `AGENTS.md`, CI o herramientas.

- **Dependencias en subworktrees:** Los child worktrees nuevos nacen sin `node_modules/`; incluye `npm ci` en el spec antes de ejecutar tests o build.
- **Harness OpenCode (`--agent opencode`):** Tras `worker-start`, comprueba con `worker-read` que el primer turno arrancó (si queda en idle, envía la tarea con `orca orchestration send`). Evita comandos `env | grep` en el spec para no disparar prompts de permisos bloqueantes.
- **PRs apiladas, wakeups y flags CLI:** Al mergear PRs apiladas tras aprobación humana, re-apunta la rama base a `master` en orden secuencial antes de mergear/borrar la rama padre y usa `gh api` (sin prompts interactivos; si una PR re-apuntada necesita re-disparar CI, usa `gh api -X PUT repos/<owner>/<repo>/pulls/<n>/update-branch`). Al esperar CI en PRs con checks opcionales (p. ej. CodeRabbit), usa `gh pr checks <n> --required --watch`. Al despachar workers desde Antigravity CLI, programa un timer de respaldo (`schedule`) para revisar `orca orchestration check` por si el wakeup de Orca llega con retraso. Flags exactos: `orca orchestration worker-read --dispatch <id> --limit <n>`, `orca worktree rm --worktree path:<path> --force --delete-branch`, `gh pr diff --name-only`.
