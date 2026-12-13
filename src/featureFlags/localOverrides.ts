import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlagValues,
  isFeatureFlagKey,
} from './flags'

export const LOCAL_OVERRIDES_STORAGE_KEY = 'configcat_flag_overrides'
const QUERY_PARAM_PREFIX = 'ff_'

type SupportedFlagValue = boolean | number | string

const coerceFlagValue = (
  key: FeatureFlagKey,
  raw: unknown,
): SupportedFlagValue | undefined => {
  const defaultVal: SupportedFlagValue = DEFAULT_FEATURE_FLAGS[key]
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
