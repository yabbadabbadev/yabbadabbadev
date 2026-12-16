import { User } from '@configcat/sdk/browser'

export const ANONYMOUS_USER_ID_STORAGE_KEY = 'configcat_anonymous_user_id'

const generateAnonymousId = (): string => {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID()
  }
  return `anon-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export const getOrCreateAnonymousUserId = (): string => {
  if (typeof window === 'undefined') {
    return generateAnonymousId()
  }

  try {
    const existing = window.localStorage.getItem(ANONYMOUS_USER_ID_STORAGE_KEY)
    if (existing && existing.trim().length > 0) {
      return existing
    }
    const created = generateAnonymousId()
    window.localStorage.setItem(ANONYMOUS_USER_ID_STORAGE_KEY, created)
    return created
  } catch {
    return generateAnonymousId()
  }
}

export const buildConfigCatUser = (userId: string): User => {
  const host =
    typeof window !== 'undefined' ? window.location.hostname : 'unknown'
  const viewport =
    typeof window !== 'undefined' && window.innerWidth < 768
      ? 'mobile'
      : 'desktop'
  const environment = import.meta.env.MODE ?? 'production'

  return new User(userId, undefined, undefined, {
    environment,
    host,
    viewport,
  })
}
