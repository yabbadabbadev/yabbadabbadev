import { handleSchedule } from '@vercel/schedules'

import { FEATURE_FLAG_KEYS } from '../../src/services/featureFlags/flags.ts'
import {
  cleanupRetiredFlags,
  parseCooldownHours,
} from '../_lib/cleanupRetiredFlags.ts'
import { createConfigCatAdminClient } from '../_lib/configcatAdmin.ts'
import { getRedisClient } from '../_lib/redis.ts'

export const POST = handleSchedule(async (metadata) => {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'production') {
    console.info(
      `[ff-cleanup] Skipping scheduled run in non-production environment (${process.env.VERCEL_ENV}).`,
    )
    return
  }

  const adminClient = createConfigCatAdminClient()
  if (!adminClient) {
    console.warn(
      '[ff-cleanup] Skipping scheduled run: CONFIGCAT_API_BASIC_AUTH is not configured.',
    )
    return
  }

  const store = getRedisClient()
  if (!store) {
    console.warn(
      '[ff-cleanup] Skipping scheduled run: Redis telemetry store is not configured.',
    )
    return
  }

  const cooldownHours = parseCooldownHours(process.env.FF_RETIRE_COOLDOWN_HOURS)
  const dryRun = process.env.FF_CLEANUP_ENABLED !== 'true'

  const summary = await cleanupRetiredFlags({
    adminClient,
    store,
    activeFlagKeys: FEATURE_FLAG_KEYS,
    cooldownHours,
    dryRun,
  })

  console.info(
    '[ff-cleanup]',
    JSON.stringify({
      executionId: metadata.executionId,
      scheduledAt: metadata.scheduledAt.toISOString(),
      cooldownHours,
      ...summary,
    }),
  )
})
