export const FEATURE_FLAGS = {
  FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED:
    'flightModeInitAndCloseWaypointsEnabled',
} as const

export const DEFAULT_FEATURE_FLAGS = {
  [FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED]: false,
} as const

export type SupportedFeatureFlagValue = boolean | number | string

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
