import * as configcat from '@configcat/sdk/browser'
import type { IConfigCatClient, User } from '@configcat/sdk/browser'

import {
  DEFAULT_FEATURE_FLAGS,
  FEATURE_FLAG_KEYS,
  type FeatureFlagValues,
  type SupportedFeatureFlagValue,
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

let testLoggerOverride: configcat.IConfigCatLogger | null = null

export const setFeatureFlagsTestLogger = (
  logger: configcat.IConfigCatLogger | null,
): void => {
  testLoggerOverride = logger
}

const resolveLogger = (): configcat.IConfigCatLogger => {
  if (import.meta.env.MODE === 'test') {
    return (
      testLoggerOverride ??
      configcat.createConsoleLogger(configcat.LogLevel.Off)
    )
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
  onFlagEvaluated?: (flagKey: string) => void
}

// DEC-006: Usamos @configcat/sdk/browser directamente en lugar de configcat-react
// para soportar fallback seguro sin SDK key, evaluación síncrona con snapshot()
// y overrides locales en desarrollo sin romper el contrato { state, actions, meta }.
export const createFeatureFlagsClient = ({
  sdkKey,
  overrides,
  onConfigChanged,
  onFlagEvaluated,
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
      hooks.on('flagEvaluated', (details) => {
        if (details.key) {
          onFlagEvaluated?.(details.key)
        }
      })
    },
  })
}

export const evaluateFlagsFromClient = (
  client: IConfigCatClient,
  user: User,
): FeatureFlagValues => {
  const snapshot = client.snapshot()
  const evaluated: Record<string, SupportedFeatureFlagValue> = {
    ...DEFAULT_FEATURE_FLAGS,
  }

  for (const key of FEATURE_FLAG_KEYS) {
    const defaultValue: SupportedFeatureFlagValue = DEFAULT_FEATURE_FLAGS[key]
    evaluated[key] = snapshot.getValue(key, defaultValue, user)
  }

  return evaluated as FeatureFlagValues
}

export const areFlagsEqual = (
  a: FeatureFlagValues,
  b: FeatureFlagValues,
): boolean => FEATURE_FLAG_KEYS.every((key) => a[key] === b[key])
