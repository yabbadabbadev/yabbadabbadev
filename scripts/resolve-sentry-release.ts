const COMMIT_SHA_PATTERN = /^[0-9a-f]{7,40}$/i

export interface ResolveSentryReleaseOptions {
  version: string
  env?: Readonly<Record<string, string | undefined>>
  readGitSha?: () => string | undefined
}

const pickCommitSha = (
  env: Readonly<Record<string, string | undefined>>,
  readGitSha?: () => string | undefined,
): string | undefined => {
  const vercelSha = env.VERCEL_GIT_COMMIT_SHA?.trim()
  if (vercelSha && COMMIT_SHA_PATTERN.test(vercelSha)) {
    return vercelSha.slice(0, 7)
  }

  const gitSha = readGitSha?.()?.trim()
  if (gitSha && COMMIT_SHA_PATTERN.test(gitSha)) {
    return gitSha.slice(0, 7)
  }

  return undefined
}

/**
 * Resolves the Sentry release name using strict SemVer from package.json plus
 * a 7-character commit SHA build metadata suffix (e.g. `0.2.0+02d6081`) so
 * every continuous deploy gets a unique release while keeping SemVer readable.
 */
export const resolveSentryRelease = ({
  version,
  env = {},
  readGitSha,
}: ResolveSentryReleaseOptions): string => {
  const explicitRelease = env.SENTRY_RELEASE?.trim()
  if (explicitRelease) {
    return explicitRelease
  }

  const shortSha = pickCommitSha(env, readGitSha)
  return shortSha ? `${version}+${shortSha}` : version
}
