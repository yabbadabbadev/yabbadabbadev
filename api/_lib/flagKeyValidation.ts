export const MAX_FLAG_KEYS_PER_REQUEST = 20

export const FLAG_KEY_REGEX = /^[a-zA-Z0-9_-]{1,64}$/

const ALLOWED_ORIGINS = new Set([
  'https://yabbadabba.dev',
  'https://www.yabbadabba.dev',
])

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/([a-z0-9-]+\.)+vercel\.app$/i,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
]

/**
 * Validates `{ flagKeys: string[] }`, requiring 1..20 well-formed keys.
 * Returns the deduplicated keys, or `null` when the payload is invalid.
 */
export function parseTelemetryPayload(rawBody: string): string[] | null {
  let parsed: unknown
  try {
    parsed = JSON.parse(rawBody)
  } catch {
    return null
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed))
    return null

  const { flagKeys } = parsed as { flagKeys?: unknown }
  if (!Array.isArray(flagKeys)) return null
  if (flagKeys.length < 1 || flagKeys.length > MAX_FLAG_KEYS_PER_REQUEST)
    return null

  const keys: string[] = []
  for (const key of flagKeys) {
    if (typeof key !== 'string' || !FLAG_KEY_REGEX.test(key)) return null
    if (!keys.includes(key)) keys.push(key)
  }
  return keys
}

/**
 * Anti-spam guard for the public endpoint. A missing `Origin` header (server-to-server,
 * `sendBeacon` edge cases) is allowed; unknown external origins are rejected.
 */
export function isAllowedOrigin(origin: string | null): boolean {
  if (!origin) return true
  if (ALLOWED_ORIGINS.has(origin)) return true
  return ALLOWED_ORIGIN_PATTERNS.some((pattern) => pattern.test(origin))
}
