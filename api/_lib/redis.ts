import { Redis } from '@upstash/redis'

/** Hash holding `lastSeenAt` (ms) per flag key for the Production deployment. */
export const PRODUCTION_LAST_SEEN_HASH_KEY = 'ff:last_seen:production'

const FALLBACK_ENVIRONMENT = 'development'

/**
 * Environment-scoped Redis hash key. Preview/Development telemetry must never
 * pollute the Production hash (it would block automated flag cleanups).
 */
export function getLastSeenHashKey(env?: string): string {
  return `ff:last_seen:${env || process.env.VERCEL_ENV || FALLBACK_ENVIRONMENT}`
}

export interface FlagTelemetryStore {
  /** Writes each field only when its stored timestamp is older, keeping `lastSeenAt` monotonic. */
  hset(key: string, values: Record<string, number>): Promise<number>
  hget(key: string, field: string): Promise<number | null>
  hgetall(key: string): Promise<Record<string, number>>
  /**
   * Atomically deletes `field` only when its stored timestamp is `<= maxObservedMs`,
   * so concurrent telemetry hits written after the observation are never lost.
   * Returns `true` when the field was deleted.
   */
  hdelIfNotNewer(
    key: string,
    field: string,
    maxObservedMs: number,
  ): Promise<boolean>
}

const HSET_MAX_SCRIPT = `
for index = 1, #ARGV, 2 do
  local field = ARGV[index]
  local value = ARGV[index + 1]
  local current = redis.call('HGET', KEYS[1], field)
  if current == false or tonumber(current) < tonumber(value) then
    redis.call('HSET', KEYS[1], field, value)
  end
end
return 1
`

const HDEL_IF_NOT_NEWER_SCRIPT = `
local current = redis.call('HGET', KEYS[1], ARGV[1])
if current == false then
  return 0
end
if tonumber(current) <= tonumber(ARGV[2]) then
  return redis.call('HDEL', KEYS[1], ARGV[1])
end
return 0
`

let cachedStore: FlagTelemetryStore | null | undefined

function toTimestamp(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function createUpstashStore(url: string, token: string): FlagTelemetryStore {
  const redis = new Redis({ url, token })

  return {
    async hset(key, values) {
      const args: string[] = []
      for (const [field, timestamp] of Object.entries(values)) {
        args.push(field, String(timestamp))
      }
      if (args.length === 0) return 0
      await redis.eval(HSET_MAX_SCRIPT, [key], args)
      return args.length / 2
    },

    async hget(key, field) {
      return toTimestamp(await redis.hget(key, field))
    },

    async hgetall(key) {
      const raw = await redis.hgetall(key)
      if (!raw) return {}
      const entries: Array<[string, number]> = []
      for (const [field, value] of Object.entries(raw)) {
        const timestamp = toTimestamp(value)
        if (timestamp !== null) entries.push([field, timestamp])
      }
      return Object.fromEntries(entries)
    },

    async hdelIfNotNewer(key, field, maxObservedMs) {
      const deleted = await redis.eval(
        HDEL_IF_NOT_NEWER_SCRIPT,
        [key],
        [field, String(maxObservedMs)],
      )
      return Number(deleted) === 1
    },
  }
}

/**
 * Lazily creates the Upstash REST client from the Vercel-injected env vars.
 * Returns `null` when Redis is not configured, so callers can degrade to a no-op.
 */
export function getRedisClient(): FlagTelemetryStore | null {
  if (cachedStore !== undefined) return cachedStore

  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL
  const token =
    process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN
  cachedStore = url && token ? createUpstashStore(url, token) : null
  return cachedStore
}
