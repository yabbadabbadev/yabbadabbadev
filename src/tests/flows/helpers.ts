import { expect } from 'vitest'
import { page, userEvent } from 'vitest/browser'

export { withFeatureFlags } from '@/mocks/configcat'

// Flight mode interactions
export const clickOnFlightMode = async (): Promise<void> => {
  await userEvent.click(page.getByRole('button', { name: 'Modo vuelo' }))
}

export const pauseFlightPlayback = async (): Promise<void> => {
  await userEvent.click(page.getByRole('button', { name: 'Pausar película' }))
}

export const resumeFlightPlayback = async (): Promise<void> => {
  await userEvent.click(
    page.getByRole('button', { name: 'Reproducir película' }),
  )
}

export const clickOnNextLeg = async (): Promise<void> => {
  await userEvent.click(page.getByRole('button', { name: 'Siguiente salto' }))
}

export const clickOnPrevLeg = async (): Promise<void> => {
  await userEvent.click(page.getByRole('button', { name: 'Salto anterior' }))
}

export const selectFlightLeg = async (legIndex: number): Promise<void> => {
  await userEvent.fill(
    page.getByRole('slider', { name: 'Seleccionar salto de la ruta' }),
    String(legIndex),
  )
}

export const closeFlightMode = async (): Promise<void> => {
  await userEvent.click(page.getByRole('button', { name: 'Cerrar modo vuelo' }))
}

// Map & Lightbox interactions
export const clickOnPhotoPin = (photoId: string): void => {
  const pin = document.getElementById(`pin-${photoId}`)
  expect(pin).not.toBeNull()
  ;(pin as HTMLElement).click()
}

export const clickOnLightboxHeading = async (title: string): Promise<void> => {
  await userEvent.click(page.getByRole('heading', { level: 2, name: title }))
}

export const hoverOverLightboxHeading = async (): Promise<void> => {
  const dialog = page.getByRole('dialog', { includeHidden: true })
  await userEvent.hover(dialog.getByRole('heading'))
}

export const closeLightbox = async (): Promise<void> => {
  await userEvent.click(page.getByRole('button', { name: 'Cerrar' }))
}

export const pressEscapeToCloseLightbox = async (): Promise<void> => {
  await userEvent.keyboard('{Escape}')
}

export const pressFlightModalPauseKey = (options?: {
  repeat?: boolean
}): void => {
  const dialogEl = document.querySelector('dialog.lightbox-dialog')
  expect(dialogEl).not.toBeNull()
  dialogEl?.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'p',
      repeat: options?.repeat ?? false,
      bubbles: true,
      cancelable: true,
    }),
  )
}

export const holdPenOnLightbox = (pointerId = 7): void => {
  const wrapperEl = document.querySelector('.lightbox-wrapper')
  expect(wrapperEl).not.toBeNull()
  wrapperEl?.dispatchEvent(
    new PointerEvent('pointerdown', {
      pointerId,
      pointerType: 'pen',
      bubbles: true,
      cancelable: true,
    }),
  )
}

export const releasePenOutsideLightbox = (pointerId = 7): void => {
  window.dispatchEvent(
    new PointerEvent('pointerup', {
      pointerId,
      pointerType: 'pen',
      bubbles: true,
      cancelable: true,
    }),
  )
}

// Upload page interactions
export const clickOnSimulatedUpload = async (): Promise<void> => {
  await userEvent.click(
    page.getByRole('button', { name: 'Subir Imagen (Simulado)' }),
  )
}

export const clickOnBackToExplorer = async (): Promise<void> => {
  await userEvent.click(
    page.getByRole('link', { name: /Volver al Explorador/i }),
  )
}
