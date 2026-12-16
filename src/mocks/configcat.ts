import { http, HttpResponse, type HttpHandler } from 'msw'

import {
  DEFAULT_FEATURE_FLAGS,
  type FeatureFlagKey,
  type FeatureFlagValues,
} from '@/services/featureFlags/flags'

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

export const withFeatureFlags = (
  flags: readonly FeatureFlagKey[] = [],
): HttpHandler[] => {
  const overrides = Object.fromEntries(
    flags.map((flag) => [flag, true]),
  ) as Partial<FeatureFlagValues>

  return [
    http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
      HttpResponse.json(createConfigCatPayload(overrides)),
    ),
  ]
}
