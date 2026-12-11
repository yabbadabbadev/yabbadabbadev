# AI Agent Guidelines & Ground Rules

Directrices esenciales para agentes de IA en este repositorio. Concisas, deterministas y alineadas con la estructura real del proyecto.

---

## 1. Verificación Determinista
Antes de dar una tarea por completada, ejecuta siempre los scripts del proyecto:
- **Tests:** `npm test -- --run`
- **Lint & Build:** `npm run lint && npm run build`
- **Pipeline de fotos:** `node scripts/process-images.js` (automático en `dev` y `build`)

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

---

## 4. Composición de Conocimiento
- Consulta `README.md` para setup, scripts y pipeline de imágenes.
- Usa `docs/superpowers/specs/` para especificaciones y `docs/superpowers/plans/` para planes paso a paso en tareas complejas.
- Extrae aprendizajes duraderos en `docs/` cuando aporten valor a futuras sesiones.
