import { get } from '@yabbadabbadev/pepito'
import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'

import { App } from '@/App'
import { FEATURE_FLAGS } from '@/featureFlags'
import { TEST_CONFIGCAT_SDK_KEY, TEST_CONFIGCAT_URL } from '@/mocks/configcat'
import rawMetadata from '@/photos-metadata.json'
import type { PhotoMetadata } from '@/types'
import { buildChronologicalStops, buildRouteLegs } from '@/utils/routeGeometry'

import {
  clickOnFlightMode,
  clickOnNextLeg,
  clickOnPhotoPin,
  clickOnPrevLeg,
  closeFlightMode,
  closeLightbox,
  holdPenOnLightbox,
  hoverOverLightboxHeading,
  pauseFlightPlayback,
  pressFlightModalPauseKey,
  releasePenOutsideLightbox,
  resumeFlightPlayback,
  selectFlightLeg,
  withFeatureFlags,
} from './helpers'

const photos = rawMetadata as PhotoMetadata[]
const legs = buildRouteLegs(buildChronologicalStops(photos))
const totalLegs = legs.length
const legsWithCloseWaypoints = buildRouteLegs(
  buildChronologicalStops(photos, { deduplicateKm: 0 }),
)
const totalLegsWithCloseWaypoints = legsWithCloseWaypoints.length
const tenerifeShortHop = legs.find(
  (leg) => leg.from.id === 'IMG_5309' && leg.to.id === 'IMG_5383',
)
const sriLankaMicroHop = legsWithCloseWaypoints.find(
  (leg) => leg.from.id === 'IMG_3772' && leg.to.id === 'IMG_3789',
)

describe('Flight mode flow', () => {
  test('opens the flight dock, navigates across legs via buttons and slider, toggles playback, pauses on photo click, and closes cleanly', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(<App />, { path: '/' })

    await clickOnFlightMode()

    // Opening flight mode starts playback automatically at leg 1; pause immediately for deterministic manual checks
    const pauseBtn = screen.getByRole('button', { name: 'Pausar película' })
    await expect.element(pauseBtn).toBeVisible()
    await pauseFlightPlayback()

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
    await clickOnNextLeg()
    await expect
      .element(status.getByText(`2 / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect.element(prevBtn).toBeEnabled()

    await clickOnPrevLeg()
    await expect
      .element(status.getByText(`1 / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect.element(prevBtn).toBeDisabled()

    // Use range slider to jump to the last leg
    const slider = screen.getByRole('slider', {
      name: 'Seleccionar salto de la ruta',
    })
    await expect.element(slider).toBeVisible()
    await selectFlightLeg(totalLegs - 1)
    await expect
      .element(status.getByText(`${totalLegs} / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect.element(nextBtn).toBeDisabled()
    await expect.element(prevBtn).toBeEnabled()

    // Step back from last leg
    await clickOnPrevLeg()
    await expect
      .element(
        status.getByText(`${totalLegs - 1} / ${totalLegs}`, { exact: true }),
      )
      .toBeVisible()

    // Resume playback, then click a photo pin to verify playback pauses and Lightbox opens
    await resumeFlightPlayback()
    await expect.element(pauseBtn).toBeVisible()

    clickOnPhotoPin(photos[0].id)
    await expect.element(screen.getByRole('dialog')).toBeVisible()
    await closeLightbox()
    await expect.element(playBtn).toBeVisible()

    // Closing flight mode returns to the collapsed button
    await closeFlightMode()
    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()
  })

  test('renders the vintage DC-3 plane marker and frames the Tenerife short hop via slider', async () => {
    expect(tenerifeShortHop).toBeDefined()
    if (!tenerifeShortHop) return

    await page.viewport(1280, 800)
    const screen = await mount(<App />, { path: '/' })

    await clickOnFlightMode()
    await pauseFlightPlayback()

    // Verify vintage DC-3 plane marker layers are rendered in the DOM
    await expect
      .poll(() => document.querySelector('.route-plane-stage'))
      .not.toBeNull()
    expect(document.querySelector('.route-plane-shadow')).not.toBeNull()
    expect(document.querySelector('.route-plane-rotator')).not.toBeNull()

    // Jump via slider to the Tenerife short hop (Taganana -> Roque de las bodegas)
    await selectFlightLeg(tenerifeShortHop.index)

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

    await closeFlightMode()
    await expect
      .poll(() => document.querySelector('.route-plane-stage'))
      .toBeNull()
  })

  test('opens Polaroid modal with countdown bar on landing, pauses on hover, and advances on early close', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(<App />, { path: '/' })

    await clickOnFlightMode()

    // Wait for leg 1 landing + arrival delay to auto-open modal
    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()

    const timerBar = screen.getByRole('progressbar', {
      name: 'Tiempo restante antes del siguiente destino',
    })
    await expect.element(timerBar).toBeVisible()

    // Hover over the Polaroid pauses the countdown
    await hoverOverLightboxHeading()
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
    await closeLightbox()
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
    const screen = await mount(<App />, { path: '/' })

    await clickOnFlightMode()

    // Jump directly to the last leg while playing
    await selectFlightLeg(totalLegs - 1)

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
    const screen = await mount(<App />, { path: '/' })

    await clickOnFlightMode()
    clickOnPhotoPin(photos[0].id)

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
    const screen = await mount(<App />, { path: '/' })

    await clickOnFlightMode()

    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()

    const isTimerPaused = (): boolean =>
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.classList.contains('is-paused') ?? false

    // First non-repeated press of "p" pauses the countdown
    pressFlightModalPauseKey({ repeat: false })
    await expect.poll(isTimerPaused).toBe(true)

    // Repeated keydown while holding "p" keeps the countdown paused
    pressFlightModalPauseKey({ repeat: true })
    await expect.poll(isTimerPaused).toBe(true)

    // Second non-repeated press of "p" resumes the countdown
    pressFlightModalPauseKey({ repeat: false })
    await expect.poll(isTimerPaused).toBe(false)
  }, 20000)

  test('releases pen pointer pause when pointerup fires on window outside the Polaroid frame', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(<App />, { path: '/' })

    await clickOnFlightMode()

    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()

    const isTimerPaused = (): boolean =>
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.classList.contains('is-paused') ?? false

    // Pen pointerdown inside wrapper pauses the countdown
    holdPenOnLightbox(7)
    await expect.poll(isTimerPaused).toBe(true)

    const pausedValue = Number(
      document
        .querySelector('[data-testid="flight-modal-timer"]')
        ?.getAttribute('aria-valuenow'),
    )

    // Releasing the pen outside the frame (on window) clears the pause and resumes countdown
    releasePenOutsideLightbox(7)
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

  test('focuses the initial stop, opens IMG_2298 modal first, and advances to leg 1 when feature flag is enabled', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(
      <App featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY} />,
      {
        path: '/',
        network: withFeatureFlags([
          FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED,
        ]),
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)

    await clickOnFlightMode()

    const status = screen.getByRole('status')
    await expect
      .element(
        status.getByText(`0 / ${totalLegsWithCloseWaypoints}`, { exact: true }),
      )
      .toBeVisible()
    await expect.element(status.getByText(/\(Inicio\)$/)).toBeVisible()

    const prevBtn = screen.getByRole('button', { name: 'Salto anterior' })
    const nextBtn = screen.getByRole('button', { name: 'Siguiente salto' })
    await expect.element(prevBtn).toBeDisabled()
    await expect.element(nextBtn).toBeEnabled()

    // Initial stop focus (~900ms) + arrival delay (500ms) auto-opens IMG_2298 (Extremadura)
    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 5000 }).toBeVisible()

    const modalImage = dialog.getByRole('img', { name: 'Extremadura' })
    await expect.element(modalImage).toBeVisible()
    await expect
      .element(modalImage)
      .toHaveAttribute('src', '/images/display/IMG_2298.jpeg')
    await expect
      .element(dialog.getByRole('heading', { level: 2, name: 'Extremadura' }))
      .toBeVisible()
    await expect
      .element(dialog.getByText('Malpartida de Plasencia', { exact: true }))
      .toBeVisible()
    await expect
      .element(
        screen.getByRole('progressbar', {
          name: 'Tiempo restante antes del siguiente destino',
        }),
      )
      .toBeVisible()

    // Closing the initial modal advances directly to leg 1 / 16 while keeping playback active
    await closeLightbox()
    await expect.element(dialog).not.toBeVisible()
    await expect
      .element(
        status.getByText(`1 / ${totalLegsWithCloseWaypoints}`, { exact: true }),
      )
      .toBeVisible()
    await expect
      .element(screen.getByRole('button', { name: 'Pausar película' }))
      .toBeVisible()

    await closeFlightMode()
  }, 20000)

  test('includes close waypoints and flies the Sri Lanka micro-hop with agile timing when feature flag is enabled', async () => {
    expect(totalLegs).toBe(15)
    expect(totalLegsWithCloseWaypoints).toBe(16)
    expect(sriLankaMicroHop).toBeDefined()
    if (!sriLankaMicroHop) return

    await page.viewport(1280, 800)
    const screen = await mount(
      <App featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY} />,
      {
        path: '/',
        network: withFeatureFlags([
          FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED,
        ]),
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)

    await clickOnFlightMode()

    const status = screen.getByRole('status')
    await expect
      .element(
        status.getByText(`0 / ${totalLegsWithCloseWaypoints}`, { exact: true }),
      )
      .toBeVisible()

    // Select the Sri Lanka micro-hop (IMG_3772 -> IMG_3789, ~0.53 km) while playing
    const startMs = performance.now()
    await selectFlightLeg(sriLankaMicroHop.index)

    await expect
      .element(
        status.getByText(
          `${sriLankaMicroHop.index + 1} / ${totalLegsWithCloseWaypoints}`,
          { exact: true },
        ),
      )
      .toBeVisible()
    await expect
      .element(status.getByText(sriLankaMicroHop.label, { exact: true }))
      .toBeVisible()

    // Micro-hop completes agilely (< 2s flight + 500ms arrival delay, well under a 3.5s+ standard leg)
    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 3500 }).toBeVisible()
    const elapsedMs = performance.now() - startMs
    expect(elapsedMs).toBeLessThan(3200)

    // Arrival modal shows IMG_3789 (Sri Lanka — Lion's Rock)
    const modalImage = dialog.getByRole('img', { name: 'Sri Lanka' })
    await expect.element(modalImage).toBeVisible()
    await expect
      .element(modalImage)
      .toHaveAttribute('src', '/images/display/IMG_3789.jpeg')
    await expect
      .element(dialog.getByRole('heading', { level: 2, name: 'Sri Lanka' }))
      .toBeVisible()
    await expect
      .element(dialog.getByText("Lion's Rock", { exact: true }))
      .toBeVisible()

    await closeLightbox()
    await closeFlightMode()
  }, 20000)
})

// @ephemeral-ff: FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED
describe('[FF: FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED] legacy behavior when disabled', () => {
  test('keeps legacy 15-leg deduplicated route without IMG_3789 when feature flag is disabled', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(
      <App featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY} />,
      {
        path: '/',
        network: withFeatureFlags([]),
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)

    await clickOnFlightMode()
    await pauseFlightPlayback()

    const status = screen.getByRole('status')
    await expect
      .element(status.getByText(`1 / ${totalLegs}`, { exact: true }))
      .toBeVisible()
    await expect
      .element(status.getByText(legs[0].label, { exact: true }))
      .toBeVisible()

    const slider = screen.getByRole('slider', {
      name: 'Seleccionar salto de la ruta',
    })
    await expect.element(slider).toHaveAttribute('max', String(totalLegs - 1))

    // Jumping to the Sri Lanka leg in legacy mode goes directly from IMG_3772 to Kandy (IMG_3909), skipping IMG_3789
    const legacySriLankaIndex = legs.findIndex(
      (leg) => leg.from.id === 'IMG_3772',
    )
    expect(legacySriLankaIndex).toBeGreaterThanOrEqual(0)
    expect(legs[legacySriLankaIndex]?.to.id).not.toBe('IMG_3789')

    await selectFlightLeg(legacySriLankaIndex)
    await expect
      .element(
        status.getByText(legs[legacySriLankaIndex].label, { exact: true }),
      )
      .toBeVisible()

    await closeFlightMode()
  })

  test('starts directly at leg 1 / 15 without opening initial stop modal when feature flag is disabled', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(
      <App featureFlagsSdkKey={TEST_CONFIGCAT_SDK_KEY} />,
      {
        path: '/',
        network: withFeatureFlags([]),
      },
    )

    await expect(get(TEST_CONFIGCAT_URL)).toHaveRespondedWith(200)

    await clickOnFlightMode()

    const status = screen.getByRole('status')
    await expect
      .element(status.getByText(`1 / ${totalLegs}`, { exact: true }))
      .toBeVisible()

    // First auto-opened modal is leg 1 destination (Suiza / IMG_5583), not initial stop IMG_2298
    const dialog = screen.getByRole('dialog', { includeHidden: true })
    await expect.element(dialog, { timeout: 10000 }).toBeVisible()
    await expect
      .element(
        dialog.getByRole('heading', { level: 2, name: legs[0].to.label }),
      )
      .toBeVisible()

    await closeLightbox()
    await closeFlightMode()
  }, 20000)
})
