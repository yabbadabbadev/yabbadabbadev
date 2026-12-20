import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'

import { version } from '../../../package.json'
import { App } from '../../App'
import { clickOnBackToExplorer, clickOnPhotoPin } from './helpers'

const EXPECTED_LABEL = `v${version}`

describe('Version badge flow', () => {
  test('renders non-interactive version badge in top-right corner on explorer and stays under Lightbox dialog', async () => {
    await page.viewport(1280, 720)
    const screen = await mount(<App />)

    const badge = screen.getByText(EXPECTED_LABEL, { exact: true })
    await expect.element(badge).toBeVisible()
    expect(badge.element().textContent).not.toContain('+')
    expect(getComputedStyle(badge.element()).pointerEvents).toBe('none')

    const header = screen.getByRole('heading', {
      level: 1,
      name: 'Jump Around',
    })
    const headerRect = header.element().getBoundingClientRect()
    const badgeRect = badge.element().getBoundingClientRect()
    expect(badgeRect.right).toBeLessThanOrEqual(window.innerWidth)
    expect(badgeRect.top).toBeGreaterThanOrEqual(0)
    expect(badgeRect.left).toBeGreaterThan(headerRect.right)

    clickOnPhotoPin('IMG_0919')
    const dialog = screen.getByRole('dialog')
    await expect.element(dialog).toBeVisible()
    expect(dialog.element().matches(':modal')).toBe(true)
    expect(Number(getComputedStyle(badge.element()).zIndex)).toBeLessThan(1000)
  })

  test('does not overlap header logo on mobile viewport (390x844)', async () => {
    try {
      await page.viewport(390, 844)
      const screen = await mount(<App />)

      const badge = screen.getByText(EXPECTED_LABEL, { exact: true })
      const header = screen.getByRole('heading', {
        level: 1,
        name: 'Jump Around',
      })
      await expect.element(badge).toBeVisible()
      await expect.element(header).toBeVisible()

      const headerRect = header.element().getBoundingClientRect()
      const badgeRect = badge.element().getBoundingClientRect()
      expect(badgeRect.right).toBeLessThanOrEqual(window.innerWidth)
      expect(badgeRect.top).toBeGreaterThanOrEqual(0)
      expect(badgeRect.left).toBeGreaterThan(headerRect.right)
    } finally {
      await page.viewport(1280, 720)
    }
  })

  test('renders the same version badge on /upload and when navigating back to /', async () => {
    const screen = await mount(<App />, { path: '/upload' })

    await expect
      .element(screen.getByText(EXPECTED_LABEL, { exact: true }))
      .toBeVisible()

    await clickOnBackToExplorer()

    await expect
      .element(screen.getByText(EXPECTED_LABEL, { exact: true }))
      .toBeVisible()
  })
})
