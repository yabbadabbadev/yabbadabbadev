import * as configcat from '@configcat/sdk/browser'
import { get } from '@yabbadabbadev/pepito'
import { mount } from '@yabbadabbadev/pepito/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { page } from 'vitest/browser'

import { App } from '../../App'
import { FeatureFlagsProvider, useFeatureFlags } from '../../featureFlags'
import { setFeatureFlagsTestLogger } from '../../featureFlags/client'
import {
  CONFIGCAT_CDN_URL_PATTERN,
  TEST_CONFIGCAT_SDK_KEY,
  TEST_CONFIGCAT_URL,
  createConfigCatPayload,
} from '../../mocks/configcat'

const FeatureFlagsStateProbe = () => {
  const { state } = useFeatureFlags()
  return (
    <output data-testid="ff-probe">
      {`${state.source}:${state.isReady ? 'ready' : 'pending'}`}
    </output>
  )
}

describe('ConfigCat feature flags flow', () => {
  afterEach(() => {
    setFeatureFlagsTestLogger(null)
    vi.restoreAllMocks()
    window.localStorage.clear()
  })

  test('falls back to default flags without making network requests when SDK key is missing', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(<App featureFlagsSdkKey="" />, {
      path: '/',
    })

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
    await expect(get(TEST_CONFIGCAT_URL)).not.toHaveBeenRequested()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('fetches ConfigCat config when SDK key is provided and keeps flight mode always enabled', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={false}
      />,
      {
        path: '/',
        network: [
          http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
            HttpResponse.json(createConfigCatPayload()),
          ),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveBeenRequested()
    await expect(get(TEST_CONFIGCAT_URL)).toHaveBeenIntercepted()
    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('degrades safely when ConfigCat responds with HTTP 500', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={false}
      />,
      {
        path: '/',
        network: [
          http.get(
            CONFIGCAT_CDN_URL_PATTERN,
            () => new HttpResponse(null, { status: 500 }),
          ),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(500)
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('waits for ConfigCat readiness before syncing and emits no [1000] console error on cold start', async () => {
    await page.viewport(1280, 800)

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    setFeatureFlagsTestLogger(
      configcat.createConsoleLogger(configcat.LogLevel.Error),
    )

    let releaseConfig!: () => void
    const configGate = new Promise<void>((resolve) => {
      releaseConfig = resolve
    })

    const screen = await mount(
      <FeatureFlagsProvider
        sdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalOverrides={false}
      >
        <FeatureFlagsStateProbe />
      </FeatureFlagsProvider>,
      {
        path: '/',
        network: [
          http.get(CONFIGCAT_CDN_URL_PATTERN, async () => {
            await configGate
            return HttpResponse.json(createConfigCatPayload())
          }),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveBeenRequested()
    await expect
      .element(screen.getByTestId('ff-probe'))
      .toHaveTextContent('configcat:pending')

    releaseConfig()

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)
    await expect
      .element(screen.getByTestId('ff-probe'))
      .toHaveTextContent('configcat:ready')

    const configCat1000Errors = errorSpy.mock.calls.filter((args) =>
      args.some((arg) => String(arg).includes('[1000]')),
    )
    expect(configCat1000Errors).toHaveLength(0)
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })
})
