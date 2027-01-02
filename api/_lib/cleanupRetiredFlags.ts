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

type CandidateEvaluation =
  | { status: 'skip'; reason: SkipReason }
  | { status: 'ready'; observedLastSeen: number | null }

interface EvaluationContext {
  activeSet: ReadonlySet<string>
  lastSeenMap: Record<string, number>
  cooldownMs: number
  nowMs: number
  dryRun: boolean
}

function hasPendingDeleteTag(setting: ConfigCatSetting): boolean {
  return setting.tags.some(
    (tag) => tag.name.trim().toLowerCase() === PENDING_DELETE_TAG,
  )
}

function evaluateCandidate(
  setting: ConfigCatSetting,
  { activeSet, lastSeenMap, cooldownMs, nowMs, dryRun }: EvaluationContext,
): CandidateEvaluation {
  if (activeSet.has(setting.key)) {
    return { status: 'skip', reason: 'still_active_in_code' }
  }

  const retiredAt = parseRetiredAtFromHint(setting.hint)
  if (retiredAt === null) {
    return { status: 'skip', reason: 'missing_retired_at' }
  }

  if (nowMs - retiredAt < cooldownMs) {
    return { status: 'skip', reason: 'cooldown_not_elapsed' }
  }

  const observedLastSeen = Object.prototype.hasOwnProperty.call(
    lastSeenMap,
    setting.key,
  )
    ? lastSeenMap[setting.key]
    : null

  if (observedLastSeen !== null && nowMs - observedLastSeen < cooldownMs) {
    return { status: 'skip', reason: 'recent_hit' }
  }

  if (dryRun) {
    return { status: 'skip', reason: 'dry_run' }
  }

  return { status: 'ready', observedLastSeen }
}

function hasConcurrentHit(
  latestLastSeen: number | null,
  observedLastSeen: number | null,
  recheckNowMs: number,
  cooldownMs: number,
): boolean {
  if (latestLastSeen === null) return false
  return (
    observedLastSeen === null ||
    latestLastSeen > observedLastSeen ||
    recheckNowMs - latestLastSeen < cooldownMs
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
  const cooldownMs = cooldownHours * MS_PER_HOUR
  const context: EvaluationContext = {
    activeSet: new Set(activeFlagKeys),
    lastSeenMap,
    cooldownMs,
    nowMs: now(),
    dryRun,
  }

  const deleted: string[] = []
  const wouldDelete: string[] = []
  const skipped: SkippedFlag[] = []

  for (const setting of candidates) {
    const evaluation = evaluateCandidate(setting, context)
    if (evaluation.status === 'skip') {
      if (evaluation.reason === 'dry_run') {
        wouldDelete.push(setting.key)
      }
      skipped.push({ key: setting.key, reason: evaluation.reason })
      continue
    }

    const { observedLastSeen } = evaluation

    // Re-check Redis immediately before deleting in ConfigCat to catch hits
    // that arrived after the initial HGETALL snapshot.
    const latestLastSeen = await store.hget(hashKey, setting.key)
    if (hasConcurrentHit(latestLastSeen, observedLastSeen, now(), cooldownMs)) {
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
