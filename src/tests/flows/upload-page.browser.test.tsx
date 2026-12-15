import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test, vi } from 'vitest'

import { App } from '../../App'
import { clickOnBackToExplorer, clickOnSimulatedUpload } from './helpers'

describe('Upload page flow', () => {
  test('renders placeholder at /upload, triggers alert on click, and navigates back to explorer', async () => {
    const alertSpy = vi.spyOn(window, 'alert').mockImplementation(() => {})

    try {
      const screen = await mount(<App />, { path: '/upload' })

      await expect
        .element(
          screen.getByRole('heading', {
            level: 2,
            name: 'Cargar Foto a Vercel',
          }),
        )
        .toBeVisible()

      await clickOnSimulatedUpload()
      expect(alertSpy).toHaveBeenCalledWith('¡Pronto disponible!')

      await clickOnBackToExplorer()

      await expect
        .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
        .toBeVisible()
      expect(window.location.pathname).toBe('/')
    } finally {
      alertSpy.mockRestore()
    }
  })
})
