# Spec: Feature Flag Evaluation Telemetry & Automated ConfigCat Cleanup (Vercel C1)

- **Fecha:** 2026-12-13
- **Autor:** Alex / Antigravity
- **Estado:** Aprobado (en implementación)
- **Feature Flag propia:** No aplica (es infraestructura transversal de telemetría y limpieza de flags; además cada pieza es _fail-safe_ / _no-op_ si faltan variables de entorno).

---

## 1. Problema y Contexto

ConfigCat evalúa las feature flags localmente en el navegador tras descargar `config_v6.json` del CDN y **no registra hits/evaluaciones por flag** en ningún plan.

Al ser `yabbadabba.dev` una SPA estática desplegada en Vercel, borrar una flag en ConfigCat durante la PR de retirada (o justo tras el merge) es peligroso: clientes con pestañas abiertas o bundles cacheados pueden seguir evaluándola durante horas.

Necesitamos un mecanismo **100% dentro del ecosistema Vercel** (plan **Hobby**, sin cuentas ni servicios externos adicionales) que:

1. Registre de forma ligera y deduplicada cuándo se evalúa cada flag en producción (`lastSeenAt`).
2. Limpie automáticamente en ConfigCat las flags etiquetadas como `pending-delete` únicamente cuando se cumplan **todas** las garantías de seguridad:
   - La flag tiene el tag `pending-delete` en ConfigCat.
   - La flag **ya no existe** en `src/featureFlags/flags.ts` del build desplegado en `master`.
   - Lleva **0 hits en las últimas N horas** (por defecto **72 horas**, configurable con `FF_RETIRE_COOLDOWN_HOURS`) en producción (`ff:last_seen:production`).
   - Han transcurrido al menos N horas desde su fecha explícita de retirada (`retired-at: YYYY-MM-DD` en `hint`). Si `hint` no contiene un `retired-at` válido, la flag se **omite** (`missing_retired_at`) y nunca se usa `createdAt` como fallback.
   - El borrado destructivo solo se activa cuando `FF_CLEANUP_ENABLED === 'true'` (por defecto **dry-run** hasta confirmar que el reporter cliente de Slice 2 lleva al menos un cooldown completo de 72h sano en producción).

---

## 2. Arquitectura (Ecosistema Vercel Hobby)

```
Browser SPA (src/featureFlags/client.ts)
  │ hooks.on('flagEvaluated', ...)
  │ (dedupe 1x por sesión y flag + batch debounce 500ms)
  ▼ navigator.sendBeacon('/api/ff-telemetry')
Vercel Function (api/ff-telemetry.ts)
  │ HSET ff:last_seen <flagKey> <nowMs>
  ▼
Upstash for Redis (ff-telemetry-redis, Free tier, fra1)
  ▲ HGETALL ff:last_seen  /  HDEL ff:last_seen <flagKey>
  │
Vercel Schedule diario (0 4 * * * UTC, private function)
  └─ api/schedules/cleanup-retired-flags.ts
       ├── Lee ACTIVE_FLAG_KEYS desde src/featureFlags/flags.ts
       ├── Lista settings de ConfigCat (Management API v1)
       ├── Filtra tag `pending-delete` + guards de seguridad
       └── DELETE /v1/settings/{settingId} + HDEL ff:last_seen <key>
```

### Recursos ya provisionados en Vercel

- **Proyecto:** `alfupes-projects/yabbadabbadev` (`Hobby`, Node `24.x`).
- **Storage:** `ff-telemetry-redis` (`upstash/upstash-kv`, plan `Free`, región `fra1`), conectado a `Production`, `Preview` y `Development`.
  - Variables inyectadas automáticamente: `KV_REST_API_URL`, `KV_REST_API_TOKEN` (soportaremos también fallback a `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN`).
- **Tag en ConfigCat:** `pending-delete` (`tagId: 72636`, color `salmon`) en el producto `yabbadabba.dev`.

### Variables de entorno adicionales

| Variable                    | Entorno               | Uso                                                                                                                                                                                                               |
| --------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CONFIGCAT_API_BASIC_AUTH`  | Production (Secret)   | Credenciales Basic Auth de ConfigCat Public Management API (`user:pass` o base64) para listar/borrar flags `pending-delete` desde el cron.                                                                        |
| `CONFIGCAT_CONFIG_ID`       | Opcional              | ID del Config en ConfigCat (default: `08df193d-658c-4f1f-85fb-5fd99e02dd36`).                                                                                                                                     |
| `FF_RETIRE_COOLDOWN_HOURS`  | Opcional              | Ventana mínima de 0 hits antes de borrar (default: `72`).                                                                                                                                                         |
| `FF_CLEANUP_ENABLED`        | Production (`'true'`) | Activa el borrado real en ConfigCat (por defecto `false` → modo **dry-run** hasta que Slice 2 lleve ≥72h desplegada y sana en producción).                                                                        |
| `VITE_FF_TELEMETRY_ENABLED` | Opcional (`'true'`)   | Permite habilitar el beacon también en `DEV` si se quiere depurar localmente. En producción se activa automáticamente cuando hay SDK key configurada; en tests (`MODE === 'test'`) permanece siempre desactivado. |

---

## 3. Contratos y Seguridad

### 3.1 Endpoint `POST /api/ff-telemetry`

- **Payload:** `{ "flagKeys": ["myFlagKey"] }` (acepta `Content-Type: application/json` o `text/plain`, necesario para `navigator.sendBeacon`).
- **Validación:**
  - `flagKeys` debe ser un array no vacío de entre 1 y 20 strings.
  - Cada clave debe cumplir `/^[a-zA-Z0-9_-]{1,64}$/`.
  - Payloads inválidos responden `400 Bad Request`.
- **Protección anti-spam:**
  - Si viene header `Origin`, se valida contra orígenes permitidos (`https://yabbadabba.dev`, `https://www.yabbadabba.dev`, `*.vercel.app`, `http://localhost:*`, `http://127.0.0.1:*`); orígenes externos responden `403`.
- **Aislamiento por entorno (`VERCEL_ENV`):**
  - El hash en Redis se separa por entorno (`ff:last_seen:${VERCEL_ENV ?? 'development'}` → `ff:last_seen:production`, `ff:last_seen:preview`, `ff:last_seen:development`) para que las evaluaciones en Vercel Preview nunca contaminen la telemetría de Producción ni bloqueen limpiezas.
- **Degradación segura:**
  - Si no hay credenciales de Redis configuradas, responde `204 No Content` sin error (no-op).
  - En éxito, actualiza `HSET ff:last_seen:<env>` con `Date.now()` y responde `204 No Content`.
- **Routing:** `vercel.json` actualiza el rewrite SPA a `/((?!api/).*)` para que `/api/*` llegue a las Vercel Functions (preservando los `headers` existentes).

### 3.2 Hook cliente (`src/featureFlags/telemetry.ts` + `client.ts`)

- Deduplicación con ventana acotada (`Map<string, number>` con TTL de re-envío de **6 horas**, mucho menor que el cooldown de 72h): evita ruido excesivo en Upstash Free tier pero garantiza que pestañas abiertas durante >72h refresquen su `lastSeenAt` al volver a evaluar una flag.
- Solo se registra una clave como reportada **tras confirmar el envío** (`navigator.sendBeacon(...) === true` o `fetch` con `response.ok === true`); si el transporte falla, la clave no se suprime y puede reintentarse en la siguiente evaluación.
- Agrupación (_batching_): acumula las claves evaluadas en una ventana corta (`500ms`) para enviar un único `POST /api/ff-telemetry` con `navigator.sendBeacon` (fallback `fetch(..., { keepalive: true })`), minimizando comandos en Upstash Free tier.
- Silencioso ante errores de red (nunca lanza excepciones ni afecta a la UX).
- Desactivado automáticamente en `import.meta.env.MODE === 'test'` (0 ruido en tests outside-in).

### 3.3 Job diario (`api/schedules/cleanup-retired-flags.ts`)

- Definido como función privada con `handleSchedule` (`@vercel/schedules`) y trigger `{ "type": "schedule/v1beta" }` en `vercel.json` (sin URL pública ni `CRON_SECRET`).
- Frecuencia: `0 4 * * *` (diario a las 04:00 UTC, compatible con Vercel Hobby).
- **Activación segura (dry-run por defecto):** ejecuta en modo `dryRun: true` salvo que `FF_CLEANUP_ENABLED === 'true'`, garantizando que no se borre ninguna flag hasta que Slice 2 esté desplegada y la telemetría haya sido verificada durante un cooldown completo (≥72h).
- Lógica pura aislada en `api/_lib/cleanupRetiredFlags.ts` para facilitar testing unitario en Node:
  1. Obtiene todos los settings de ConfigCat (`GET /v1/configs/{configId}/settings`).
  2. Filtra los que tengan el tag `pending-delete`.
  3. Descarta cualquiera cuya `key` siga presente en `FEATURE_FLAG_KEYS` (`src/featureFlags/flags.ts`).
  4. Lee `HGETALL ff:last_seen:production` de Redis.
  5. Evalúa elegibilidad para cada candidata:
     - Extrae `retired-at: YYYY-MM-DD` del `hint`. Si falta o es inválido → **skip (`missing_retired_at`)** (nunca usa `createdAt`).
     - Si `now - retiredAt < cooldownMs` → **skip (`cooldown_not_elapsed`)**.
     - Si `lastSeenAt` está presente y `now - lastSeenAt < cooldownMs` → **skip (`recent_hit`)**.
     - **Coordinación frente a hits concurrentes:** justo antes de llamar a `DELETE /v1/settings/{settingId}`, vuelve a comprobar `HGET ff:last_seen:production <key>` para detectar cualquier hit llegado tras el `HGETALL` inicial (si llegó un hit más reciente que `observedLastSeenAt` o dentro del cooldown, aborta con **skip (`concurrent_hit`)**). Tras borrar en ConfigCat, limpia la entrada en Redis de forma condicional (solo borra si el valor actual sigue siendo `<= observedLastSeenAt`, mediante script Lua / compare-and-delete) para no eliminar nunca un hit nuevo.
  6. Registra resumen estructurado (`console.info`) con `{ dryRun, evaluated, deleted, skipped }`.

---

## 4. Estrategia de Testing

- **Tests unitarios en Node (`--project node`):**
  - `api/__tests__/ff-telemetry.test.ts`: validación de payload, límites, filtro de `Origin`, escritura en hash `ff:last_seen` (Redis inyectado/mockeado) y degradación 204 sin Redis.
  - `api/__tests__/cleanup-retired-flags.test.ts`: cobertura exhaustiva de los 3 guards de seguridad (sin tag `pending-delete`, flag aún activa en `flags.ts`, hit reciente `< 72h`, `retired-at` reciente `< 72h`, y borrado exitoso + `HDEL` en Redis cuando cumple todo).
- **Tests browser outside-in (`--project browser`):**
  - Todos los flujos existentes (`explorer-map`, `flight-mode`, `photo-lightbox`, `upload-page`) siguen pasando con 0 peticiones no controladas y 0 ruido de telemetría.
- **No se añaden tests de detalles internos de `src/featureFlags/`** salvo cobertura limpia del contrato público del backend (`api/`).

---

## 5. División en Slices (1 slice = 1 subissue = 1 subworktree = 1 PR)

1. **Slice 1 (`ff-telemetry-api`):** Endpoint `api/ff-telemetry.ts`, helper Redis `api/_lib/redis.ts`, validación `api/_lib/flagKeyValidation.ts`, `vercel.json` (rewrite `/((?!api/).*)`), `tsconfig.node.json` (`api/**/*.ts`), `.gitignore` (`.vercel`), limpieza de entrada obsoleta `localOverrides.test.ts` en `vite.config.ts` y tests en Node.
2. **Slice 2 (`ff-telemetry-client`):** Reporter deduplicado `src/featureFlags/telemetry.ts` y suscripción al hook `flagEvaluated` en `src/featureFlags/client.ts` (apilada o independiente; independiente de Slice 1 al comunicarse por contrato `POST /api/ff-telemetry`).
3. **Slice 3 (`ff-telemetry-cleanup-schedule`):** Cliente ConfigCat Management API (`api/_lib/configcatAdmin.ts`), lógica de limpieza (`api/_lib/cleanupRetiredFlags.ts`), Vercel Schedule (`api/schedules/cleanup-retired-flags.ts` + `vercel.json`), tests en Node, y documentación en `.env.example`, `README.md` y `AGENTS.md` (apilada sobre Slice 1 porque reutiliza `api/_lib/redis.ts` y `vercel.json`).
