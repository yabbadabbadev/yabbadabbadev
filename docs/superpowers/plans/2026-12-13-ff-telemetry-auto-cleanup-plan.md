# Plan de Implementación: Feature Flag Telemetry & Automated ConfigCat Cleanup (Vercel C1)

- **Spec:** `docs/superpowers/specs/2026-12-13-ff-telemetry-auto-cleanup-design.md`
- **Fecha:** 2026-12-13
- **Estrategia:** 3 slices ejecutadas mediante orquestación en Orca (`1 slice = 1 subissue = 1 subworktree = 1 PR`).

| Slice       | Rama                                  | Dependencias                  | Alcance                                                                                                                                                                                                        |
| ----------- | ------------------------------------- | ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Slice 1** | `alfupe/ff-telemetry-slice-1-api`     | `master`                      | `@upstash/redis`, `api/_lib/redis.ts`, `api/_lib/flagKeyValidation.ts`, `api/ff-telemetry.ts`, `vercel.json` rewrite, `tsconfig.node.json`, `.gitignore`, `vite.config.ts` + tests Node                        |
| **Slice 2** | `alfupe/ff-telemetry-slice-2-client`  | `master` (paralela a Slice 1) | `src/featureFlags/telemetry.ts` + hook `flagEvaluated` en `src/featureFlags/client.ts`                                                                                                                         |
| **Slice 3** | `alfupe/ff-telemetry-slice-3-cleanup` | Slice 1 (apilada)             | `@vercel/schedules`, `api/_lib/configcatAdmin.ts`, `api/_lib/cleanupRetiredFlags.ts`, `api/schedules/cleanup-retired-flags.ts`, `vercel.json` schedules, `.env.example`, `README.md`, `AGENTS.md` + tests Node |

---

## Slice 1 — Endpoint `POST /api/ff-telemetry` y Redis (`@upstash/redis`)

**Prerrequisito en subworktree:** ejecutar `npm ci` antes de cualquier comando.

### Pasos

1. **Instalar dependencia:**
   - `npm install @upstash/redis`
2. **Configuración base:**
   - `.gitignore`: añadir `.vercel` (si no está).
   - `tsconfig.node.json`: añadir `"api/**/*.ts"` en `include`.
   - `vercel.json`: actualizar rewrite SPA a:
     ```json
     {
       "rewrites": [
         {
           "source": "/((?!api/).*)",
           "destination": "/index.html"
         }
       ]
     }
     ```
   - `vite.config.ts`: quitar `'src/pages/__tests__/localOverrides.test.ts'` de `NODE_TEST_FILES` y añadir `'api/__tests__/ff-telemetry.test.ts'`.
3. **Implementar `api/_lib/redis.ts`:**
   - Exportar `FF_LAST_SEEN_HASH_KEY = 'ff:last_seen'`.
   - Exportar interfaz mínima `FlagTelemetryStore` (`hset`, `hgetall`, `hdel`) y `getRedisClient(): Redis | null` con inicialización lazy leyendo `KV_REST_API_URL ?? UPSTASH_REDIS_REST_URL` y `KV_REST_API_TOKEN ?? UPSTASH_REDIS_REST_TOKEN`.
4. **Implementar `api/_lib/flagKeyValidation.ts`:**
   - `MAX_FLAG_KEYS_PER_REQUEST = 20`.
   - `FLAG_KEY_REGEX = /^[a-zA-Z0-9_-]{1,64}$/`.
   - `parseTelemetryPayload(rawBody: string): string[] | null` (deduplica, valida array y formato).
   - `isAllowedOrigin(origin: string | null): boolean` (permite ausencia de header `Origin`, `https://yabbadabba.dev`, `https://www.yabbadabba.dev`, `https://*.vercel.app`, `http://localhost:*`, `http://127.0.0.1:*`).
5. **Implementar `api/ff-telemetry.ts`:**
   - Exportar `handleTelemetryRequest(request: Request, deps?: { store?: Pick<FlagTelemetryStore, 'hset'> | null; now?: () => number }): Promise<Response>` y `export async function POST(request: Request): Promise<Response>`.
   - Valida `Origin` (`403`), parsea payload (`400`), si no hay `store` retorna `204`, si hay `store` hace `store.hset(FF_LAST_SEEN_HASH_KEY, record)` y retorna `204`.
6. **Tests en Node (`api/__tests__/ff-telemetry.test.ts`):**
   - Rechaza orígenes no permitidos (`403`), payloads malformados o con >20 claves o caracteres inválidos (`400`).
   - Acepta JSON y `text/plain` (`sendBeacon`), escribe `HSET ff:last_seen` con timestamp y devuelve `204`.
   - Devuelve `204` (no-op) cuando Redis no está configurado.
7. **Verificación y CodeRabbit:**
   - `npm run format && npm test -- --run && npm run lint && npm run format:check && npm run build`
   - `coderabbit review --agent --base master --include-untracked`

---

## Slice 2 — Hook cliente `flagEvaluated` y Beacon deduplicado

**Prerrequisito en subworktree:** ejecutar `npm ci` antes de cualquier comando.

### Pasos

1. **Implementar `src/featureFlags/telemetry.ts`:**
   - `DEFAULT_TELEMETRY_ENDPOINT = '/api/ff-telemetry'`
   - `DEFAULT_FLUSH_DELAY_MS = 500`
   - `shouldEnableFlagTelemetry(): boolean`: devuelve `false` en `import.meta.env.MODE === 'test'`; `true` en producción (`import.meta.env.PROD`) o cuando `import.meta.env.VITE_FF_TELEMETRY_ENABLED === 'true'`.
   - `createFlagTelemetryReporter(options?)`:
     - Mantiene `reportedKeys = new Set<string>()` por instancia/sesión y `pendingKeys = new Set<string>()`.
     - `report(flagKey: string)`: ignora si ya está en `reportedKeys`, añade a `reportedKeys` y `pendingKeys`, programa `setTimeout(flush, delayMs)`.
     - `flush()`: envía `{ flagKeys }` vía `navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain;charset=UTF-8' }))` con fallback `fetch(endpoint, { method: 'POST', body, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {})`.
     - `dispose()`: limpia timer pendiente y hace `flush()` si quedan claves pendientes.
2. **Integrar en `src/featureFlags/client.ts` y `src/featureFlags/FeatureFlagsProvider.tsx`:**
   - En `createFeatureFlagsClient`: aceptar callback opcional `onFlagEvaluated?: (flagKey: string) => void` y suscribir `hooks.on('flagEvaluated', (details) => { if (details.key) onFlagEvaluated?.(details.key) })`.
   - En `FeatureFlagsProvider.tsx`: instanciar el reporter (cuando `shouldEnableFlagTelemetry()` es `true`), pasar `onFlagEvaluated: reporter.report` al cliente y llamar `reporter.dispose()` en el cleanup del `useEffect`.
3. **Verificación y CodeRabbit:**
   - `npm run format && npm test -- --run && npm run lint && npm run format:check && npm run build`
   - Confirmar 0 peticiones no manejadas en todos los browser tests (`src/tests/flows/*.browser.test.tsx`).
   - `coderabbit review --agent --base master --include-untracked`

---

## Slice 3 — Vercel Schedule diario y limpieza automática en ConfigCat

**Prerrequisito en subworktree:** ejecutar `npm ci` antes de cualquier comando. Base: rama de Slice 1.

### Pasos

1. **Instalar dependencia:**
   - `npm install @vercel/schedules`
2. **Implementar `api/_lib/configcatAdmin.ts`:**
   - Tipos explícitos: `ConfigCatSetting`, `ConfigCatTag`, `ConfigCatAdminClient`.
   - `encodeBasicAuth(raw: string): string`: si contiene `:`, codifica en base64; si no, lo usa tal cual.
   - `createConfigCatAdminClient(config?)`:
     - `listSettings()`: `GET https://api.configcat.com/v1/configs/{configId}/settings`
     - `deleteSetting(settingId: number)`: `DELETE https://api.configcat.com/v1/settings/{settingId}`
3. **Implementar `api/_lib/cleanupRetiredFlags.ts`:**
   - `PENDING_DELETE_TAG = 'pending-delete'`
   - `DEFAULT_COOLDOWN_HOURS = 72`
   - `parseRetiredAtFromHint(hint: string | null | undefined): number | null`: extrae `retired-at:\s*(\d{4}-\d{2}-\d{2})` en UTC.
   - `cleanupRetiredFlags(deps)`:
     - Recibe `{ adminClient, store, activeFlagKeys, cooldownHours, now, dryRun }`.
     - Aplica los 3 guards de seguridad:
       1. Tag `pending-delete` presente.
       2. `key` NO está en `activeFlagKeys`.
       3. `lastSeenAt` ausente o `now - lastSeenAt >= cooldownMs`, **y** `now - retiredAt >= cooldownMs` (usando `retired-at` de `hint` o `createdAt` como fallback).
     - Borra en ConfigCat (`deleteSetting`) y limpia Redis (`store.hdel(FF_LAST_SEEN_HASH_KEY, key)`).
     - Retorna `{ evaluated: number, deleted: string[], skipped: Array<{ key: string; reason: string }> }`.
4. **Implementar `api/schedules/cleanup-retired-flags.ts`:**
   - Usa `handleSchedule` de `@vercel/schedules`.
   - Importa `FEATURE_FLAG_KEYS` desde `../../src/featureFlags/flags.ts`.
   - Si falta `CONFIGCAT_API_BASIC_AUTH` o Redis, registra aviso y sale limpio sin error fatal.
   - Registra el resumen JSON en `console.info`.
5. **Configurar `vercel.json`:**
   - Añadir `"$schema": "https://openapi.vercel.sh/vercel.json"`, `"functions": { "api/schedules/cleanup-retired-flags.ts": { "experimentalTriggers": [{ "type": "schedule/v1beta" }] } }` y `"schedules": { "cleanup-retired-flags": { "schedule": "0 4 * * *", "function": "api/schedules/cleanup-retired-flags" } }`.
6. **Tests en Node (`api/__tests__/cleanup-retired-flags.test.ts`):**
   - Añadir `'api/__tests__/cleanup-retired-flags.test.ts'` a `NODE_TEST_FILES` en `vite.config.ts`.
   - Probar: ignora flags sin tag `pending-delete`; protege flags aún presentes en `activeFlagKeys`; omite flags con hit reciente (`< 72h`); omite flags sin hits pero etiquetadas hace `< 72h`; borra en ConfigCat + `HDEL` en Redis cuando cumple los 3 guards; respeta `dryRun`.
7. **Documentación:**
   - `.env.example`: documentar `CONFIGCAT_API_BASIC_AUTH`, `FF_RETIRE_COOLDOWN_HOURS`, `VITE_FF_TELEMETRY_ENABLED`.
   - `README.md` y `AGENTS.md`: documentar el formato `retired-at: YYYY-MM-DD` en `hint` al etiquetar `pending-delete` y el funcionamiento del cron diario en Vercel.
8. **Verificación y CodeRabbit:**
   - `npm run format && npm test -- --run && npm run lint && npm run format:check && npm run build`
   - `coderabbit review --agent --base <rama-slice-1> --include-untracked`
