import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'
import { page, userEvent } from 'vitest/browser'

import { App } from '../../App'
import rawMetadata from '../../photos-metadata.json'
import type { PhotoMetadata } from '../../types'

const photos = rawMetadata as PhotoMetadata[]
const annotatedPhoto =
  photos.find((p) => Boolean(p.place && p.comment)) ?? photos[0]

const formatExpectedDate = (dateStr: string): string => {
  const d = new Date(dateStr)
  return d.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

describe('Photo lightbox flow', () => {
  test('opens a native Polaroid dialog when clicking a map pin and closes via button or Escape', async () => {
    await page.viewport(1280, 800)
    const screen = await mount(<App />, { path: '/' })

    await expect
      .element(screen.getByRole('heading', { level: 1, name: /Jump Around/ }))
      .toBeVisible()

    const pin = document.getElementById(`pin-${annotatedPhoto.id}`)
    expect(pin).not.toBeNull()
    ;(pin as HTMLElement).click()

    const expectedTitle = annotatedPhoto.place || annotatedPhoto.filename
    const dialog = screen.getByRole('dialog', { name: expectedTitle })
    await expect.element(dialog).toBeVisible()
    await expect.element(dialog).toHaveAttribute('closedby', 'any')

    await expect
      .element(screen.getByRole('heading', { level: 2, name: expectedTitle }))
      .toBeVisible()

    const lightboxImg = dialog.getByRole('img', { name: expectedTitle })
    await expect.element(lightboxImg).toHaveAttribute('fetchpriority', 'high')

    if (annotatedPhoto.comment) {
      await expect
        .element(screen.getByText(annotatedPhoto.comment))
        .toBeVisible()
    }

    await expect
      .element(
        screen.getByText(
          `Capturada el ${formatExpectedDate(annotatedPhoto.date)}`,
        ),
      )
      .toBeVisible()

    await expect
      .element(screen.getByText(annotatedPhoto.lat.toFixed(6)))
      .toBeVisible()
    await expect
      .element(screen.getByText(annotatedPhoto.lon.toFixed(6)))
      .toBeVisible()

    const mapsLink = screen.getByRole('link', { name: 'Ver en Google Maps' })
    await expect.element(mapsLink).toBeVisible()
    await expect
      .element(mapsLink)
      .toHaveAttribute(
        'href',
        `https://www.google.com/maps/search/?api=1&query=${annotatedPhoto.lat},${annotatedPhoto.lon}`,
      )

    // Clicking inside the Polaroid heading must not dismiss the modal
    await userEvent.click(
      screen.getByRole('heading', { level: 2, name: expectedTitle }),
    )
    await expect.element(dialog).toBeVisible()

    // Clicking the close button dismisses the dialog
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await expect.element(dialog).not.toBeInTheDocument()

    // Re-opening and pressing Escape dismisses the native dialog
    ;(pin as HTMLElement).click()
    await expect.element(dialog).toBeVisible()
    await userEvent.keyboard('{Escape}')
    await expect.element(dialog).not.toBeInTheDocument()
  })
})
