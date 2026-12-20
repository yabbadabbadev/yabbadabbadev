import { createContext, useContext, type ReactNode } from 'react'

import type { FeatureFlagKey, FeatureFlagValues } from './flags'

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
  children: ReactNode
  sdkKey?: string
  enableLocalOverrides?: boolean
}

export const FeatureFlagsContext =
  createContext<FeatureFlagsContextValue | null>(null)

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
