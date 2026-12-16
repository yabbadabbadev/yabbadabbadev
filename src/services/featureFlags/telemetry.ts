export const DEFAULT_TELEMETRY_ENDPOINT = '/api/ff-telemetry'
export const DEFAULT_FLUSH_DELAY_MS = 500
export const DEFAULT_REREPORT_INTERVAL_MS = 6 * 60 * 60 * 1000
export const MAX_TELEMETRY_BATCH_SIZE = 20

export const shouldEnableFlagTelemetry = (): boolean => {
  if (import.meta.env.MODE === 'test') return false
  return (
    import.meta.env.PROD || import.meta.env.VITE_FF_TELEMETRY_ENABLED === 'true'
  )
}

export interface FlagTelemetryReporterOptions {
  endpoint?: string
  delayMs?: number
  reReportIntervalMs?: number
  now?: () => number
}

export interface FlagTelemetryReporter {
  report: (flagKey: string) => void
  flush: () => void
  dispose: () => void
}

const chunkIntoBatches = (keys: string[]): string[][] => {
  const batches: string[][] = []
  for (let index = 0; index < keys.length; index += MAX_TELEMETRY_BATCH_SIZE) {
    batches.push(keys.slice(index, index + MAX_TELEMETRY_BATCH_SIZE))
  }
  return batches
}

const canSendBeacon = (): boolean =>
  typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function'

export const createFlagTelemetryReporter = ({
  endpoint = DEFAULT_TELEMETRY_ENDPOINT,
  delayMs = DEFAULT_FLUSH_DELAY_MS,
  reReportIntervalMs = DEFAULT_REREPORT_INTERVAL_MS,
  now = Date.now,
}: FlagTelemetryReporterOptions = {}): FlagTelemetryReporter => {
  const lastReportedAt = new Map<string, number>()
  const pendingKeys = new Set<string>()
  const inFlightKeys = new Set<string>()
  let flushTimer: ReturnType<typeof setTimeout> | null = null

  const markReported = (keys: string[]): void => {
    const reportedAt = now()
    for (const key of keys) {
      lastReportedAt.set(key, reportedAt)
    }
  }

  const dispatchBatch = (batch: string[]): void => {
    const body = JSON.stringify({ flagKeys: batch })

    try {
      if (canSendBeacon()) {
        const queued = navigator.sendBeacon(
          endpoint,
          new Blob([body], { type: 'text/plain;charset=UTF-8' }),
        )
        if (queued) {
          markReported(batch)
          return
        }
      }

      if (typeof fetch === 'function') {
        for (const key of batch) {
          inFlightKeys.add(key)
        }
        void fetch(endpoint, {
          method: 'POST',
          body,
          keepalive: true,
          headers: { 'Content-Type': 'application/json' },
        })
          .then((response) => {
            if (response.ok) {
              markReported(batch)
            }
          })
          .catch(() => {
            /* Transport failures stay silent: keys remain eligible for retry. */
          })
          .finally(() => {
            for (const key of batch) {
              inFlightKeys.delete(key)
            }
          })
        return
      }
    } catch {
      /* Never surface telemetry transport errors to the app. */
    }
  }

  const flush = (): void => {
    if (flushTimer !== null) {
      clearTimeout(flushTimer)
      flushTimer = null
    }

    if (pendingKeys.size === 0) return

    const keys = [...pendingKeys]
    pendingKeys.clear()

    for (const batch of chunkIntoBatches(keys)) {
      dispatchBatch(batch)
    }
  }

  const report = (flagKey: string): void => {
    if (!flagKey || inFlightKeys.has(flagKey)) return

    const reportedAt = lastReportedAt.get(flagKey)
    if (reportedAt !== undefined && now() - reportedAt < reReportIntervalMs) {
      return
    }

    pendingKeys.add(flagKey)

    if (flushTimer === null) {
      flushTimer = setTimeout(() => {
        flushTimer = null
        flush()
      }, delayMs)
    }
  }

  const dispose = (): void => {
    flush()
  }

  return { report, flush, dispose }
}
