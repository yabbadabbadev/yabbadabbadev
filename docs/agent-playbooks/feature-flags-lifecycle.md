# Playbook: Ciclo de Vida de Feature Flags (ConfigCat)

Guía operativa para dar de alta, probar y retirar feature flags en ConfigCat (plan Forever Free, límite de 10 flags). Referenciada desde `AGENTS.md`.

## 1. Declaración y Consumo en Código

- Declara toda flag como constante en `FEATURE_FLAGS` y su valor seguro por defecto en `DEFAULT_FEATURE_FLAGS` en `src/services/featureFlags/flags.ts`.
- Consúmela siempre por referencia (`useFeatureFlag(FEATURE_FLAGS.MY_FLAG)`), nunca con strings literales hardcodeados.
- Gestiona flags en `Test Environment` y `Production Environment` vía el MCP `configcat` (usa `update-setting-value-v2` para actualizar valores, ya que la config usa `evaluationVersion: "v2"`).

## 2. Testing Outside-In con Feature Flags

**NO** crees suites dedicadas a testear la librería de flags ni la fontanería interna de ConfigCat; pruébala dentro del flujo de usuario real (`src/tests/flows/<feature>.browser.test.tsx`) usando `withFeatureFlags([...])` (prohibido importar `createConfigCatPayload` o `CONFIGCAT_CDN_URL_PATTERN` directamente en flow tests, forzado por `oxlint`):

- **Tests positivos (flag ON):** prueban el flujo completo del usuario con la feature activa. Son **permanentes**; al retirar la flag solo se elimina el override de ConfigCat y el test permanece.
- **Tests negativos / efímeros (flag OFF):** prueban que con la flag apagada el usuario no ve ni accede a la feature. Agrúpalos siempre en un bloque marcado con `// @ephemeral-ff: <FLAG_NAME>` y `describe('[FF: <FLAG_NAME>] ...')` para localizarlos y eliminarlos por completo al retirar la flag.

## 3. Slice Obligatoria de Retirada

Durante `brainstorming`, decide explícitamente si la feature necesita flag (rollout gradual, riesgo en producción o desacoplar deploy de release). Si lleva flag:

1. El plan y las subissues de GitHub **DEBEN** incluir una **última slice dedicada a la retirada de la flag**.
2. **Prefijo estándar de PR y commit:** usa `chore(feature-flags): retire <flagKey>` en el título de la PR para alinearlo con `.coderabbit.yaml` (`ignore_title_keywords`) y omitir tanto la revisión de CodeRabbit en GitHub como la pasada local en retiradas puras.
3. **Protección antes de validar el rollout:** no despaches la PR de retirada (o ábrela en **Draft** con etiqueta **`do-not-merge`**) hasta que el usuario haya validado la flag activa en producción; nunca la pases a `Ready for review` ni etiquetes `pending-delete` antes de esa validación.
4. En la slice de retirada:
   - Elimina ramas condicionales y la constante en `src/services/featureFlags/flags.ts`.
   - Quita los overrides de ConfigCat de los tests permanentes y borra por completo los bloques `@ephemeral-ff: <FLAG_NAME>`.
   - **NUNCA borres la flag en ConfigCat durante la PR de retirada** (clientes SPA cacheados pueden seguir evaluándola): etiquétala con el tag `pending-delete` vía MCP `configcat` anotando `retired-at: YYYY-MM-DD (PR #<num>)` en `hint` al pasarla a Ready / mergearla.
5. **Un plan y su issue madre NO se cierran** hasta que la slice de retirada esté completada y mergeada (salvo _kill switches_ permanentes justificados explícitamente en el spec).

## 4. Borrado Definitivo Post-Merge (Cooldown de 72h)

El borrado definitivo en ConfigCat ocurre solo **después del merge y deploy**, únicamente cuando:

- El reporter de telemetría (`flagEvaluated` → Redis `ff:last_seen:production`, #187) lleve desplegado al menos un cooldown completo (72h, habilitado explícitamente con `FF_CLEANUP_ENABLED=true`).
- Hayan pasado **≥ 72 horas** desde `retired-at` (`FF_RETIRE_COOLDOWN_HOURS`).
- Se confirmen **0 evaluaciones en las últimas 72 horas** en telemetría (nunca uses descargas de `config_v6.json` como proxy).
- La flag ya no exista en `src/services/featureFlags/flags.ts`.
