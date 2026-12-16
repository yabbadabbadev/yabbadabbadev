import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagValues,
  type SupportedFeatureFlagValue,
} from './flags'

export const LOCAL_OVERRIDES_STORAGE_KEY = 'configcat_flag_overrides'
const QUERY_PARAM_PREFIX = 'ff_'

const coerceFlagValue = (
  defaultVal: SupportedFeatureFlagValue,
  raw: unknown,
): SupportedFeatureFlagValue | undefined => {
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

const hasOwnKey = <T extends Record<string, unknown>>(
  obj: T,
  key: string,
): key is Extract<keyof T, string> =>
  Object.prototype.hasOwnProperty.call(obj, key)

export const parseOverridesFromSearch = <
  TDefaults extends Record<string, SupportedFeatureFlagValue> =
    FeatureFlagValues,
>(
  search: string,
  defaults: TDefaults = DEFAULT_FEATURE_FLAGS as unknown as TDefaults,
): Partial<TDefaults> => {
  const result: Partial<TDefaults> = {}
  const params = new URLSearchParams(search)

  params.forEach((rawValue, paramName) => {
    if (!paramName.startsWith(QUERY_PARAM_PREFIX)) return
    const key = paramName.slice(QUERY_PARAM_PREFIX.length)
    if (!hasOwnKey(defaults, key)) return
    const coerced = coerceFlagValue(defaults[key], rawValue)
    if (coerced !== undefined) {
      result[key] = coerced as TDefaults[typeof key]
    }
  })

  return result
}

export const parseOverridesFromJson = <
  TDefaults extends Record<string, SupportedFeatureFlagValue> =
    FeatureFlagValues,
>(
  rawJson: string | null,
  defaults: TDefaults = DEFAULT_FEATURE_FLAGS as unknown as TDefaults,
): Partial<TDefaults> => {
  if (!rawJson) return {}
  try {
    const parsed: unknown = JSON.parse(rawJson)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {}
    }
    const result: Partial<TDefaults> = {}
    for (const [key, value] of Object.entries(parsed)) {
      if (!hasOwnKey(defaults, key)) continue
      const coerced = coerceFlagValue(defaults[key], value)
      if (coerced !== undefined) {
        result[key] = coerced as TDefaults[typeof key]
      }
    }
    return result
  } catch {
    return {}
  }
}

export interface ResolveLocalOverridesInput<
  TDefaults extends Record<string, SupportedFeatureFlagValue> =
    FeatureFlagValues,
> {
  search: string
  storageJson: string | null
  defaults?: TDefaults
}

export const resolveLocalOverrides = <
  TDefaults extends Record<string, SupportedFeatureFlagValue> =
    FeatureFlagValues,
>({
  search,
  storageJson,
  defaults = DEFAULT_FEATURE_FLAGS as unknown as TDefaults,
}: ResolveLocalOverridesInput<TDefaults>): Partial<TDefaults> => ({
  ...parseOverridesFromJson(storageJson, defaults),
  ...parseOverridesFromSearch(search, defaults),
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
