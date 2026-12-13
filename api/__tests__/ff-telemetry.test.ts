import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  FLAG_KEY_REGEX,
  MAX_FLAG_KEYS_PER_REQUEST,
  isAllowedOrigin,
  parseTelemetryPayload,
} from '../_lib/flagKeyValidation'
import {
  PRODUCTION_LAST_SEEN_HASH_KEY,
  getLastSeenHashKey,
  getRedisClient,
  type FlagTelemetryStore,
} from '../_lib/redis'
import {
  POST,
  handleTelemetryRequest,
  type TelemetryHandlerDeps,
} from '../ff-telemetry'

const ENDPOINT = 'https://yabbadabba.dev/api/ff-telemetry'
const NOW = 1_700_000_000_000

const TELEMETRY_ENV_KEYS = [
  'KV_REST_API_URL',
  'KV_REST_API_TOKEN',
  'UPSTASH_REDIS_REST_URL',
  'UPSTASH_REDIS_REST_TOKEN',
  'VERCEL_ENV',
] as const

let savedEnv: Record<string, string | undefined> = {}

type TestStore = Pick<FlagTelemetryStore, 'hset'>

function createStore(): TestStore & { hset: ReturnType<typeof vi.fn> } {
  return { hset: vi.fn(async () => 1) }
}

function createRequest(
  body: unknown,
  {
    origin,
    contentType = 'application/json',
  }: { origin?: string; contentType?: string } = {},
): Request {
  const headers: Record<string, string> = { 'content-type': contentType }
  if (origin !== undefined) headers.origin = origin
  return new Request(ENDPOINT, {
    method: 'POST',
    headers,
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

function depsWith(
  store: TestStore | null,
  extra: Omit<TelemetryHandlerDeps, 'store'> = {},
): TelemetryHandlerDeps {
  return { store, now: () => NOW, ...extra }
}

beforeEach(() => {
  savedEnv = {}
  for (const key of TELEMETRY_ENV_KEYS) {
    savedEnv[key] = process.env[key]
    delete process.env[key]
  }
})

afterEach(() => {
  for (const key of TELEMETRY_ENV_KEYS) {
    const value = savedEnv[key]
    if (value === undefined) delete process.env[key]
    else process.env[key] = value
  }
  vi.restoreAllMocks()
})

describe('isAllowedOrigin', () => {
  it.each([
    null,
    'https://yabbadabba.dev',
    'https://www.yabbadabba.dev',
    'https://yabbadabbadev.vercel.app',
    'https://yabbadabba-abc123-alfupes-projects.vercel.app',
    'http://localhost:5173',
    'http://localhost',
    'http://127.0.0.1:3000',
  ])('allows %s', (origin) => {
    expect(isAllowedOrigin(origin)).toBe(true)
  })

  it.each([
    'https://evil.example.com',
    'https://yabbadabba.dev.evil.example.com',
    'http://localhost.evil.example.com',
    'https://vercel.app.evil.example.com',
    'ftp://yabbadabba.dev',
  ])('rejects %s', (origin) => {
    expect(isAllowedOrigin(origin)).toBe(false)
  })
})

describe('parseTelemetryPayload', () => {
  it('returns deduplicated keys for a valid payload', () => {
    expect(
      parseTelemetryPayload(
        '{"flagKeys":["featureA","featureA","feature_b-1"]}',
      ),
    ).toEqual(['featureA', 'feature_b-1'])
  })

  it('accepts the maximum number of keys', () => {
    const keys = Array.from(
      { length: MAX_FLAG_KEYS_PER_REQUEST },
      (_, index) => `flag_${index}`,
    )
    expect(
      parseTelemetryPayload(JSON.stringify({ flagKeys: keys })),
    ).toHaveLength(MAX_FLAG_KEYS_PER_REQUEST)
  })

  it.each([
    ['malformed JSON', 'not-json'],
    ['missing flagKeys', '{}'],
    ['non-object payload', '[]'],
    ['flagKeys not an array', '{"flagKeys":"featureA"}'],
    ['empty array', '{"flagKeys":[]}'],
    [
      'too many keys',
      JSON.stringify({
        flagKeys: Array.from({ length: 21 }, (_, i) => `k${i}`),
      }),
    ],
    ['key with spaces', '{"flagKeys":["bad key"]}'],
    ['key with symbols', '{"flagKeys":["feature.a"]}'],
    [
      'key longer than 64 chars',
      JSON.stringify({ flagKeys: ['a'.repeat(65)] }),
    ],
    ['non-string key', '{"flagKeys":[42]}'],
  ])('rejects %s', (_label, rawBody) => {
    expect(parseTelemetryPayload(rawBody)).toBeNull()
  })

  it('exposes the validation contract constants', () => {
    expect(MAX_FLAG_KEYS_PER_REQUEST).toBe(20)
    expect(FLAG_KEY_REGEX.test('feature_flag-1')).toBe(true)
    expect(FLAG_KEY_REGEX.test('feature flag')).toBe(false)
  })
})

describe('getLastSeenHashKey', () => {
  it('scopes the hash by explicit environment', () => {
    expect(getLastSeenHashKey('production')).toBe(PRODUCTION_LAST_SEEN_HASH_KEY)
    expect(getLastSeenHashKey('preview')).toBe('ff:last_seen:preview')
  })

  it('falls back to VERCEL_ENV and then to development', () => {
    process.env.VERCEL_ENV = 'preview'
    expect(getLastSeenHashKey()).toBe('ff:last_seen:preview')
    delete process.env.VERCEL_ENV
    expect(getLastSeenHashKey()).toBe('ff:last_seen:development')
  })
})

describe('getRedisClient', () => {
  it('returns null when Redis credentials are missing', () => {
    expect(getRedisClient()).toBeNull()
  })
})

describe('handleTelemetryRequest', () => {
  it('rejects a disallowed Origin with 403 and never writes', async () => {
    const store = createStore()
    const response = await handleTelemetryRequest(
      createRequest(
        { flagKeys: ['featureA'] },
        { origin: 'https://evil.example.com' },
      ),
      depsWith(store),
    )

    expect(response.status).toBe(403)
    expect(store.hset).not.toHaveBeenCalled()
  })

  it.each([
    undefined,
    'https://yabbadabba.dev',
    'https://www.yabbadabba.dev',
    'https://yabbadabba-abc123-alfupes-projects.vercel.app',
    'http://localhost:5173',
    'http://127.0.0.1:4173',
  ])('accepts origin %s with 204', async (origin) => {
    const store = createStore()
    const response = await handleTelemetryRequest(
      createRequest({ flagKeys: ['featureA'] }, { origin }),
      depsWith(store),
    )

    expect(response.status).toBe(204)
    expect(store.hset).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['malformed JSON', 'not-json'],
    ['empty array', '{"flagKeys":[]}'],
    [
      'too many keys',
      JSON.stringify({
        flagKeys: Array.from({ length: 21 }, (_, i) => `k${i}`),
      }),
    ],
    ['invalid key characters', '{"flagKeys":["bad key!"]}'],
  ])('rejects %s with 400 and never writes', async (_label, rawBody) => {
    const store = createStore()
    const response = await handleTelemetryRequest(
      createRequest(rawBody),
      depsWith(store),
    )

    expect(response.status).toBe(400)
    expect(store.hset).not.toHaveBeenCalled()
  })

  it('accepts text/plain bodies sent by navigator.sendBeacon', async () => {
    const store = createStore()
    const response = await handleTelemetryRequest(
      createRequest(JSON.stringify({ flagKeys: ['featureA'] }), {
        origin: 'https://yabbadabba.dev',
        contentType: 'text/plain;charset=UTF-8',
      }),
      depsWith(store),
    )

    expect(response.status).toBe(204)
    expect(store.hset).toHaveBeenCalledTimes(1)
  })

  it('writes a deduplicated timestamp record to the environment-specific hash', async () => {
    const store = createStore()
    const hashKey = getLastSeenHashKey('production')
    const response = await handleTelemetryRequest(
      createRequest({ flagKeys: ['featureA', 'featureA', 'featureB'] }),
      depsWith(store, { hashKey }),
    )

    expect(response.status).toBe(204)
    expect(hashKey).toBe(PRODUCTION_LAST_SEEN_HASH_KEY)
    expect(store.hset).toHaveBeenCalledTimes(1)
    expect(store.hset).toHaveBeenCalledWith(PRODUCTION_LAST_SEEN_HASH_KEY, {
      featureA: NOW,
      featureB: NOW,
    })
  })

  it('scopes writes to the preview hash for preview deployments', async () => {
    const store = createStore()
    const response = await handleTelemetryRequest(
      createRequest({ flagKeys: ['featureA'] }),
      depsWith(store, { hashKey: getLastSeenHashKey('preview') }),
    )

    expect(response.status).toBe(204)
    expect(store.hset).toHaveBeenCalledWith('ff:last_seen:preview', {
      featureA: NOW,
    })
  })

  it('keeps keys like __proto__ as own record properties', async () => {
    const store = createStore()
    await handleTelemetryRequest(
      createRequest({ flagKeys: ['__proto__', 'featureA'] }),
      depsWith(store),
    )

    const record = store.hset.mock.calls[0]?.[1] as Record<string, number>
    expect(Object.prototype.hasOwnProperty.call(record, '__proto__')).toBe(true)
    expect(Object.values(record)).toEqual([NOW, NOW])
  })

  it('returns 204 without writing when the Redis store is null', async () => {
    const response = await handleTelemetryRequest(
      createRequest({ flagKeys: ['featureA'] }),
      depsWith(null),
    )

    expect(response.status).toBe(204)
  })

  it('returns 204 without writing when Redis env vars are not configured', async () => {
    const response = await handleTelemetryRequest(
      createRequest({ flagKeys: ['featureA'] }),
    )

    expect(response.status).toBe(204)
  })
})

describe('POST', () => {
  it('rejects a disallowed Origin with 403', async () => {
    const response = await POST(
      createRequest(
        { flagKeys: ['featureA'] },
        { origin: 'https://evil.example.com' },
      ),
    )

    expect(response.status).toBe(403)
  })

  it('degrades to 204 when Redis is not configured', async () => {
    const response = await POST(
      createRequest(
        { flagKeys: ['featureA'] },
        { origin: 'https://yabbadabba.dev' },
      ),
    )

    expect(response.status).toBe(204)
  })
})
