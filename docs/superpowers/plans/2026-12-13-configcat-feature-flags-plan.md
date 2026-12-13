# ConfigCat Feature Flags Implementation Plan

> **For agentic workers:** En este repositorio la ejecución multi-slice se realiza mediante **orquestación en Orca** (`orca orchestration`, `1 slice = 1 subissue = 1 subworktree = 1 PR`) siguiendo `AGENTS.md`. Cada worker ejecuta únicamente las tareas de su slice asignada, en orden, marcando cada paso y verificando con `npm test -- --run && npm run lint && npm run format:check && npm run build`.

**Goal:** Integrar ConfigCat (`@configcat/sdk/browser`) en el proyecto bajo el plan **Forever Free** con una capa tipada propia (`FeatureFlagsProvider`), targeting anónimo, overrides locales en desarrollo, conexión real de `flightModeEnabled` sobre `<RouteControls />`, cobertura completa con MSW + `@yabbadabbadev/pepito`, documentación y QA visual.

**Architecture:** Se instala `@configcat/sdk` y se encapsula en `src/featureFlags/` siguiendo el patrón `{ state, actions, meta }` del repositorio. `client.ts` crea el cliente con `AutoPoll` (60s), `snapshot()` síncrono y fallback sin errores cuando `VITE_CONFIGCAT_SDK_KEY` falta o tiene formato inválido. `FeatureFlagsProvider` envuelve `<Router>` en `App.tsx`, y `ExplorerPage.tsx` usa `useFeatureFlag('flightModeEnabled')` para controlar `<RouteControls />` (cerrando el modo vuelo limpiamente si la flag cambia a `false` en vivo).

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "src/featureFlags (Slice 1)"
        F[flags.ts\nDEFAULT_FEATURE_FLAGS]
        U[userContext.ts\nAnonymous User + custom attrs]
        O[localOverrides.ts\nQuery params + localStorage]
        C[client.ts\n@configcat/sdk/browser AutoPoll]
        P[FeatureFlagsProvider.tsx\nstate / actions / meta + hooks]
        F --> O
        F --> C
        U --> P
        O --> P
        C --> P
    end

    subgraph "App & Tests (Slice 2)"
        A[src/App.tsx] --> P
        P --> E[ExplorerPage.tsx\nuseFeatureFlag('flightModeEnabled')]
        E --> R[RouteControls.tsx]
        M[src/mocks/configcat.ts + handlers.ts] -. MSW CDN intercept .-> C
        T[feature-flags.browser.test.tsx] --> A
    end
```

**Tech Stack:** React 19, TypeScript 7, Vite 8, `@configcat/sdk` (`@configcat/sdk/browser`), Vitest Browser Mode (`@yabbadabbadev/pepito`), MSW 3, Oxlint, Oxfmt.

---

## Mapa de Slices (Orca Multi-Slice)

| Slice       | Subissue / Rama                 | Alcance                                                                                                                                                                    | Base                      |
| ----------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| **Slice 1** | `feature-flags-core`            | Tasks 1–6: `@configcat/sdk`, `src/featureFlags/*`, `vite-env.d.ts`, `.env.example`, tests unitarios de `localOverrides.ts`                                                 | `master`                  |
| **Slice 2** | `feature-flags-app-integration` | Tasks 7–11: `App.tsx`, `ExplorerPage.tsx`, `src/mocks/configcat.ts` + `handlers.ts`, `feature-flags.browser.test.tsx`, `README.md`, `DECISIONS.md` (`DEC-006`) + QA visual | Rama de Slice 1 (apilada) |

---

## SLICE 1: Core de ConfigCat (`feature-flags-core`)

> [!IMPORTANT]
> Los subworktrees nuevos nacen sin `node_modules/`. El worker de Slice 1 debe ejecutar `npm ci` antes de instalar `@configcat/sdk` o correr tests.

### Task 1: Instalar `@configcat/sdk`, tipar `vite-env.d.ts` y crear `.env.example`

**Files:**

- Modify: `package.json`, `package-lock.json`
- Modify: `src/vite-env.d.ts`
- Create: `.env.example`

- [ ] **Step 1: Instalar `@configcat/sdk`**

```bash
npm ci
npm install @configcat/sdk
```

Expected: `@configcat/sdk` añadido a `dependencies` en `package.json` y `package-lock.json` actualizado.

- [ ] **Step 2: Tipar `VITE_CONFIGCAT_SDK_KEY` en `src/vite-env.d.ts`**

```ts
/// <reference types="vite/types/importMeta.d.ts" />

interface ImportMetaEnv {
  readonly VITE_CONFIGCAT_SDK_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
```

- [ ] **Step 3: Crear `.env.example` en la raíz del proyecto**

```dotenv
# ConfigCat SDK Key (Frontend / Browser - solo lectura)
# Obtén la clave en https://app.configcat.com -> Products -> Environments (Test / Production)
# Copia este archivo a .env.local (gitignored) y pega la SDK Key del entorno Test para desarrollo local.
VITE_CONFIGCAT_SDK_KEY=
```

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json src/vite-env.d.ts .env.example
git commit -m "chore(feature-flags): install @configcat/sdk and add env configuration"
```

---

### Task 2: Crear el catálogo tipado de flags (`src/featureFlags/flags.ts`)

**Files:**

- Create: `src/featureFlags/flags.ts`

- [ ] **Step 1: Crear `src/featureFlags/flags.ts`**

```ts
export const DEFAULT_FEATURE_FLAGS = {
  flightModeEnabled: true,
} as const

export type FeatureFlagValues = {
  -readonly [
    K in keyof typeof DEFAULT_FEATURE_FLAGS
  ]: (typeof DEFAULT_FEATURE_FLAGS)[K] extends boolean
    ? boolean
    : (typeof DEFAULT_FEATURE_FLAGS)[K] extends number
      ? number
      : (typeof DEFAULT_FEATURE_FLAGS)[K] extends string
        ? string
        : (typeof DEFAULT_FEATURE_FLAGS)[K]
}

export type FeatureFlagKey = keyof FeatureFlagValues

export const FEATURE_FLAG_KEYS = Object.keys(
  DEFAULT_FEATURE_FLAGS,
) as FeatureFlagKey[]

export const isFeatureFlagKey = (key: string): key is FeatureFlagKey =>
  Object.prototype.hasOwnProperty.call(DEFAULT_FEATURE_FLAGS, key)
```

- [ ] **Step 2: Commit**

```bash
git add src/featureFlags/flags.ts
git commit -m "feat(feature-flags): add typed feature flags catalog"
```

---

### Task 3: Implementar `localOverrides.ts` con TDD (Node unit tests)

**Files:**

- Create: `src/featureFlags/localOverrides.ts`
- Create: `src/pages/__tests__/localOverrides.test.ts`
- Modify: `vite.config.ts:5-11`

- [ ] **Step 1: Registrar el test unitario en `vite.config.ts`**

```diff
 const NODE_TEST_FILES = [
   'src/pages/__tests__/process-images.test.ts',
   'src/pages/__tests__/upload-photos-skill.test.js',
   'src/pages/__tests__/visual-tests-link.test.js',
   'src/pages/__tests__/routeGeometry.test.ts',
   'src/pages/__tests__/mapViewport.test.ts',
+  'src/pages/__tests__/localOverrides.test.ts',
 ]
```

- [ ] **Step 2: Escribir el test fallido en `src/pages/__tests__/localOverrides.test.ts`**

```ts
import { describe, expect, test } from 'vitest'

import {
  parseOverridesFromJson,
  parseOverridesFromSearch,
  resolveLocalOverrides,
} from '../../featureFlags/localOverrides'

describe('localOverrides', () => {
  test('parses valid boolean flags from query string with ff_ prefix', () => {
    expect(parseOverridesFromSearch('?ff_flightModeEnabled=false')).toEqual({
      flightModeEnabled: false,
    })
    expect(parseOverridesFromSearch('?ff_flightModeEnabled=true')).toEqual({
      flightModeEnabled: true,
    })
  })

  test('ignores unknown keys and invalid boolean values in query string', () => {
    expect(
      parseOverridesFromSearch(
        '?ff_unknownFlag=true&ff_flightModeEnabled=maybe&other=1',
      ),
    ).toEqual({})
  })

  test('parses valid flags from JSON string and ignores invalid entries or malformed JSON', () => {
    expect(parseOverridesFromJson('{"flightModeEnabled": false}')).toEqual({
      flightModeEnabled: false,
    })
    expect(
      parseOverridesFromJson('{"flightModeEnabled": "nope", "extra": true}'),
    ).toEqual({})
    expect(parseOverridesFromJson('{not-valid-json')).toEqual({})
    expect(parseOverridesFromJson(null)).toEqual({})
  })

  test('gives query string precedence over stored JSON overrides', () => {
    expect(
      resolveLocalOverrides({
        search: '?ff_flightModeEnabled=false',
        storageJson: '{"flightModeEnabled": true}',
      }),
    ).toEqual({
      flightModeEnabled: false,
    })
  })

  test('falls back to stored JSON overrides when query string has no match', () => {
    expect(
      resolveLocalOverrides({
        search: '?foo=bar',
        storageJson: '{"flightModeEnabled": false}',
      }),
    ).toEqual({
      flightModeEnabled: false,
    })
  })
})
```

- [ ] **Step 3: Ejecutar test para confirmar que falla**

Run: `npx vitest run --project node src/pages/__tests__/localOverrides.test.ts`
Expected: FAIL (module `../../featureFlags/localOverrides` not found).

- [ ] **Step 4: Implementar `src/featureFlags/localOverrides.ts`**

```ts
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlagValues,
  isFeatureFlagKey,
} from './flags'

export const LOCAL_OVERRIDES_STORAGE_KEY = 'configcat_flag_overrides'
const QUERY_PARAM_PREFIX = 'ff_'

type FlagValue = FeatureFlagValues[FeatureFlagKey]

const coerceFlagValue = (
  key: FeatureFlagKey,
  raw: unknown,
): FlagValue | undefined => {
  const defaultVal = DEFAULT_FEATURE_FLAGS[key]
  if (typeof defaultVal === 'boolean') {
    if (typeof raw === 'boolean') return raw
    if (raw === 'true') return true
    if (raw === 'false') return false
    return undefined
  }
  if (typeof defaultVal === 'number') {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw
    if (typeof raw === 'string' && raw.trim() !== '') {
      const parsed = Number(raw)
      if (Number.isFinite(parsed)) return parsed
    }
    return undefined
  }
  if (typeof defaultVal === 'string' && typeof raw === 'string') {
    return raw
  }
  return undefined
}

export const parseOverridesFromSearch = (
  search: string,
): Partial<FeatureFlagValues> => {
  const result: Partial<FeatureFlagValues> = {}
  const params = new URLSearchParams(search)

  params.forEach((rawValue, paramName) => {
    if (!paramName.startsWith(QUERY_PARAM_PREFIX)) return
    const key = paramName.slice(QUERY_PARAM_PREFIX.length)
    if (!isFeatureFlagKey(key)) return
    const coerced = coerceFlagValue(key, rawValue)
    if (coerced !== undefined) {
      result[key] = coerced as never
    }
  })

  return result
}

export const parseOverridesFromJson = (
  rawJson: string | null,
): Partial<FeatureFlagValues> => {
  if (!rawJson) return {}
  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    const result: Partial<FeatureFlagValues> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (!isFeatureFlagKey(key)) continue
      const coerced = coerceFlagValue(key, value)
      if (coerced !== undefined) {
        result[key] = coerced as never
      }
    }
    return result
  } catch {
    return {}
  }
}

export interface ResolveLocalOverridesInput {
  search: string
  storageJson: string | null
}

export const resolveLocalOverrides = ({
  search,
  storageJson,
}: ResolveLocalOverridesInput): Partial<FeatureFlagValues> => ({
  ...parseOverridesFromJson(storageJson),
  ...parseOverridesFromSearch(search),
})

export const readBrowserLocalOverrides = (
  enabled: boolean,
): Partial<FeatureFlagValues> => {
  if (!enabled || typeof window === 'undefined') return {}

  let storageJson: string | null = null
  try {
    storageJson = window.localStorage.getItem(LOCAL_OVERRIDES_STORAGE_KEY)
  } catch {
    storageJson = null
  }

  return resolveLocalOverrides({
    search: window.location.search,
    storageJson,
  })
}
```

- [ ] **Step 5: Ejecutar test y confirmar que pasa**

Run: `npx vitest run --project node src/pages/__tests__/localOverrides.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 6: Commit**

```bash
git add vite.config.ts src/featureFlags/localOverrides.ts src/pages/__tests__/localOverrides.test.ts
git commit -m "feat(feature-flags): add local dev overrides parser with unit tests"
```

---

### Task 4: Implementar contexto de usuario anónimo (`src/featureFlags/userContext.ts`)

**Files:**

- Create: `src/featureFlags/userContext.ts`

- [ ] **Step 1: Crear `src/featureFlags/userContext.ts`**

```ts
import { User } from '@configcat/sdk/browser'

export const ANONYMOUS_USER_ID_STORAGE_KEY = 'configcat_anonymous_user_id'

const generateAnonymousId = (): string => {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }
  return `anon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export const getOrCreateAnonymousUserId = (): string => {
  if (typeof window === 'undefined') {
    return generateAnonymousId()
  }

  try {
    const existing = window.localStorage.getItem(ANONYMOUS_USER_ID_STORAGE_KEY)
    if (existing && existing.trim().length > 0) {
      return existing
    }
    const created = generateAnonymousId()
    window.localStorage.setItem(ANONYMOUS_USER_ID_STORAGE_KEY, created)
    return created
  } catch {
    return generateAnonymousId()
  }
}

export const buildConfigCatUser = (userId: string): User => {
  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'unknown'
  const viewport =
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'mobile'
      : 'desktop'
  const environment = import.meta.env.MODE ?? 'production'

  return new User(userId, undefined, undefined, {
    environment,
    host,
    viewport,
  })
}
```

- [ ] **Step 2: Commit**

```bash
git add src/featureFlags/userContext.ts
git commit -m "feat(feature-flags): add anonymous ConfigCat user context for targeting"
```

---

### Task 5: Implementar factoría del cliente ConfigCat (`src/featureFlags/client.ts`)

**Files:**

- Create: `src/featureFlags/client.ts`

- [ ] **Step 1: Crear `src/featureFlags/client.ts`**

```ts
import * as configcat from '@configcat/sdk/browser'
import type { IConfigCatClient, User } from '@configcat/sdk/browser'

import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAG_KEYS,
  type FeatureFlagValues,
} from './flags'

const SDK_KEY_SEGMENT_LENGTH = 22
const CONFIGCAT_V2_PREFIX = 'configcat-sdk-1'
export const DEFAULT_POLL_INTERVAL_SECONDS = 60

export const isValidConfigCatSdkKey = (sdkKey: string): boolean => {
  const parts = sdkKey.split('/')
  if (parts.length === 2) {
    return (
      parts[0].length === SDK_KEY_SEGMENT_LENGTH &&
      parts[1].length === SDK_KEY_SEGMENT_LENGTH
    )
  }
  if (parts.length === 3) {
    return (
      parts[0] === CONFIGCAT_V2_PREFIX &&
      parts[1].length === SDK_KEY_SEGMENT_LENGTH &&
      parts[2].length === SDK_KEY_SEGMENT_LENGTH
    )
  }
  return false
}

const resolveLogger = (): configcat.IConfigCatLogger => {
  if (import.meta.env.MODE === 'test') {
    return configcat.createConsoleLogger(configcat.LogLevel.Off)
  }
  if (import.meta.env.DEV) {
    return configcat.createConsoleLogger(configcat.LogLevel.Info)
  }
  return configcat.createConsoleLogger(configcat.LogLevel.Warn)
}

export interface CreateClientParams {
  sdkKey: string
  overrides: Partial<FeatureFlagValues>
  onConfigChanged: () => void
}

// DEC-006: Usamos @configcat/sdk/browser directamente en lugar de configcat-react
// para soportar fallback seguro sin SDK key, evaluación síncrona con snapshot()
// y overrides locales en desarrollo sin romper el contrato { state, actions, meta }.
export const createFeatureFlagsClient = ({
  sdkKey,
  overrides,
  onConfigChanged,
}: CreateClientParams): IConfigCatClient | null => {
  const trimmedKey = sdkKey.trim()
  if (!trimmedKey) return null

  if (!isValidConfigCatSdkKey(trimmedKey)) {
    if (import.meta.env.MODE !== 'test') {
      console.warn(
        '[FeatureFlags] VITE_CONFIGCAT_SDK_KEY tiene un formato inválido. Se usarán los valores por defecto.',
      )
    }
    return null
  }

  const hasOverrides = Object.keys(overrides).length > 0
  const flagOverrides = hasOverrides
    ? configcat.createFlagOverridesFromMap(
        overrides as Record<string, boolean | number | string>,
        configcat.OverrideBehaviour.LocalOverRemote,
      )
    : undefined

  return configcat.getClient(trimmedKey, configcat.PollingMode.AutoPoll, {
    pollIntervalSeconds: DEFAULT_POLL_INTERVAL_SECONDS,
    logger: resolveLogger(),
    flagOverrides,
    setupHooks: (hooks) => {
      hooks.on('configChanged', () => {
        onConfigChanged()
      })
    },
  })
}

export const evaluateFlagsFromClient = (
  client: IConfigCatClient,
  user: User,
): FeatureFlagValues => {
  const snapshot = client.snapshot()
  const evaluated = { ...DEFAULT_FEATURE_FLAGS } as FeatureFlagValues

  for (const key of FEATURE_FLAG_KEYS) {
    const defaultValue = DEFAULT_FEATURE_FLAGS[key]
    evaluated[key] = snapshot.getValue(key, defaultValue, user) as never
  }

  return evaluated
}

export const areFlagsEqual = (
  a: FeatureFlagValues,
  b: FeatureFlagValues,
): boolean => FEATURE_FLAG_KEYS.every((key) => a[key] === b[key])
```

- [ ] **Step 2: Commit**

```bash
git add src/featureFlags/client.ts
git commit -m "feat(feature-flags): add ConfigCat browser client factory with safe fallback"
```

---

### Task 6: Implementar `FeatureFlagsProvider.tsx` y `index.ts`, y verificar Slice 1

**Files:**

- Create: `src/featureFlags/FeatureFlagsProvider.tsx`
- Create: `src/featureFlags/index.ts`

- [ ] **Step 1: Crear `src/featureFlags/FeatureFlagsProvider.tsx`**

```tsx
import type { IConfigCatClient } from '@configcat/sdk/browser'
import type React from 'react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import {
  areFlagsEqual,
  createFeatureFlagsClient,
  evaluateFlagsFromClient,
} from './client'
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlagValues,
} from './flags'
import { readBrowserLocalOverrides } from './localOverrides'
import { buildConfigCatUser, getOrCreateAnonymousUserId } from './userContext'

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

export interface FeatureFlagsProviderProps {
  children: React.ReactNode
  sdkKey?: string
  enableLocalOverrides?: boolean
}

const FeatureFlagsContext = createContext<FeatureFlagsContextValue | null>(null)

export const FeatureFlagsProvider: React.FC<FeatureFlagsProviderProps> = ({
  children,
  sdkKey,
  enableLocalOverrides,
}) => {
  const resolvedSdkKey =
    sdkKey !== undefined
      ? sdkKey
      : (import.meta.env.VITE_CONFIGCAT_SDK_KEY ?? '')
  const allowOverrides =
    enableLocalOverrides !== undefined
      ? enableLocalOverrides
      : import.meta.env.DEV

  const userId = useMemo(() => getOrCreateAnonymousUserId(), [])
  const user = useMemo(() => buildConfigCatUser(userId), [userId])
  const activeOverrides = useMemo(
    () => readBrowserLocalOverrides(allowOverrides),
    [allowOverrides],
  )

  const fallbackFlags = useMemo<FeatureFlagValues>(
    () => ({ ...DEFAULT_FEATURE_FLAGS, ...activeOverrides }),
    [activeOverrides],
  )

  const [flags, setFlags] = useState<FeatureFlagValues>(fallbackFlags)
  const [isReady, setIsReady] = useState<boolean>(false)
  const [sdkConfigured, setSdkConfigured] = useState<boolean>(false)
  const clientRef = useRef<IConfigCatClient | null>(null)

  useEffect(() => {
    let active = true

    const syncFromClient = (client: IConfigCatClient): void => {
      if (!active) return
      const nextFlags = evaluateFlagsFromClient(client, user)
      setFlags((prev) => (areFlagsEqual(prev, nextFlags) ? prev : nextFlags))
    }

    const client = createFeatureFlagsClient({
      sdkKey: resolvedSdkKey,
      overrides: activeOverrides,
      onConfigChanged: () => {
        if (clientRef.current) {
          syncFromClient(clientRef.current)
        }
      },
    })

    clientRef.current = client

    if (!client) {
      setFlags(fallbackFlags)
      setSdkConfigured(false)
      setIsReady(true)
      return () => {
        active = false
      }
    }

    setSdkConfigured(true)
    syncFromClient(client)

    void client.waitForReady().then(() => {
      if (!active) return
      syncFromClient(client)
      setIsReady(true)
    })

    return () => {
      active = false
      clientRef.current = null
      client.dispose()
    }
  }, [resolvedSdkKey, activeOverrides, fallbackFlags, user])

  const refresh = useCallback(async (): Promise<void> => {
    const client = clientRef.current
    if (!client) return
    await client.forceRefreshAsync()
    const nextFlags = evaluateFlagsFromClient(client, user)
    setFlags((prev) => (areFlagsEqual(prev, nextFlags) ? prev : nextFlags))
  }, [user])

  const contextValue = useMemo<FeatureFlagsContextValue>(
    () => ({
      state: {
        flags,
        isReady,
        source: sdkConfigured ? 'configcat' : 'defaults',
      },
      actions: { refresh },
      meta: {
        sdkConfigured,
        userId,
        activeOverrides,
      },
    }),
    [flags, isReady, sdkConfigured, refresh, userId, activeOverrides],
  )

  return (
    <FeatureFlagsContext.Provider value={contextValue}>
      {children}
    </FeatureFlagsContext.Provider>
  )
}

export const useFeatureFlags = (): FeatureFlagsContextValue => {
  const ctx = useContext(FeatureFlagsContext)
  if (!ctx) {
    throw new Error(
      'useFeatureFlags debe usarse dentro de un FeatureFlagsProvider',
    )
  }
  return ctx
}

export const useFeatureFlag = <K extends FeatureFlagKey>(
  key: K,
): FeatureFlagValues[K] => {
  const { state } = useFeatureFlags()
  return state.flags[key]
}
```

- [ ] **Step 2: Crear `src/featureFlags/index.ts`**

```ts
export {
  FeatureFlagsProvider,
  useFeatureFlag,
  useFeatureFlags,
} from './FeatureFlagsProvider'
export type {
  FeatureFlagsContextValue,
  FeatureFlagsProviderProps,
} from './FeatureFlagsProvider'
export { DEFAULT_FEATURE_FLAGS, FEATURE_FLAG_KEYS } from './flags'
export type { FeatureFlagKey, FeatureFlagValues } from './flags'
export { LOCAL_OVERRIDES_STORAGE_KEY } from './localOverrides'
```

- [ ] **Step 3: Ejecutar verificación determinista completa de Slice 1**

```bash
npm test -- --run
npm run lint && npm run format:check && npm run build
```

Expected: Todos los tests (browser + node), lint, format:check y build en verde.

- [ ] **Step 4: Commit y abrir PR de Slice 1 contra `master`**

```bash
git add src/featureFlags/FeatureFlagsProvider.tsx src/featureFlags/index.ts
git commit -m "feat(feature-flags): add FeatureFlagsProvider and typed hooks"
```

---

## SLICE 2: Integración en App, `flightModeEnabled`, Tests MSW/Pepito y Docs (`feature-flags-app-integration`)

> [!IMPORTANT]
> Slice 2 se ramifica a partir de la rama de Slice 1 (PR apilada). Ejecutar `npm ci` al entrar en el subworktree.

### Task 7: Conectar `FeatureFlagsProvider` en `App.tsx` y gatear `<RouteControls />` en `ExplorerPage.tsx`

**Files:**

- Modify: `src/App.tsx:1-18`
- Modify: `src/pages/ExplorerPage/ExplorerPage.tsx:1-22`

- [ ] **Step 1: Envolver `<Router>` con `<FeatureFlagsProvider>` en `src/App.tsx`**

```tsx
import type React from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'

import { FeatureFlagsProvider } from './featureFlags'
import { ExplorerPage } from './pages/ExplorerPage'
import { UploadPage } from './pages/UploadPage'

export interface AppProps {
  featureFlagsSdkKey?: string
  enableLocalFlagOverrides?: boolean
}

const App = ({
  featureFlagsSdkKey,
  enableLocalFlagOverrides,
}: AppProps): React.ReactElement => {
  return (
    <FeatureFlagsProvider
      sdkKey={featureFlagsSdkKey}
      enableLocalOverrides={enableLocalFlagOverrides}
    >
      <Router>
        <Routes>
          <Route path="/" element={<ExplorerPage />} />
          <Route path="/upload" element={<UploadPage />} />
        </Routes>
      </Router>
    </FeatureFlagsProvider>
  )
}

export { App }
```

- [ ] **Step 2: Conectar `useFeatureFlag('flightModeEnabled')` en `src/pages/ExplorerPage/ExplorerPage.tsx`**

```tsx
import type React from 'react'
import { useEffect } from 'react'

import { useFeatureFlag } from '../../featureFlags'
import { ExplorerProvider, useExplorer } from './components/ExplorerProvider'
import { Header } from './components/Header'
import { Lightbox } from './components/Lightbox'
import { Map } from './components/Map'
import { RouteControls } from './components/RouteControls'

import './ExplorerPage.css'

const ExplorerContent: React.FC = () => {
  const isFlightModeEnabled = useFeatureFlag('flightModeEnabled')
  const { state, actions } = useExplorer()

  useEffect(() => {
    if (!isFlightModeEnabled && state.flightModeOpen) {
      actions.closeFlightMode()
    }
  }, [isFlightModeEnabled, state.flightModeOpen, actions])

  return (
    <div className="explorer-page-layout">
      <Map />
      <Header />
      {isFlightModeEnabled && <RouteControls />}
      <Lightbox />
    </div>
  )
}

export const ExplorerPage: React.FC = () => {
  return (
    <ExplorerProvider>
      <ExplorerContent />
    </ExplorerProvider>
  )
}
```

- [ ] **Step 3: Commit**

```bash
git add src/App.tsx src/pages/ExplorerPage/ExplorerPage.tsx
git commit -m "feat(feature-flags): wire FeatureFlagsProvider in App and gate RouteControls"
```

---

### Task 8: Añadir helper de ConfigCat v6 y handler MSW en `src/mocks/`

**Files:**

- Create: `src/mocks/configcat.ts`
- Modify: `src/mocks/handlers.ts`

- [ ] **Step 1: Crear `src/mocks/configcat.ts`**

```ts
import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagValues,
} from '../featureFlags/flags'

export const CONFIGCAT_CDN_URL_PATTERN =
  /^https:\/\/cdn-(global|eu)\.configcat\.com\/configuration-files\/.+\/config_v6\.json$/

export const TEST_CONFIGCAT_SDK_KEY =
  'configcat-sdk-1/test-product-key-00001/test-environ-key-00001'

export const TEST_CONFIGCAT_URL = `https://cdn-global.configcat.com/configuration-files/${TEST_CONFIGCAT_SDK_KEY}/config_v6.json`

interface ConfigCatSettingV6 {
  t: number
  v: { b?: boolean; s?: string; i?: number; d?: number }
  i: string
  r: never[]
  p: never[]
}

export interface ConfigCatPayloadV6 {
  p: { u: string; r: number; s: string }
  s: never[]
  f: Record<string, ConfigCatSettingV6>
}

export const createConfigCatPayload = (
  overrides: Partial<FeatureFlagValues> = {},
): ConfigCatPayloadV6 => {
  const merged = { ...DEFAULT_FEATURE_FLAGS, ...overrides }
  const f: Record<string, ConfigCatSettingV6> = {}

  for (const [key, value] of Object.entries(merged)) {
    if (typeof value === 'boolean') {
      f[key] = { t: 0, v: { b: value }, i: `v-${key}`, r: [], p: [] }
    } else if (typeof value === 'string') {
      f[key] = { t: 1, v: { s: value }, i: `v-${key}`, r: [], p: [] }
    } else if (typeof value === 'number') {
      f[key] = { t: 2, v: { i: value }, i: `v-${key}`, r: [], p: [] }
    }
  }

  return {
    p: {
      u: 'https://cdn-global.configcat.com',
      r: 0,
      s: 'test-salt',
    },
    s: [],
    f,
  }
}
```

- [ ] **Step 2: Registrar el handler por defecto en `src/mocks/handlers.ts`**

```ts
import { http, HttpResponse } from 'msw'

import { CONFIGCAT_CDN_URL_PATTERN, createConfigCatPayload } from './configcat'

export const handlers = [
  http.get('https://tiles.openfreemap.org/styles/positron', () => {
    return HttpResponse.json({
      version: 8,
      sources: {},
      layers: [
        {
          id: 'background',
          type: 'background',
          paint: { 'background-color': '#f8f4f0' },
        },
      ],
    })
  }),
  http.get(CONFIGCAT_CDN_URL_PATTERN, () => {
    return HttpResponse.json(createConfigCatPayload())
  }),
]
```

- [ ] **Step 3: Commit**

```bash
git add src/mocks/configcat.ts src/mocks/handlers.ts
git commit -m "test(feature-flags): add ConfigCat v6 payload helper and default MSW handler"
```

---

### Task 9: Escribir tests de flujo en navegador real (`src/tests/flows/feature-flags.browser.test.tsx`)

**Files:**

- Create: `src/tests/flows/feature-flags.browser.test.tsx`

- [ ] **Step 1: Crear `src/tests/flows/feature-flags.browser.test.tsx`**

```tsx
import { get } from '@yabbadabbadev/pepito'
import { mount } from '@yabbadabbadev/pepito/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'

import { App } from '../../App'
import {
  CONFIGCAT_CDN_URL_PATTERN,
  TEST_CONFIGCAT_SDK_KEY,
  TEST_CONFIGCAT_URL,
  createConfigCatPayload,
} from '../../mocks/configcat'

describe('ConfigCat feature flags flow', () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  test('falls back to default flags without making network requests when SDK key is missing', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(<App featureFlagsSdkKey="" />, {
      path: '/',
    })

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
    await expect(get(TEST_CONFIGCAT_URL)).not.toHaveBeenRequested()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('hides flight mode controls when ConfigCat returns flightModeEnabled=false', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={false}
      />,
      {
        path: '/',
        network: [
          http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
            HttpResponse.json(
              createConfigCatPayload({ flightModeEnabled: false }),
            ),
          ),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveBeenRequested()
    await expect(get(TEST_CONFIGCAT_URL)).toHaveBeenIntercepted()
    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .not.toBeInTheDocument()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('shows flight mode controls when ConfigCat returns flightModeEnabled=true', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={false}
      />,
      {
        path: '/',
        network: [
          http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
            HttpResponse.json(
              createConfigCatPayload({ flightModeEnabled: true }),
            ),
          ),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('degrades safely to default (visible) when ConfigCat responds with HTTP 500', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={false}
      />,
      {
        path: '/',
        network: [
          http.get(
            CONFIGCAT_CDN_URL_PATTERN,
            () => new HttpResponse(null, { status: 500 }),
          ),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(500)
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('applies local dev query override over remote ConfigCat flag (LocalOverRemote)', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={true}
      />,
      {
        path: '/?ff_flightModeEnabled=false',
        network: [
          http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
            HttpResponse.json(
              createConfigCatPayload({ flightModeEnabled: true }),
            ),
          ),
        ],
      },
    )

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .not.toBeInTheDocument()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })
})
```

- [ ] **Step 2: Ejecutar los tests de navegador y confirmar que pasan**

Run: `npx vitest run --project browser src/tests/flows/feature-flags.browser.test.tsx`
Expected: PASS (5 tests).

- [ ] **Step 3: Commit**

```bash
git add src/tests/flows/feature-flags.browser.test.tsx
git commit -m "test(feature-flags): add Pepito browser flow tests for ConfigCat flags"
```

---

### Task 10: Documentar en `README.md` y `DECISIONS.md` (`DEC-006`)

**Files:**

- Modify: `README.md`
- Modify: `DECISIONS.md`

- [ ] **Step 1: Añadir sección `## Feature Flags (ConfigCat)` en `README.md`**

Incluir:

- Configuración de 2 entornos del plan **Forever Free** (`Test` para local + Vercel Preview; `Production` para Vercel Production).
- Variables de entorno: copiar `.env.example` a `.env.local` y rellenar `VITE_CONFIGCAT_SDK_KEY`.
- Flag inicial `flightModeEnabled` (booleana, default `true`) que controla `<RouteControls />`.
- Cómo probar flags en local sin tocar el dashboard: `?ff_flightModeEnabled=false` o `localStorage.setItem('configcat_flag_overrides', '{"flightModeEnabled":false}')`.
- Cómo añadir una nueva flag: crearla en ConfigCat (respetando el límite de 10 del plan gratuito) y declararla en `DEFAULT_FEATURE_FLAGS` (`src/featureFlags/flags.ts`).

- [ ] **Step 2: Añadir `## DEC-006` en `DECISIONS.md`**

```markdown
## DEC-006

- **Ubicación**: `src/featureFlags/client.ts`, `src/featureFlags/FeatureFlagsProvider.tsx`, `src/pages/ExplorerPage/ExplorerPage.tsx`
- **Tema**: Uso directo de `@configcat/sdk/browser` con `FeatureFlagsProvider` propio (en lugar de `configcat-react`) y default `true` (_fail-open_) en `flightModeEnabled`.
- **Justificación**: Encapsular `@configcat/sdk/browser` en un Provider `{ state, actions, meta }` permite arrancar sin errores ni llamadas de red cuando `VITE_CONFIGCAT_SDK_KEY` no está configurada (local/CI), evaluar flags de forma síncrona con `client.snapshot()`, soportar overrides locales en desarrollo (`LocalOverRemote`) y liberar timers en tests con `client.dispose()`. El default `true` en `flightModeEnabled` evita ocultar una funcionalidad existente ante fallos de red o ausencia de SDK key.
```

- [ ] **Step 3: Ejecutar verificación determinista completa de Slice 2**

```bash
npm test -- --run
npm run lint && npm run format:check && npm run build
```

Expected: Todos los tests (browser + node), lint, format:check y build en verde.

- [ ] **Step 4: Commit**

```bash
git add README.md DECISIONS.md
git commit -m "docs(feature-flags): document ConfigCat setup, overrides, and DEC-006"
```

---

### Task 11: QA Visual en navegador real e informe HTML

- [ ] **Step 1: Validar visualmente en Chrome real (desktop `1280x800` e iPhone `390x844`)**
  - Comparar `master` (o `flightModeEnabled=true`) vs rama PR con `flightModeEnabled=false` (`/?ff_flightModeEnabled=false` en dev), comprobando 0 errores de consola y teselas visibles.
- [ ] **Step 2: Generar informe visual determinista**
  - `node scripts/generate-visual-report.mjs --config <report.json> --out visual-tests/2026-12-13-configcat-feature-flags/index.html`
- [ ] **Step 3: Abrir PR de Slice 2 apilada sobre Slice 1**
  - Referenciar subissue (`Closes #<id>`), incluir enlace al informe visual y esperar revisión humana (sin auto-merge).
