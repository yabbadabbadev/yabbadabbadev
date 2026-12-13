import { mount } from '@yabbadabbadev/pepito/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { App } from '../../App'
import { FEATURE_FLAGS } from '../../featureFlags'
import {
  CONFIGCAT_CDN_URL_PATTERN,
  TEST_CONFIGCAT_SDK_KEY,
  createConfigCatPayload,
} from '../../mocks/configcat'
import rawMetadata from '../../photos-metadata.json'
import type { PhotoMetadata } from '../../types'
import {
  buildChronologicalStops,
  buildRouteLegs,
} from '../../utils/routeGeometry'

const photos = rawMetadata as PhotoMetadata[]
const legs = buildRouteLegs(buildChronologicalStops(photos))
const totalLegs = legs.length
const tenerifeShortHop = legs.find(
  (leg) => leg.from.id === 'IMG_5309' && leg.to.id === 'IMG_5383',
)

describe('Flight mode flow', () => {
  test('opens the flight dock, navigates across legs via buttons and slider, toggles playback, pauses on photo click, and closes cleanly', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(<App />, { path: '/' })

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

    // Opening flight mode starts playback automatically at leg 1; pause immediately for deterministic manual checks
    const pauseBtn = screen.getByRole('button', { name: 'Pausar película' })
    await expect.element(pauseBtn).toBeVisible()
    await userEvent.click(pauseBtn)

    const playBtn = screen.getByRole('button', { name: 'Reproducir película' })
    await expect.element(playBtn).toBeVisible()

    const status = screen.getByRole('status')
    await expect.element(status).toBeVisible()
    await expect
      .element(status.getByText(`1 / ${totalLegs}`, { exact: true }))
      .toBeVisible()

    const prevBtn = screen.getByRole('button', { name: 'Salto anterior' })
    const nextBtn = screen.getByRole('button', { name: 'Siguiente salto' })
    await expect.element(prevBtn).toBeDisabled()
    await expect.element(nextBtn).toBeEnabled()

    // Step forward and back
    await userEvent.click(nextBtn)
    await expect
      .element(status.getByText(`2 / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect.element(prevBtn).toBeEnabled()

    await userEvent.click(prevBtn)
    await expect
      .element(status.getByText(`1 / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect.element(prevBtn).toBeDisabled()

    // Use range slider to jump to the last leg
    const slider = screen.getByRole('slider', {
      name: 'Seleccionar salto de la ruta',
    })
    await expect.element(slider).toBeVisible()
    await userEvent.fill(slider, String(totalLegs - 1))
    await expect
      .element(status.getByText(`${totalLegs} / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect.element(nextBtn).toBeDisabled()
    await expect.element(prevBtn).toBeEnabled()

    // Step back from last leg
    await userEvent.click(prevBtn)
    await expect
      .element(
        status.getByText(`${totalLegs - 1} / ${totalLegs}`, { exact: true }),
      )
      .toBeVisible()

    // Resume playback, then click a photo pin to verify playback pauses and Lightbox opens
    await userEvent.click(playBtn)
    await expect.element(pauseBtn).toBeVisible()

    const firstPin = document.getElementById(`pin-${photos[0].id}`)
    expect(firstPin).not.toBeNull()
    ;(firstPin as HTMLElement).click()
    await expect.element(screen.getByRole('dialog')).toBeVisible()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await expect.element(playBtn).toBeVisible()

    // Closing flight mode returns to the collapsed button
    await userEvent.click(
      screen.getByRole('button', { name: 'Cerrar modo vuelo' }),
    )
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
  })

  test('renders the vintage DC-3 plane marker and frames the Tenerife short hop via slider', async () => {
    expect(tenerifeShortHop).toBeDefined()
    if (!tenerifeShortHop) return

    await page.viewport(1280, 800)
    const screen = await mount(<App />, { path: '/' })

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))
    await userEvent.click(
      screen.getByRole('button', { name: 'Pausar película' }),
    )

    // Verify vintage DC-3 plane marker layers are rendered in the DOM
    await expect
      .poll(() => document.querySelector('.route-plane-stage'))
      .not.toBeNull()
    expect(document.querySelector('.route-plane-shadow')).not.toBeNull()
    expect(document.querySelector('.route-plane-rotator')).not.toBeNull()

    // Jump via slider to the Tenerife short hop (Taganana -> Roque de las bodegas)
    const slider = screen.getByRole('slider', {
      name: 'Seleccionar salto de la ruta',
    })
    await userEvent.fill(slider, String(tenerifeShortHop.index))

    const status = screen.getByRole('status')
    await expect
      .element(
        status.getByText(`${tenerifeShortHop.index + 1} / ${totalLegs}`, {
          exact: true,
        }),
      )
      .toBeVisible()
    await expect
      .element(status.getByText(tenerifeShortHop.label, { exact: true }))
      .toBeVisible()

    // Plane marker and both Tenerife pins remain present in the DOM
    await expect
      .poll(() => document.querySelector('.route-plane-stage'))
      .not.toBeNull()
    expect(
      document.getElementById(`pin-${tenerifeShortHop.from.id}`),
    ).not.toBeNull()
    expect(
      document.getElementById(`pin-${tenerifeShortHop.to.id}`),
    ).not.toBeNull()

    await userEvent.click(
      screen.getByRole('button', { name: 'Cerrar modo vuelo' }),
    )
    await expect
      .poll(() => document.querySelector('.route-plane-stage'))
      .toBeNull()
  })

  test('opens Polaroid modal with countdown bar on landing when flag is enabled, pauses on hover, and advances on early close', async () => {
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
                [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
              }),
            ),
          ),
        ],
      },
    )

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

    // Wait for leg 1 landing + arrival delay to auto-open modal
    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()

    const timerBar = screen.getByRole('progressbar', {
      name: 'Tiempo restante antes del siguiente destino',
    })
    await expect.element(timerBar).toBeVisible()

    // Hover over the Polaroid pauses the countdown
    await userEvent.hover(dialog.getByRole('heading'))
    await expect
      .poll(() =>
        document
          .querySelector('[data-testid="flight-modal-timer"]')
          ?.classList.contains('is-paused'),
      )
      .toBe(true)

    const pausedValue = Number(
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.getAttribute('aria-valuenow'),
    )
    await new Promise((resolve) => window.setTimeout(resolve, 350))
    const stillPausedValue = Number(
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.getAttribute('aria-valuenow'),
    )
    expect(Math.abs(stillPausedValue - pausedValue)).toBeLessThanOrEqual(2)

    // Closing early skips immediately to leg 2 while keeping playback active
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await expect.element(dialog).not.toBeVisible()

    const status = screen.getByRole('status')
    await expect
      .element(status.getByText(`2 / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect
      .element(screen.getByRole('button', { name: 'Pausar película' }))
      .toBeVisible()
  }, 20000)

  test('auto-closes modal when countdown finishes and stops playback on the last leg', async () => {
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
                [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
              }),
            ),
          ),
        ],
      },
    )

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

    // Jump directly to the last leg while playing
    const slider = screen.getByRole('slider', {
      name: 'Seleccionar salto de la ruta',
    })
    await userEvent.fill(slider, String(totalLegs - 1))

    // Wait for landing + modal auto-open
    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()

    // Let the 5s countdown finish naturally -> modal closes and playback stops
    await expect.element(dialog, { timeout: 8000 }).not.toBeVisible()
    await expect
      .element(screen.getByRole('button', { name: 'Reproducir película' }))
      .toBeVisible()
  }, 25000)

  test('does not show countdown bar when opening a pin manually during flight mode', async () => {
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
                [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
              }),
            ),
          ),
        ],
      },
    )

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))
    const firstPin = document.getElementById(`pin-${photos[0].id}`)
    expect(firstPin).not.toBeNull()
    ;(firstPin as HTMLElement).click()

    await expect.element(screen.getByRole('dialog')).toBeVisible()
    await expect
      .element(screen.getByRole('button', { name: 'Reproducir película' }))
      .toBeVisible()
    await expect
      .element(
        screen.getByRole('progressbar', {
          name: 'Tiempo restante antes del siguiente destino',
        }),
      )
      .not.toBeInTheDocument()
  })

  test('ignores repeated keydown events when toggling countdown pause with p', async () => {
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
                [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
              }),
            ),
          ),
        ],
      },
    )

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()

    const dialogEl = document.querySelector('dialog.lightbox-dialog')
    expect(dialogEl).not.toBeNull()

    const isTimerPaused = (): boolean =>
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.classList.contains('is-paused') ?? false

    // First non-repeated press of "p" pauses the countdown
    dialogEl?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'p',
        repeat: false,
        bubbles: true,
        cancelable: true,
      }),
    )
    await expect.poll(isTimerPaused).toBe(true)

    // Repeated keydown while holding "p" keeps the countdown paused
    dialogEl?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'p',
        repeat: true,
        bubbles: true,
        cancelable: true,
      }),
    )
    await expect.poll(isTimerPaused).toBe(true)

    // Second non-repeated press of "p" resumes the countdown
    dialogEl?.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'p',
        repeat: false,
        bubbles: true,
        cancelable: true,
      }),
    )
    await expect.poll(isTimerPaused).toBe(false)
  }, 20000)

  test('releases pen pointer pause when pointerup fires on window outside the Polaroid frame', async () => {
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
                [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: true,
              }),
            ),
          ),
        ],
      },
    )

    await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()

    const wrapperEl = document.querySelector('.lightbox-wrapper')
    expect(wrapperEl).not.toBeNull()

    const isTimerPaused = (): boolean =>
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.classList.contains('is-paused') ?? false

    // Pen pointerdown inside wrapper pauses the countdown
    wrapperEl?.dispatchEvent(
      new PointerEvent('pointerdown', {
        pointerId: 7,
        pointerType: 'pen',
        bubbles: true,
        cancelable: true,
      }),
    )
    await expect.poll(isTimerPaused).toBe(true)

    const pausedValue = Number(
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.getAttribute('aria-valuenow'),
    )

    // Releasing the pen outside the frame (on window) clears the pause and resumes countdown
    window.dispatchEvent(
      new PointerEvent('pointerup', {
        pointerId: 7,
        pointerType: 'pen',
        bubbles: true,
        cancelable: true,
      }),
    )
    await expect.poll(isTimerPaused).toBe(false)
    await expect
      .poll(() =>
        Number(
          document
            .querySelector('[data-testid="flight-modal-timer"]')
            ?.getAttribute('aria-valuenow'),
        ),
      )
      .toBeLessThan(pausedValue)
  }, 20000)

  // @ephemeral-ff: flightModeAutoModalEnabled
  describe('[FF: flightModeAutoModalEnabled] flag disabled', () => {
    test('does not open Polaroid modal on landing and advances normally when flag is disabled', async () => {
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
                  [FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED]: false,
                }),
              ),
            ),
          ],
        },
      )

      await userEvent.click(screen.getByRole('button', { name: 'Modo vuelo' }))

      const status = screen.getByRole('status')
      await expect
        .element(status.getByText(`2 / ${totalLegs}`, { exact: true }), {
          timeout: 12000,
        })
        .toBeVisible()
      await expect
        .element(screen.getByRole('dialog', { includeHidden: true }))
        .not.toBeVisible()
    }, 20000)
  })
})
