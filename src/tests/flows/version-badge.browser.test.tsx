import { mount } from '@yabbadabbadev/pepito/react'
import { describe, expect, test } from 'vitest'

import { version } from '../../../package.json'
import { App } from '../../App'
import { clickOnBackToExplorer, clickOnPhotoPin } from './helpers'

const EXPECTED_LABEL = `v${version}`
const EXPECTED_TITLE = `Versión ${EXPECTED_LABEL}`

describe('Version badge flow', () => {
  test('renders non-interactive version badge in top-right corner on explorer and stays under Lightbox dialog', async () => {
    const screen = await mount(<App />)

    const badge = screen.getByText(EXPECTED_LABEL, { exact: true })
    await expect.element(badge).toBeVisible()
    await expect.element(badge).toHaveAttribute('title', EXPECTED_TITLE)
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
    expect(Number(getComputedStyle(badge.element()).zIndex)).toBeLessThan(1000)
  })

  test('renders the same version badge on /upload and when navigating back to /', async () => {
    const screen = await mount(<App />, { path: '/upload' })

    const uploadBadge = screen.getByText(EXPECTED_LABEL, { exact: true })
    await expect.element(uploadBadge).toBeVisible()
    await expect.element(uploadBadge).toHaveAttribute('title', EXPECTED_TITLE)

    await clickOnBackToExplorer()

    const explorerBadge = screen.getByText(EXPECTED_LABEL, { exact: true })
    await expect.element(explorerBadge).toBeVisible()
    expect(document.querySelectorAll('.version-badge')).toHaveLength(1)
  })
})
