# Spec: Integración de ConfigCat Feature Flags (Plan Forever Free)

**Fecha:** 2026-12-13
**Estado:** Pendiente de aprobación
**Referencia SDK:** [ConfigCat JavaScript (Browser) SDK](https://configcat.com/docs/sdk-reference/js/browser/) (`@configcat/sdk`)

---

## 1. Objetivo y Restricciones

Integrar **ConfigCat** como plataforma de gestión de Feature Flags en la aplicación (React 19 + TypeScript 7 + Vite 8 + Vercel), dejándola lista para aprovechar al máximo las capacidades incluidas en el plan **Forever Free** sin activar ni depender de funcionalidades de pago:

- **2 entornos (límite Free Tier):**
  - `Test`: desarrollo local (`.env.local`) y despliegues _Preview_ en Vercel.
  - `Production`: despliegue _Production_ en Vercel.
- **Hasta 10 Feature Flags por producto (límite Free Tier):** catálogo centralizado y estrictamente tipado para evitar claves huérfanas o typos.
- **Polling responsable (~5M descargas/mes en Free Tier):** `PollingMode.AutoPoll` con `pollIntervalSeconds: 60` (intervalo recomendado por ConfigCat).
- **Targeting gratuito incluido:** usuario anónimo persistente (`identifier` en `localStorage`) + atributos básicos (`environment`, `host`, `viewport`) para poder usar _Percentage Rollouts_, _Targeting Rules_ y _Segments_ del plan gratuito sin requerir autenticación de usuarios.
- **Primera feature real conectada end-to-end:** la flag booleana `flightModeEnabled` controla la disponibilidad del modo vuelo (`<RouteControls />`) en `ExplorerPage`.

---

## 2. Arquitectura y Módulos (`src/featureFlags/`)

Se utiliza `@configcat/sdk` (`@configcat/sdk/browser`) envuelto en una capa tipada propia que sigue el contrato `{ state, actions, meta }` definido en `AGENTS.md`:

```text
src/featureFlags/
├── flags.ts                  # Catálogo tipado de flags y valores por defecto seguros
├── userContext.ts            # Usuario anónimo persistente y atributos de targeting
├── localOverrides.ts         # Overrides locales en desarrollo (query params + localStorage)
├── client.ts                 # Factoría del cliente ConfigCat (AutoPoll + fallback sin SDK key)
├── FeatureFlagsProvider.tsx  # Context Provider ({ state, actions, meta }) y hooks
└── index.ts                  # Barrel exports públicos
```

### 2.1 Catálogo centralizado (`src/featureFlags/flags.ts`)

Define todas las flags soportadas con sus tipos y valores por defecto seguros (_fail-safe_):

```ts
export const DEFAULT_FEATURE_FLAGS = {
  flightModeEnabled: true,
} as const

export type FeatureFlagValues = {
  -readonly [
    K in keyof typeof DEFAULT_FEATURE_FLAGS
  ]: (typeof DEFAULT_FEATURE_FLAGS)[K] extends boolean
    ? boolean
    : (typeof DEFAULT_FEATURE_FLAGS)[K]
}

export type FeatureFlagKey = keyof FeatureFlagValues
```

- `flightModeEnabled` tiene valor por defecto `true` (_fail-open_) para preservar el comportamiento actual si falta `VITE_CONFIGCAT_SDK_KEY`, si el usuario está sin conexión o si ConfigCat devuelve un error temporal.

### 2.2 Contexto de usuario anónimo (`src/featureFlags/userContext.ts`)

- Lee o genera un identificador anónimo estable guardado en `localStorage` bajo la clave `configcat_anonymous_user_id` (usando `crypto.randomUUID()`, con fallback en memoria si `localStorage` lanza error en navegación privada o entornos restringidos).
- Construye un objeto `configcat.User` con atributos `custom`:
  - `environment`: `'development' | 'production' | 'test'` (`import.meta.env.MODE`).
  - `host`: `window.location.hostname`.
  - `viewport`: `'mobile'` (`window.innerWidth < 768`) o `'desktop'`.
- Permite activar _Percentage Rollouts_ (p. ej. 20% de visitantes) y _Targeting Rules_ (p. ej. solo `mobile` o solo un `host` concreto) directamente desde el dashboard gratuito de ConfigCat.

### 2.3 Overrides locales en desarrollo (`src/featureFlags/localOverrides.ts`)

- Solo se evalúan en desarrollo (`import.meta.env.DEV === true`) o cuando se habilitan explícitamente por parámetro en tests; **nunca se activan en producción**.
- Fuentes admitidas (orden de precedencia: **query params > localStorage > remoto ConfigCat**):
  1. Query params con prefijo `ff_`: p. ej. `?ff_flightModeEnabled=false` o `?ff_flightModeEnabled=true`.
  2. `localStorage` bajo la clave `configcat_flag_overrides` con un objeto JSON (p. ej. `{"flightModeEnabled": false}`).
- Valida cada clave y tipo contra `DEFAULT_FEATURE_FLAGS`; cualquier clave desconocida o valor con tipo incompatible se ignora de forma silenciosa y segura.
- Cuando el cliente ConfigCat está activo, los overrides se pasan a `configcat.createFlagOverridesFromMap(overrides, configcat.OverrideBehaviour.LocalOverRemote)`. Cuando no hay SDK key, se fusionan directamente sobre `DEFAULT_FEATURE_FLAGS`.

### 2.4 Factoría de cliente (`src/featureFlags/client.ts`)

- Lee `sdkKey` (por defecto `import.meta.env.VITE_CONFIGCAT_SDK_KEY?.trim() ?? ''`).
- **Modo fallback sin SDK key (o con formato inválido):** si `sdkKey` está vacío o no cumple el formato válido de ConfigCat (`<22 chars>/<22 chars>` o `configcat-sdk-1/<22 chars>/<22 chars>`), no lanza excepción ni realiza peticiones de red; en caso de formato inválido emite un `console.warn` claro y el Provider sirve `DEFAULT_FEATURE_FLAGS` (+ overrides locales en dev) con `isReady: true`, `source: 'defaults'` y `sdkConfigured: false`.
- **Modo ConfigCat activo:** crea el cliente vía `configcat.getClient(sdkKey, configcat.PollingMode.AutoPoll, options)`:
  - `pollIntervalSeconds: 60`
  - `logger`: `LogLevel.Info` en dev, `LogLevel.Warn` en prod, `LogLevel.Off` en test.
  - `flagOverrides`: si existen overrides locales válidos en dev.
  - `setupHooks`: registra `hooks.on('configChanged', onConfigChanged)` para disparar la re-evaluación reactiva en React cada vez que llega una nueva configuración del CDN.
- **Evaluación síncrona sin flicker:** expone una función `evaluateFlags(client, user)` que usa `client.snapshot().getValue(key, DEFAULT_FEATURE_FLAGS[key], user)` para leer todas las flags del catálogo de forma síncrona.

### 2.5 Provider y Hooks (`src/featureFlags/FeatureFlagsProvider.tsx`)

Sigue el patrón `{ state, actions, meta }` de `AGENTS.md`:

```ts
export interface FeatureFlagsContextValue {
  state: {
    flags: FeatureFlagValues
    isReady: boolean
    source: 'configcat' | 'defaults'
  }
  actions: {
    refresh: () => Promise<void>
  }
  meta: {
    sdkConfigured: boolean
    userId: string
    activeOverrides: Partial<FeatureFlagValues>
  }
}
```

- Acepta props opcionales (`sdkKey?: string`, `enableLocalOverrides?: boolean`) para facilitar la configuración determinista en tests sin tocar `import.meta.env` global.
- Al montar con `sdkKey`, espera de forma no bloqueante (`client.waitForReady()`) y escucha `configChanged`; en cada actualización recalcula el objeto `flags` vía `client.snapshot()` y solo actualiza estado si algún valor cambió.
- Al desmontar, invoca `client.dispose()` para liberar el intervalo de `AutoPoll` y evitar fugas en tests.
- Hooks públicos:
  - `useFeatureFlags(): FeatureFlagsContextValue`
  - `useFeatureFlag<K extends FeatureFlagKey>(key: K): FeatureFlagValues[K]`

---

## 3. Integración en la Aplicación

### 3.1 `src/App.tsx`

Envuelve `<Router>` dentro de `<FeatureFlagsProvider>`:

```tsx
export interface AppProps {
  featureFlagsSdkKey?: string
  enableLocalFlagOverrides?: boolean
}
```

Mantener las props opcionales en `<App />` permite que:

- En runtime normal (`src/main.tsx`), `<App />` lea `import.meta.env.VITE_CONFIGCAT_SDK_KEY` automáticamente.
- En los tests de navegador (`mount(<App />)`), los flujos existentes sigan funcionando sin cambios (modo defaults si no se pasa key) y los tests de ConfigCat puedan pasar una `featureFlagsSdkKey` de prueba interceptada por MSW.

### 3.2 Primera flag real: `flightModeEnabled` en `ExplorerPage.tsx`

- `ExplorerPage` consulta `const isFlightModeEnabled = useFeatureFlag('flightModeEnabled')`.
- Renderiza `{isFlightModeEnabled && <RouteControls />}`.
- Si `flightModeEnabled` es `false` (o cambia en vivo a `false` tras un poll), `<RouteControls />` no se renderiza / se desmonta limpiamente, y el resto del mapa (pines, Lightbox, Header) sigue operando con total normalidad.
- Verificaremos explícitamente que desmontar `<RouteControls />` mientras el modo vuelo está activo limpia las capas/animación en el mapa sin dejar residuos ni errores en consola.

---

## 4. Variables de Entorno, Seguridad y Documentación

- **`.env.example`** (nuevo archivo en raíz):
  ```dotenv
  # ConfigCat SDK Key (Frontend / Browser - solo lectura)
  # Obtén la clave en https://app.configcat.com -> Products -> Environments (Test / Production)
  # Copia este archivo a .env.local (gitignored) y pega la SDK Key del entorno Test para desarrollo local.
  VITE_CONFIGCAT_SDK_KEY=
  ```
- **`src/vite-env.d.ts`:** tipar `ImportMetaEnv` con `readonly VITE_CONFIGCAT_SDK_KEY?: string`.
- **Seguridad:** la SDK Key de ConfigCat es una clave pública de solo lectura diseñada para ejecutarse en el navegador; aun así, **nunca** se commitea en el repositorio:
  - Local: `.env.local` (ya ignorado por `*.local` en `.gitignore`) con la SDK Key de `Test`.
  - Vercel: `VITE_CONFIGCAT_SDK_KEY` configurada por entorno (`Preview` -> SDK Key de `Test`, `Production` -> SDK Key de `Production`).
- **`README.md`:** añadir sección **Feature Flags (ConfigCat)** con guía rápida: setup inicial en ConfigCat (2 entornos Free Tier), creación de la flag `flightModeEnabled`, uso de overrides locales (`?ff_flightModeEnabled=false` / `localStorage`), y cómo añadir nuevas flags al catálogo.
- **`DECISIONS.md`:** añadir entrada `DEC-006` explicando por qué se usa `@configcat/sdk/browser` + `FeatureFlagsProvider` propio (control sobre fallback sin SDK key, `snapshot()` síncrono, overrides locales y cleanup en tests frente a `configcat-react`) y por qué `flightModeEnabled` es _fail-open_ (`true`).

---

## 5. Estrategia de Testing y QA Visual

### 5.1 Mocks de red en MSW (`src/mocks/`)

- Nuevo helper `src/mocks/configcat.ts` que construye respuestas JSON válidas del formato ConfigCat v6 (`config_v6.json`) a partir de un mapa simple de flags (p. ej. `createConfigCatConfig({ flightModeEnabled: false })`), listo para reutilizar en futuros tests.
- En `src/mocks/handlers.ts`, registrar handler por defecto usando regex `/^https:\/\/cdn-(global|eu)\.configcat\.com\/configuration-files\/.+\/config_v6\.json$/` (cubre tanto formato `configcat-sdk-1/<22>/<22>` como `<22>/<22>` y ambas regiones) devolviendo `DEFAULT_FEATURE_FLAGS` por defecto.

### 5.2 Tests unitarios en Node (`--project node`)

- `src/pages/__tests__/localOverrides.test.ts` (registrado en `NODE_TEST_FILES` de `vite.config.ts`): pruebas puras del parser de query params y `localStorage` (precedencia, claves desconocidas, tipos inválidos, JSON corrupto).

### 5.3 Tests de flujo en navegador real (`@yabbadabbadev/pepito`)

- `src/tests/flows/feature-flags.browser.test.tsx`:
  1. **Fallback sin SDK key:** montar `<App />` sin key → botón `Modo vuelo` visible y 0 peticiones al CDN de ConfigCat.
  2. **Flag desactivada remotamente (`flightModeEnabled: false`):** montar `<App featureFlagsSdkKey="configcat-sdk-1/test-product-key-00001/test-environ-key-00001" />` con override MSW devolviendo `flightModeEnabled: false` → verifica petición con `toHaveBeenRequested()` y comprueba que el botón `Modo vuelo` no está en el DOM.
  3. **Flag activada remotamente (`flightModeEnabled: true`):** montar con MSW devolviendo `true` → botón `Modo vuelo` visible y funcional.
  4. **Error de red / HTTP 500 de ConfigCat:** montar con MSW devolviendo `500` → degrada limpiamente al valor por defecto (`Modo vuelo` visible, sin crash).
  5. **Override local en desarrollo (`LocalOverRemote`):** montar con `enableLocalFlagOverrides` + `?ff_flightModeEnabled=false` mientras MSW devuelve `true` → prevalece el override local y oculta `Modo vuelo`.

### 5.4 QA Visual

- Verificación en Chrome real en desktop (`1280x800`) e iPhone (`390x844`) con 0 errores de consola y teselas visibles, comparando estado con `flightModeEnabled=true` (equivalente a `master`) vs `flightModeEnabled=false` (botón `Modo vuelo` oculto limpiamente sin roturas de layout).
- Informe HTML generado con `scripts/generate-visual-report.mjs` en `visual-tests/2026-12-13-configcat-feature-flags/index.html`.

---

## 6. Descomposición Multi-Slice (Orca)

Dado que abarca 2 bloques funcionales diferenciados (infraestructura de Feature Flags + integración en app/MSW/tests/docs), se divide en **2 slices apiladas** (`1 slice = 1 subissue = 1 subworktree = 1 PR`):

1. **Slice 1 — Core de ConfigCat (`feature-flags-core`):**
   - Instalar `@configcat/sdk`.
   - Implementar `src/featureFlags/` (`flags.ts`, `userContext.ts`, `localOverrides.ts`, `client.ts`, `FeatureFlagsProvider.tsx`, `index.ts`).
   - Tipar `VITE_CONFIGCAT_SDK_KEY` en `src/vite-env.d.ts` y crear `.env.example`.
   - Añadir tests unitarios en Node para `localOverrides.ts` y registrar en `vite.config.ts`.
   - PR #1 contra `master`.

2. **Slice 2 — Integración en App, Primera Flag (`flightModeEnabled`), Tests MSW/Pepito y Docs (`feature-flags-app-integration`, apilada sobre Slice 1):**
   - Conectar `<FeatureFlagsProvider>` en `src/App.tsx`.
   - Gatear `<RouteControls />` con `useFeatureFlag('flightModeEnabled')` en `src/pages/ExplorerPage/ExplorerPage.tsx` (asegurando limpieza si se desmonta en vivo).
   - Añadir `src/mocks/configcat.ts` y handlers por defecto en `src/mocks/handlers.ts`.
   - Añadir `src/tests/flows/feature-flags.browser.test.tsx`.
   - Actualizar `README.md` y `DECISIONS.md` (`DEC-006`).
   - Ejecutar QA visual en desktop + iPhone y generar informe HTML.
   - PR #2 apilada sobre la rama de Slice 1 (re-apuntada a `master` al aprobar/mergear).
