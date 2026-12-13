import {
  isAllowedOrigin,
  parseTelemetryPayload,
} from './_lib/flagKeyValidation'
import {
  getLastSeenHashKey,
  getRedisClient,
  type FlagTelemetryStore,
} from './_lib/redis'

export interface TelemetryHandlerDeps {
  /** Redis-backed store. `null` forces the no-op path; `undefined` uses the real client. */
  store?: Pick<FlagTelemetryStore, 'hset'> | null
  now?: () => number
  hashKey?: string
}

function noContent(): Response {
  return new Response(null, { status: 204 })
}

/**
 * `POST /api/ff-telemetry` — records `lastSeenAt` for evaluated feature flags.
 *
 * - `403` when an external `Origin` is not allowlisted.
 * - `400` when the payload is malformed.
 * - `204` (no-op) when Redis is not configured, or after writing the hash.
 */
export async function handleTelemetryRequest(
  request: Request,
  deps: TelemetryHandlerDeps = {},
): Promise<Response> {
  if (!isAllowedOrigin(request.headers.get('origin'))) {
    return new Response(null, { status: 403 })
  }

  const flagKeys = parseTelemetryPayload(await request.text())
  if (flagKeys === null) {
    return new Response(null, { status: 400 })
  }

  const store = deps.store === undefined ? getRedisClient() : deps.store
  if (!store) return noContent()

  const now = deps.now ?? Date.now
  const hashKey = deps.hashKey ?? getLastSeenHashKey()
  const timestamp = now()
  const record = Object.fromEntries(flagKeys.map((key) => [key, timestamp]))

  await store.hset(hashKey, record)
  return noContent()
}

/** Vercel Functions entrypoint. Fail-safe: telemetry must never surface errors to clients. */
export async function POST(request: Request): Promise<Response> {
  try {
    return await handleTelemetryRequest(request)
  } catch (error) {
    console.error('Failed to record feature flag telemetry', error)
    return noContent()
  }
}
