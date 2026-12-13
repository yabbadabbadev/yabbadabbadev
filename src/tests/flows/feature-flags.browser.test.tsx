import { get } from '@yabbadabbadev/pepito'
import { mount } from '@yabbadabbadev/pepito/react'
import { http, HttpResponse } from 'msw'
import { afterEach, describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'

import { App } from '../../App'
import { FEATURE_FLAGS } from '../../featureFlags'
import {
  CONFIGCAT_CDN_URL_PATTERN,
  TEST_CONFIGCAT_SDK_KEY,
  TEST_CONFIGCAT_URL,
  createConfigCatPayload,
} from '../../mocks/configcat'

describe('ConfigCat feature flags flow', () => {
  afterEach(() => {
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

  test('hides flight mode controls when ConfigCat returns flightModeEnabled=false', async () => {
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
            HttpResponse.json(
              createConfigCatPayload({
                [FEATURE_FLAGS.FLIGHT_MODE_ENABLED]: false,
              }),
            ),
          ),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveBeenRequested()
    await expect(get(TEST_CONFIGCAT_URL)).toHaveBeenIntercepted()
    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .not.toBeInTheDocument()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('shows flight mode controls when ConfigCat returns flightModeEnabled=true', async () => {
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
            HttpResponse.json(
              createConfigCatPayload({
                [FEATURE_FLAGS.FLIGHT_MODE_ENABLED]: true,
              }),
            ),
          ),
        ],
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('degrades safely to default (visible) when ConfigCat responds with HTTP 500', async () => {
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

  test('applies local dev query override over remote ConfigCat flag (LocalOverRemote)', async () => {
    await page.viewport(1280, 800)

    const screen = await mount(
      <App
        featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY}
        enableLocalFlagOverrides={true}
      />,
      {
        path: `/?ff_${FEATURE_FLAGS.FLIGHT_MODE_ENABLED}=false`,
        network: [
          http.get(CONFIGCAT_CDN_URL_PATTERN, () =>
            HttpResponse.json(
              createConfigCatPayload({
                [FEATURE_FLAGS.FLIGHT_MODE_ENABLED]: true,
              }),
            ),
          ),
        ],
      },
    )

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .not.toBeInTheDocument()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })
})
