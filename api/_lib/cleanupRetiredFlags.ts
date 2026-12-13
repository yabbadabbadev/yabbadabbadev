import type {
  ConfigCatAdminClient,
  ConfigCatSetting,
} from './configcatAdmin.ts'
import {
  PRODUCTION_LAST_SEEN_HASH_KEY,
  type FlagTelemetryStore,
} from './redis.ts'

export const PENDING_DELETE_TAG = 'pending-delete'
export const DEFAULT_COOLDOWN_HOURS = 72

const MS_PER_HOUR = 60 * 60 * 1000
const RETIRED_AT_PATTERN =
  /retired-at:\s*(\d{4})-(\d{2})-(\d{2})(?=$|\s|[,;.)\]])/i

export type SkipReason =
  | 'still_active_in_code'
  | 'missing_retired_at'
  | 'cooldown_not_elapsed'
  | 'recent_hit'
  | 'concurrent_hit'
  | 'dry_run'

export interface SkippedFlag {
  key: string
  reason: SkipReason
}

export interface CleanupRetiredFlagsResult {
  dryRun: boolean
  evaluated: number
  deleted: string[]
  wouldDelete: string[]
  skipped: SkippedFlag[]
}

export interface CleanupRetiredFlagsDeps {
  adminClient: ConfigCatAdminClient
  store: Pick<FlagTelemetryStore, 'hget' | 'hgetall' | 'hdelIfNotNewer'>
  activeFlagKeys: readonly string[]
  cooldownHours?: number
  now?: () => number
  dryRun?: boolean
  hashKey?: string
}

export function parseCooldownHours(raw: string | undefined): number {
  if (!raw) return DEFAULT_COOLDOWN_HOURS
  const parsed = Number(raw.trim())
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_COOLDOWN_HOURS
}

/**
 * Parses `retired-at: YYYY-MM-DD` from a ConfigCat setting hint.
 * Uses the end of that UTC day (23:59:59.999Z) so a date-only marker always
 * guarantees at least the full cooldown duration regardless of retirement hour.
 */
export function parseRetiredAtFromHint(
  hint: string | null | undefined,
): number | null {
  if (!hint) return null
  const match = RETIRED_AT_PATTERN.exec(hint)
  if (!match) return null

  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])

  const utcEndOfDay = Date.UTC(year, month - 1, day, 23, 59, 59, 999)
  const check = new Date(utcEndOfDay)
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null
  }

  return utcEndOfDay
}

function hasPendingDeleteTag(setting: ConfigCatSetting): boolean {
  return setting.tags.some(
    (tag) => tag.name.trim().toLowerCase() === PENDING_DELETE_TAG,
  )
}

export async function cleanupRetiredFlags({
  adminClient,
  store,
  activeFlagKeys,
  cooldownHours = DEFAULT_COOLDOWN_HOURS,
  now = Date.now,
  dryRun = true,
  hashKey = PRODUCTION_LAST_SEEN_HASH_KEY,
}: CleanupRetiredFlagsDeps): Promise<CleanupRetiredFlagsResult> {
  const settings = await adminClient.listSettings()
  const candidates = settings.filter(hasPendingDeleteTag)

  if (candidates.length === 0) {
    return {
      dryRun,
      evaluated: 0,
      deleted: [],
      wouldDelete: [],
      skipped: [],
    }
  }

  const lastSeenMap = await store.hgetall(hashKey)
  const activeSet = new Set(activeFlagKeys)
  const cooldownMs = cooldownHours * MS_PER_HOUR
  const nowMs = now()

  const deleted: string[] = []
  const wouldDelete: string[] = []
  const skipped: SkippedFlag[] = []

  for (const setting of candidates) {
    if (activeSet.has(setting.key)) {
      skipped.push({ key: setting.key, reason: 'still_active_in_code' })
      continue
    }

    const retiredAt = parseRetiredAtFromHint(setting.hint)
    if (retiredAt === null) {
      skipped.push({ key: setting.key, reason: 'missing_retired_at' })
      continue
    }

    if (nowMs - retiredAt < cooldownMs) {
      skipped.push({ key: setting.key, reason: 'cooldown_not_elapsed' })
      continue
    }

    const observedLastSeen = Object.prototype.hasOwnProperty.call(
      lastSeenMap,
      setting.key,
    )
      ? lastSeenMap[setting.key]
      : null

    if (observedLastSeen !== null && nowMs - observedLastSeen < cooldownMs) {
      skipped.push({ key: setting.key, reason: 'recent_hit' })
      continue
    }

    if (dryRun) {
      wouldDelete.push(setting.key)
      skipped.push({ key: setting.key, reason: 'dry_run' })
      continue
    }

    // Re-check Redis immediately before deleting in ConfigCat to catch hits
    // that arrived after the initial HGETALL snapshot.
    const latestLastSeen = await store.hget(hashKey, setting.key)
    const recheckNowMs = now()
    if (
      latestLastSeen !== null &&
      (observedLastSeen === null ||
        latestLastSeen > observedLastSeen ||
        recheckNowMs - latestLastSeen < cooldownMs)
    ) {
      skipped.push({ key: setting.key, reason: 'concurrent_hit' })
      continue
    }

    await adminClient.deleteSetting(setting.settingId)

    if (observedLastSeen !== null) {
      await store.hdelIfNotNewer(hashKey, setting.key, observedLastSeen)
    }

    deleted.push(setting.key)
  }

  return {
    dryRun,
    evaluated: candidates.length,
    deleted,
    wouldDelete,
    skipped,
  }
}
