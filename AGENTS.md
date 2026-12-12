# AI Agent Guidelines & Ground Rules

Directrices esenciales para agentes de IA en este repositorio. Concisas, deterministas y alineadas con la estructura real del proyecto.

---

## 1. Verificación Determinista
Antes de dar una tarea por completada, ejecuta siempre los scripts del proyecto:
- **Tests:** `npm test -- --run`
- **Lint & Build:** `npm run lint && npm run build`
- **Pipeline de fotos:** `node scripts/process-images.js` (automático en `dev` y `build`). Al añadir nuevas fotos a `src/originals/` de forma agéntica, pregunta siempre al usuario por `place` (lugar) y un `comment` opcional de una frase para registrarlos en `src/photos-annotations.json` antes de cerrar la tarea.
- **QA en navegador real e informe visual:** Obligatorio para cualquier cambio que influya en la visual de la aplicación (nuevas fotos/pines, modales, CSS, RWD, mapa `Map.tsx`, `vite.config.ts` o capas WebGL/Canvas; los mocks de Vitest no detectan fallos de Web Workers ni renderizado real). Verifica en navegador real con el MCP de Chrome DevTools (`chrome-devtools`, o Chrome headless vía CDP como respaldo), comprobando desktop e iPhone (`390x844` / `375x667`), 0 errores de consola y teselas visibles. Genera el **informe de QA en HTML** usando siempre el generador determinista `node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` (autosuficiente, compatible con `file://`, con toggle interactivo **Deslizador vs Lado a lado**, vídeos sincronizados antes/después e índice automático `visual-tests/index.html`). La carpeta `visual-tests` vive en el repo principal (`git rev-parse --git-common-dir`/..) y se enlaza automáticamente vía symlink en cada worktree (`scripts/ensure-visual-tests-link.mjs`, ejecutado explícitamente en `npm run dev`, `npm run qa:link` y al generar informes — sin usar `postinstall`), de modo que sigue gitignorada y **sobrevive al borrado de cualquier worktree**. Incluye siempre un enlace clicable `file:///.../visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` para abrirlo directamente en Chrome o en el navegador de Orca.

---

## 2. Decision Guards (`DECISIONS.md`)
- Si ves `// DEC-XXX` en el código, lee su entrada en `DECISIONS.md` antes de editar o refactorizar.
- Si introduces un trade-off no convencional, añade una entrada en `DECISIONS.md` y su comentario `// DEC-XXX`.

---

## 3. Calidad, Pruebas y Estructura

- **TypeScript estricto:** Tipos explícitos en parámetros y retornos. Evita `any`; usa `unknown` con type narrowing si es necesario.
- **TDD (Red-Green-Refactor):** Escribe o actualiza el test en `src/pages/__tests__/` antes de implementar o cambiar el código en `src/`.
- **Mocking con MSW:** Sin peticiones de red reales en tests. Centraliza los mocks en `src/mocks/handlers.ts`.
- **Componentes pequeños:** Responsabilidad única y máximo 150 líneas por archivo. Extrae lógica compleja o efectos a custom hooks (`src/hooks/`).
- **Estructura obligatoria de componentes:**
  - Ruta: `src/pages/[PageName]/components/[ComponentName]/` o `src/app/components/[ComponentName]/`
  - Archivos: `[ComponentName].tsx`, `[ComponentName].css`, `types.ts` (si aplica) e `index.ts` (`export * from './[ComponentName]'`).
  - Estilos en el `.css` local; prohíbese usar estilos inline complejos.
  - Estado interactivo complejo desacoplado vía Context Provider con interfaz `{ state, actions, meta }`.
- **Diseño y UI:** Uso obligatorio de las skills `impeccable` y `design-taste-frontend` para auditorías de diseño, contraste, tipografía, RWD móvil y evitar estética genérica (*AI slop*).

---

## 4. Composición de Conocimiento
- Consulta `README.md` para setup, scripts y pipeline de imágenes.
- Usa `docs/superpowers/specs/` para especificaciones y `docs/superpowers/plans/` para planes paso a paso en tareas complejas. Cualquier plan referenciado en issues de GitHub debe estar mergeado en `master` antes de despachar subworktrees.
- Extrae aprendizajes duraderos en `docs/` cuando aporten valor a futuras sesiones.

---

## 5. Flujo de Trabajo Estándar (Modus Operandi) y Orquestación en Orca
1. **Diseño y Planificación:** `brainstorming` -> `writing-plans` (especificación y plan en `master` antes de despachar subworktrees).
2. **Issues en GitHub:** Issue madre y subissues por cada slice.
3. **Orquestación en Orca (1 slice = 1 subworktree = 1 PR):** Worktree madre coordinando subworktrees por slice (en paralelo si son independientes, en serie/apilados si tienen dependencias).
4. **Comunicación inter-agentes:** Coordinación activa entre worktree madre y subworktrees mediante `orca orchestration send` y `orca orchestration check`.
5. **QA en navegador real e informe visual (antes de pedir revisión):** Validación en desktop e iPhone y generación del informe HTML antes (`master`) vs después (rama PR) en `visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` (compartido con el repo principal vía symlink automático para sobrevivir al borrado de worktrees), entregando siempre el enlace clicable `file://` para abrirlo en Chrome o en el navegador de Orca.
6. **Human-in-the-loop en PRs y limpieza:** Cada slice abre su propia PR contra `master` (o apilada sobre la rama padre si depende de otra slice), referenciando su subissue (`Closes #<id>`). **NUNCA mergear automáticamente a `master` sin aprobación explícita del usuario:** deja las PRs abiertas junto con el informe de QA visual esperando revisión humana; solo tras su autorización expresa se mergean (o las mergea el propio usuario en GitHub) y se cierran/limpian los subworktrees asociados.
7. **Retrospectiva obligatoria en features multi-slice:** Al finalizar la implementación de cualquier feature compuesta por varias slices, **propón siempre realizar una retrospectiva** usando la skill del proyecto `.agents/skills/retro/SKILL.md` (Matt Pocock `retro`) para capturar mejoras en `AGENTS.md`, CI o herramientas.

- **Dependencias en subworktrees:** Los child worktrees nuevos nacen sin `node_modules/`; incluye `npm ci` en el spec antes de ejecutar tests o build.
- **Harness OpenCode (`--agent opencode`):** Tras `worker-start`, comprueba con `worker-read` que el primer turno arrancó (si queda en idle, envía la tarea con `orca orchestration send`). Evita comandos `env | grep` en el spec para no disparar prompts de permisos bloqueantes.
- **PRs apiladas y flags CLI:** Al mergear PRs apiladas tras aprobación humana, re-apunta la rama base a `master` en orden secuencial antes de mergear/borrar la rama padre y usa `gh api` (sin prompts interactivos). Flags exactos: `orca orchestration worker-read --limit <n>`, `orca worktree rm --force`, `gh pr diff --name-only`.
