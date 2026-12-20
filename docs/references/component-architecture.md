# Reference: Arquitectura de Componentes y Estado

Carga este documento cuando crees, dividas o refactorices componentes React en `src/`.

## 1. Tamaño, Firma y Responsabilidad Única

- Declara componentes como funciones flecha con props tipadas y retorno explícito `ReactElement`, importando tipos y utilidades directamente desde `'react'` (`ReactElement`, `ReactNode`, `Fragment`, `ErrorInfo`, `RefObject`, etc.). Sin `FC`/`React.FC` ni namespace `React.*` (validado por `.oxlintrc.json`).
- Mantén cada componente pequeño y con una única responsabilidad (~150–200 líneas orientativas).
- Extrae lógica de estado compleja, timers o efectos a custom hooks en `src/hooks/` o hooks locales del componente.

## 2. Estructura Obligatoria de Carpetas

Ubica cada componente en `src/pages/[PageName]/components/[ComponentName]/` o `src/app/components/[ComponentName]/` con:

- `[ComponentName].tsx`
- `[ComponentName].css` (estilos en el `.css` local; prohibido usar estilos inline complejos)
- `types.ts` (si aplica)
- `index.ts` (`export * from './[ComponentName]'`)

## 3. Context Providers (`{ state, actions, meta }`)

- Desacopla el estado interactivo complejo mediante un Context Provider con interfaz `{ state, actions, meta }`.
- Separa `context.ts` (contexto + hooks consumidores) del archivo Provider `.tsx` para cumplir `oxlint` (`react-refresh/only-export-components`) y mantener archivos pequeños.
