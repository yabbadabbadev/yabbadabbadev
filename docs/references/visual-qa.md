# Reference: QA en Navegador Real e Informe Visual

Carga este documento cuando realices cambios que afecten a la visual de la aplicación (fotos/pines, modales, CSS, RWD, `Map.tsx`, `vite.config.ts` o capas WebGL/Canvas).

## 1. Verificación en Navegador Real

1. Comprueba la app con el MCP `chrome-devtools` (o Chrome headless vía CDP como respaldo).
2. Verifica **desktop** e **iPhone** (`390x844` / `375x667`).
3. Confirma **0 errores de consola** y **teselas del mapa visibles**.

## 2. Informe Visual HTML Determinista (local)

Genera siempre el informe antes (`master`) vs después (rama PR) con el script determinista (autosuficiente, compatible con `file://`, toggle **Deslizador vs Lado a lado**, vídeos sincronizados e índice automático `visual-tests/index.html`):

```bash
node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html
```

- La carpeta `visual-tests` vive en el repo principal (`git rev-parse --git-common-dir`/..) y se enlaza automáticamente vía symlink en cada worktree (`scripts/ensure-visual-tests-link.mjs`, ejecutado en `npm run dev`, `npm run qa:link` y al generar informes — sin usar `postinstall`), por lo que sigue gitignorada y **sobrevive al borrado de cualquier worktree**.
- Entrega siempre un enlace clicable `file:///.../visual-tests/<YYYY-MM-DD>-<feature-o-slice>/index.html` para abrirlo directamente en Chrome o en el navegador de Orca.

### Flags adicionales para artefactos autocontenidos

- `--inline`: incrusta las imágenes en `--out` en Base64 **deduplicadas** (cada captura se guarda una sola vez aunque se use en _Deslizador_ y _Lado a lado_).
- `--artifact-out <artifact.html>`: genera una copia autocontenida pensada para GitHub PR Artifacts junto al `index.html` local (sin vídeos en Base64; muestra un aviso hacia el artefacto Markdown compañero si el informe incluye vídeos).
- `--markdown-out <artifact.md>`: genera el Markdown compañero para publicar vídeos (y opcionalmente capturas con `--markdown-include-images`) vía `--attach`.
- `--image-format webp|webp-lossless|png|jpeg` (por defecto `webp`) y `--image-quality <1-100>` (por defecto `90`).

## 3. Publicar en GitHub Pull Request Artifacts (obligatorio en PRs visuales)

En toda PR con cambios visuales, **publica automáticamente** el informe en la pestaña **Artifacts** justo después de abrir la PR en Draft (sin pedir confirmación previa; esta política autoriza explícitamente el `gh pr-artifact publish` del informe QA de la PR). Si hay cambios visuales posteriores en la misma PR, vuelve a ejecutarlo para actualizar el artefacto en el nuevo `HEAD`.

Requisitos únicos por máquina/cuenta:

1. En GitHub.com: **foto de perfil → Feature preview → Pull Request Artifacts → Enable**.
2. Instalar la extensión (y su skill opcional):
   ```bash
   gh extension install github/gh-pr-artifact
   gh skill install github/gh-pr-artifact
   ```

Comando (genera `artifact.html` deduplicado en WebP q90 y, si hay vídeos, `artifact.md` con `--attach` automático):

```bash
npm run qa:artifact -- --pr <numero-o-url> --config visual-tests/<YYYY-MM-DD>-<feature-o-slice>/report.json
```

> Si en una máquina o token concreto `gh-pr-artifact` no está instalado o devuelve un error de permisos/preview, informa del error y entrega igualmente el enlace local `file:///...` sin bloquear la PR.

Opciones útiles:

- `--dry-run`: genera los artefactos locales e imprime los comandos `gh pr-artifact publish` sin subir nada.
- `--commit <full-oid>`: asocia el artefacto a un commit exacto (por defecto el `HEAD` del PR).
- `--name-prefix "Visual QA"`: prefijo de nombre (se sanitiza automáticamente; GitHub rechaza paréntesis y símbolos fuera de letras, números, espacios, `.`, `_` y `-`).
- `--image-format webp-lossless` o `png`: úsalo si necesitas revisar fidelidad exacta de píxel/color. En nuestro mapa con relieve y polaroids, `webp` q90 reduce el peso **~81–85 %** frente a PNG manteniendo bordes y texto nítidos (y `webp-lossless` reduce ~31 % sin pérdida).
- `--with-markdown`: publica también un artefacto Markdown con las capturas aunque no haya vídeos.

### Límites conocidos (public preview)

- **`embedded_html`:** documento único UTF-8 (sin `--attach` ni rutas relativas); techo práctico de **~16 MiB**. Con deduplicación + WebP q90, un informe de 4 capturas baja de ~7 MB (PNG duplicado) a **~600 KB**.
- **`generic` Markdown (`--attach`):** hasta 50 archivos; imágenes ≤ **10 MiB**; vídeos MP4/MOV/WebM ≤ **10 MiB** en organizaciones con plan `free` (`yabbadabbadev` está en `free`).
- **Versionado:** republicar con el mismo `--name` actualiza el artefacto existente (conserva historial de versiones) en lugar de llenar el PR de comentarios.
