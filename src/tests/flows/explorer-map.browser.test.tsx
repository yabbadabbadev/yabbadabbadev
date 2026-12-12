import { get } from '@yabbadabbadev/pepito'
import { mount } from '@yabbadabbadev/pepito/react'
import { http, HttpResponse } from 'msw'
import { describe, expect, test } from 'vitest'

import { App } from '../../App'
import { OPENFREEMAP_BASE_STYLE_URL } from '../../pages/ExplorerPage/components/Map/vintageMapStyle'
import rawMetadata from '../../photos-metadata.json'

// Pepito's request matchers compare against url.pathname rather than the full cross-origin URL.
const OPENFREEMAP_STYLE_PATH = new URL(OPENFREEMAP_BASE_STYLE_URL).pathname

describe('Explorer map flow', () => {
  test('renders the antique map, brand header without upload link, photo pins, and intercepts the OpenFreeMap style', async () => {
    const screen = await mount(<App />, { path: '/' })

    await expect
      .element(screen.getByRole('heading', { level: 1, name: /Jump Around/ }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('link', { name: /subir/i }))
      .not.toBeInTheDocument()

    await expect(get(OPENFREEMAP_STYLE_PATH)).toHaveBeenRequested()
    await expect(get(OPENFREEMAP_STYLE_PATH)).toHaveBeenIntercepted()
    await expect(get(OPENFREEMAP_STYLE_PATH)).toHaveRespondedWith(200)

    const mapContainer = document.querySelector('.explorer-map-container')
    expect(mapContainer).not.toBeNull()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    const firstPin = document.getElementById(`pin-${firstPhoto.id}`)
    expect(firstPin).not.toBeNull()
  })

  test('remains interactive when the OpenFreeMap style endpoint responds with 503', async () => {
    const screen = await mount(<App />, {
      path: '/',
      network: [
        http.get(
          OPENFREEMAP_BASE_STYLE_URL,
          () => new HttpResponse(null, { status: 503 }),
        ),
      ],
    })

    await expect(get(OPENFREEMAP_STYLE_PATH)).toHaveRespondedWith(503)

    await expect
      .element(screen.getByRole('heading', { level: 1, name: /Jump Around/ }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    expect(document.getElementById(`pin-${firstPhoto.id}`)).not.toBeNull()
  })
})
