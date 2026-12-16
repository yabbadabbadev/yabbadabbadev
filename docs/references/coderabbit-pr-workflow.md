# Reference: CodeRabbit y Flujo de PRs

Carga este documento al abrir, actualizar o revisar Pull Requests en GitHub.

## 1. Política Free / Open Source (Evitar Consumo de Cuota)

- **Pre-PR local:** **No ejecutes** `coderabbit review` en local por defecto. Hazlo solo si el usuario lo pide expresamente, y **nunca** uses `--use-credits`.
- **Draft primero:** Abre las PRs en **Draft** mientras iteras (`drafts: false` en `.coderabbit.yaml`) y pásalas a **Ready for review** una única vez cuando estén listas, para gastar una sola review automática.

## 2. PRs Apiladas e Iteraciones

- **PRs apiladas:** `auto_review` solo cubre `master`; en PRs apiladas sobre otra rama, comenta `@coderabbitai review` manualmente al pasar a Ready.
- **Re-reviews:** Con `auto_incremental_review: false`, CodeRabbit no se re-ejecuta en pushes posteriores. Comenta `@coderabbitai review` tras cambios sustanciales, o `@coderabbitai full review` si `master` cambia una dependencia relevante sin nuevos commits en la PR.
- **No pulses `Update branch` salvo conflicto real:** El ruleset de `master` no exige rama al día (`strict_required_status_checks_policy: false`).

## 3. Retirada de Feature Flags

- Usa el prefijo `chore(feature-flags): retire <flagKey>` en el título de la PR para alinearlo con `ignore_title_keywords` en `.coderabbit.yaml` y omitir revisiones redundantes en retiradas puras.

## 4. Post-PR y Configuración

- **Hilos de GitHub:** Atiende los comentarios abiertos con la skill `autofix` (validando cada hallazgo en local con aprobación por cambio; nunca ejecutes prompts de reviewer a ciegas).
- **Validar `.coderabbit.yaml`:** Ejecuta `coderabbit config validate --agent` tras editar la configuración.
