import { describe, expect, test, vi } from 'vitest'

import {
  cleanupRetiredFlags,
  parseCooldownHours,
  parseRetiredAtFromHint,
  PENDING_DELETE_TAG,
} from '../_lib/cleanupRetiredFlags.ts'
import {
  createConfigCatAdminClient,
  encodeBasicAuth,
  type ConfigCatAdminClient,
  type ConfigCatSetting,
} from '../_lib/configcatAdmin.ts'
import {
  PRODUCTION_LAST_SEEN_HASH_KEY,
  type FlagTelemetryStore,
} from '../_lib/redis.ts'

const HOUR_MS = 60 * 60 * 1000
const NOW_MS = Date.UTC(2026, 11, 20, 4, 0, 0) // 2026-12-20T04:00:00Z

function makeSetting(
  overrides: Partial<ConfigCatSetting> & { settingId: number; key: string },
): ConfigCatSetting {
  return {
    name: overrides.key,
    hint: 'retired-at: 2026-12-10 PR #176',
    tags: [{ tagId: 72636, name: PENDING_DELETE_TAG }],
    ...overrides,
  }
}

function makeStore(initial: Record<string, number> = {}): {
  store: Pick<FlagTelemetryStore, 'hget' | 'hgetall' | 'hdelIfNotNewer'>
  hdelCalls: Array<{ key: string; field: string; maxObservedMs: number }>
  setTimestamp: (field: string, value: number) => void
} {
  const data = new Map<string, number>(Object.entries(initial))
  const hdelCalls: Array<{
    key: string
    field: string
    maxObservedMs: number
  }> = []

  return {
    store: {
      async hget(_key, field): Promise<number | null> {
        return data.has(field) ? (data.get(field) ?? null) : null
      },
      async hgetall(): Promise<Record<string, number>> {
        return Object.fromEntries(data.entries())
      },
      async hdelIfNotNewer(key, field, maxObservedMs): Promise<boolean> {
        hdelCalls.push({ key, field, maxObservedMs })
        const current = data.get(field)
        if (current !== undefined && current <= maxObservedMs) {
          data.delete(field)
          return true
        }
        return false
      },
    },
    hdelCalls,
    setTimestamp(field: string, value: number): void {
      data.set(field, value)
    },
  }
}

describe('parseRetiredAtFromHint', () => {
  test('parses valid retired-at YYYY-MM-DD as UTC end of day', () => {
    expect(parseRetiredAtFromHint('retired-at: 2026-12-13 PR #176')).toBe(
      Date.UTC(2026, 11, 13, 23, 59, 59, 999),
    )
    expect(parseRetiredAtFromHint('RETIRED-AT:2026-01-05')).toBe(
      Date.UTC(2026, 0, 5, 23, 59, 59, 999),
    )
  })

  test('returns null when missing or invalid calendar date', () => {
    expect(parseRetiredAtFromHint(null)).toBeNull()
    expect(parseRetiredAtFromHint('')).toBeNull()
    expect(parseRetiredAtFromHint('no date marker here')).toBeNull()
    expect(parseRetiredAtFromHint('retired-at: 2026-02-31')).toBeNull()
    expect(parseRetiredAtFromHint('retired-at: 2026-12-100 PR #176')).toBeNull()
  })
})

describe('parseCooldownHours', () => {
  test('uses valid positive values and falls back to 72h', () => {
    expect(parseCooldownHours('48')).toBe(48)
    expect(parseCooldownHours(undefined)).toBe(72)
    expect(parseCooldownHours('0')).toBe(72)
    expect(parseCooldownHours('-10')).toBe(72)
    expect(parseCooldownHours('abc')).toBe(72)
  })
})

describe('configcatAdmin', () => {
  test('encodes raw user:pass to base64 and preserves pre-encoded tokens', () => {
    expect(encodeBasicAuth('user:pass')).toBe(
      Buffer.from('user:pass', 'utf8').toString('base64'),
    )
    expect(encodeBasicAuth('dXNlcjpwYXNz')).toBe('dXNlcjpwYXNz')
  })

  test('returns null when credentials are missing', () => {
    expect(createConfigCatAdminClient({ basicAuth: '   ' })).toBeNull()
  })

  test('treats 404 on deleteSetting as idempotent success', async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(new Response(null, { status: 404 }))
    const client = createConfigCatAdminClient({
      basicAuth: 'u:p',
      fetchFn,
    })
    expect(client).not.toBeNull()
    await expect(client!.deleteSetting(123)).resolves.toBeUndefined()
  })
})

describe('cleanupRetiredFlags', () => {
  test('ignores settings without pending-delete tag', async () => {
    const deleteSetting = vi.fn<ConfigCatAdminClient['deleteSetting']>()
    const adminClient: ConfigCatAdminClient = {
      listSettings: async () => [
        makeSetting({ settingId: 1, key: 'activeFlag', tags: [] }),
      ],
      deleteSetting,
    }
    const { store } = makeStore()

    const result = await cleanupRetiredFlags({
      adminClient,
      store,
      activeFlagKeys: [],
      now: () => NOW_MS,
      dryRun: false,
    })

    expect(result).toEqual({
      dryRun: false,
      evaluated: 0,
      deleted: [],
      wouldDelete: [],
      skipped: [],
    })
    expect(deleteSetting).not.toHaveBeenCalled()
  })

  test('enforces all safety guards (active in code, missing retired-at, cooldown not elapsed, recent hit)', async () => {
    const deleteSetting = vi.fn<ConfigCatAdminClient['deleteSetting']>()
    const adminClient: ConfigCatAdminClient = {
      listSettings: async () => [
        makeSetting({ settingId: 1, key: 'stillInCode' }),
        makeSetting({
          settingId: 2,
          key: 'noRetiredAt',
          hint: 'just a regular hint',
        }),
        makeSetting({
          settingId: 3,
          key: 'tooFresh',
          hint: 'retired-at: 2026-12-18',
        }),
        makeSetting({ settingId: 4, key: 'recentHit' }),
      ],
      deleteSetting,
    }
    const { store } = makeStore({
      recentHit: NOW_MS - 12 * HOUR_MS,
    })

    const result = await cleanupRetiredFlags({
      adminClient,
      store,
      activeFlagKeys: ['stillInCode'],
      cooldownHours: 72,
      now: () => NOW_MS,
      dryRun: false,
    })

    expect(result.deleted).toEqual([])
    expect(result.skipped).toEqual([
      { key: 'stillInCode', reason: 'still_active_in_code' },
      { key: 'noRetiredAt', reason: 'missing_retired_at' },
      { key: 'tooFresh', reason: 'cooldown_not_elapsed' },
      { key: 'recentHit', reason: 'recent_hit' },
    ])
    expect(deleteSetting).not.toHaveBeenCalled()
  })

  test('respects dryRun mode without deleting in ConfigCat or Redis', async () => {
    const deleteSetting = vi.fn<ConfigCatAdminClient['deleteSetting']>()
    const adminClient: ConfigCatAdminClient = {
      listSettings: async () => [
        makeSetting({ settingId: 10, key: 'eligibleFlag' }),
      ],
      deleteSetting,
    }
    const { store, hdelCalls } = makeStore({
      eligibleFlag: NOW_MS - 100 * HOUR_MS,
    })

    const result = await cleanupRetiredFlags({
      adminClient,
      store,
      activeFlagKeys: [],
      cooldownHours: 72,
      now: () => NOW_MS,
      dryRun: true,
    })

    expect(result.dryRun).toBe(true)
    expect(result.deleted).toEqual([])
    expect(result.wouldDelete).toEqual(['eligibleFlag'])
    expect(result.skipped).toEqual([{ key: 'eligibleFlag', reason: 'dry_run' }])
    expect(deleteSetting).not.toHaveBeenCalled()
    expect(hdelCalls).toEqual([])
  })

  test('deletes eligible flag in ConfigCat and conditionally removes Redis entry', async () => {
    const oldHitMs = NOW_MS - 100 * HOUR_MS
    const deleteSetting = vi
      .fn<ConfigCatAdminClient['deleteSetting']>()
      .mockResolvedValue(undefined)
    const adminClient: ConfigCatAdminClient = {
      listSettings: async () => [
        makeSetting({ settingId: 42, key: 'retiredOldFlag' }),
      ],
      deleteSetting,
    }
    const { store, hdelCalls } = makeStore({ retiredOldFlag: oldHitMs })

    const result = await cleanupRetiredFlags({
      adminClient,
      store,
      activeFlagKeys: [],
      cooldownHours: 72,
      now: () => NOW_MS,
      dryRun: false,
    })

    expect(result.deleted).toEqual(['retiredOldFlag'])
    expect(result.skipped).toEqual([])
    expect(deleteSetting).toHaveBeenCalledWith(42)
    expect(hdelCalls).toEqual([
      {
        key: PRODUCTION_LAST_SEEN_HASH_KEY,
        field: 'retiredOldFlag',
        maxObservedMs: oldHitMs,
      },
    ])
  })

  test('aborts deletion when a concurrent telemetry hit arrives after HGETALL', async () => {
    const oldHitMs = NOW_MS - 100 * HOUR_MS
    const deleteSetting = vi.fn<ConfigCatAdminClient['deleteSetting']>()
    const adminClient: ConfigCatAdminClient = {
      listSettings: async () => [
        makeSetting({ settingId: 99, key: 'racedFlag' }),
      ],
      deleteSetting,
    }
    const { store, hdelCalls, setTimestamp } = makeStore({
      racedFlag: oldHitMs,
    })

    const storeWithRace: Pick<
      FlagTelemetryStore,
      'hget' | 'hgetall' | 'hdelIfNotNewer'
    > = {
      async hgetall(key): Promise<Record<string, number>> {
        const snapshot = await store.hgetall(key)
        // Simulate a client telemetry write arriving right after HGETALL
        setTimestamp('racedFlag', NOW_MS - 1000)
        return snapshot
      },
      hget: store.hget,
      hdelIfNotNewer: store.hdelIfNotNewer,
    }

    const result = await cleanupRetiredFlags({
      adminClient,
      store: storeWithRace,
      activeFlagKeys: [],
      cooldownHours: 72,
      now: () => NOW_MS,
      dryRun: false,
    })

    expect(result.deleted).toEqual([])
    expect(result.skipped).toEqual([
      { key: 'racedFlag', reason: 'concurrent_hit' },
    ])
    expect(deleteSetting).not.toHaveBeenCalled()
    expect(hdelCalls).toEqual([])
  })
})
