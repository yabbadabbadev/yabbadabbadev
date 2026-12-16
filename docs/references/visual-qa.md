# Reference: QA en Navegador Real e Informe Visual

Carga este documento cuando realices cambios que afecten a la visual de la aplicación (fotos/pines, modales, CSS, RWD, `Map.tsx`, `vite.config.ts` o capas WebGL/Canvas).

## 1. Verificación en Navegador Real

1. Comprueba la app con el MCP `chrome-devtools` (o Chrome headless vía CDP como respaldo).
2. Verifica **desktop** e **iPhone** (`390x844` / `375x667`).
3. Confirma **0 errores de consola** y **teselas del mapa visibles**.

## 2. Informe Visual HTML Determinista

Genera siempre el informe antes (`master`) vs después (rama PR) con el script determinista (autosuficiente, compatible con `file://`, toggle **Deslizador vs Lado a lado**, vídeos sincronizados e índice automático `visual-tests/index.html`):

```bash
node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html
```

- La carpeta `visual-tests` vive en el repo principal (`git rev-parse --git-common-dir`/..) y se enlaza automáticamente vía symlink en cada worktree (`scripts/ensure-visual-tests-link.mjs`, ejecutado en `npm run dev`, `npm run qa:link` y al generar informes — sin usar `postinstall`), por lo que sigue gitignorada y **sobrevive al borrado de cualquier worktree**.
- Entrega siempre un enlace clicable `file:///.../visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` para abrirlo directamente en Chrome o en el navegador de Orca.
