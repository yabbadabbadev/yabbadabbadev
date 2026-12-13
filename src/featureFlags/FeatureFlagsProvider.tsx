import type { IConfigCatClient } from '@configcat/sdk/browser'
import type React from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  areFlagsEqual,
  createFeatureFlagsClient,
  evaluateFlagsFromClient,
} from './client'
import {
  FeatureFlagsContext,
  type FeatureFlagsContextValue,
  type FeatureFlagsProviderProps,
} from './context'
import { DEFAULT_FEATURE_FLAGS, type FeatureFlagValues } from './flags'
import { readBrowserLocalOverrides } from './localOverrides'
import {
  createFlagTelemetryReporter,
  shouldEnableFlagTelemetry,
} from './telemetry'
import { buildConfigCatUser, getOrCreateAnonymousUserId } from './userContext'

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

    const telemetryReporter = shouldEnableFlagTelemetry()
      ? createFlagTelemetryReporter()
      : null
    const disposeTelemetry = (): void => {
      telemetryReporter?.dispose()
    }

    const client = createFeatureFlagsClient({
      sdkKey: resolvedSdkKey,
      overrides: activeOverrides,
      onConfigChanged: () => {
        if (clientRef.current) {
          syncFromClient(clientRef.current)
        }
      },
      onFlagEvaluated: telemetryReporter?.report,
    })

    clientRef.current = client

    if (!client) {
      setFlags(fallbackFlags)
      setSdkConfigured(false)
      setIsReady(true)
      return () => {
        active = false
        disposeTelemetry()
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
      disposeTelemetry()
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
