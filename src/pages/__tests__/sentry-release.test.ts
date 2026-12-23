import { describe, expect, it } from 'vitest'

import { resolveSentryRelease } from '../../../scripts/resolve-sentry-release.ts'

describe('resolveSentryRelease', () => {
  it('combines semver version with 7-char VERCEL_GIT_COMMIT_SHA', () => {
    expect(
      resolveSentryRelease({
        version: '0.2.0',
        env: {
          VERCEL_GIT_COMMIT_SHA: '02d60813648963b99a29f9e0f21d836e9b9d9659',
        },
        readGitSha: () => 'abcdef1234567890',
      }),
    ).toBe('0.2.0+02d6081')
  })

  it('falls back to readGitSha when VERCEL_GIT_COMMIT_SHA is absent', () => {
    expect(
      resolveSentryRelease({
        version: '0.2.0',
        env: {},
        readGitSha: () => 'abcdef1234567890',
      }),
    ).toBe('0.2.0+abcdef1')
  })

  it('ignores non-hex placeholder values in VERCEL_GIT_COMMIT_SHA', () => {
    expect(
      resolveSentryRelease({
        version: '0.2.0',
        env: { VERCEL_GIT_COMMIT_SHA: 'VERCEL_GIT_COMMIT_SHA' },
        readGitSha: () => 'abcdef1',
      }),
    ).toBe('0.2.0+abcdef1')
  })

  it('falls back to bare semver version when no valid commit SHA is available', () => {
    expect(
      resolveSentryRelease({
        version: '0.2.0',
        env: {},
        readGitSha: () => undefined,
      }),
    ).toBe('0.2.0')
  })

  it('respects explicit SENTRY_RELEASE override', () => {
    expect(
      resolveSentryRelease({
        version: '0.2.0',
        env: {
          SENTRY_RELEASE: 'custom-release-1',
          VERCEL_GIT_COMMIT_SHA: '02d60813648963b99a29f9e0f21d836e9b9d9659',
        },
        readGitSha: () => 'abcdef1',
      }),
    ).toBe('custom-release-1')
  })
})
