import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { App } from '../../App'
import rawMetadata from '../../photos-metadata.json'
import type { PhotoMetadata } from '../../types'
import {
  buildChronologicalStops,
  buildRouteLegs,
} from '../../utils/routeGeometry'

const photos = rawMetadata as PhotoMetadata[]
const totalLegs = buildRouteLegs(buildChronologicalStops(photos)).length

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
})
