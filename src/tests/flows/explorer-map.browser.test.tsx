import { get } from '@yabbadabbadev/pepito'
import { mount } from '@yabbadabbadev/pepito/react'
import { delay, http, HttpResponse } from 'msw'
import { describe, expect, test } from 'vitest'
import { page } from 'vitest/browser'

import { App } from '@/App'
import {
  isVintageFallbackStyle,
  loadVintageMapStyle,
  OPENFREEMAP_BASE_STYLE_URL,
} from '@/pages/ExplorerPage/components/Map/vintageMapStyle'
import rawMetadata from '@/photos-metadata.json'

describe('Explorer map flow', () => {
  test('renders the antique map, brand header without upload link, photo pins, and intercepts the OpenFreeMap style', async () => {
    const screen = await mount(<App />, { path: '/' })

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('link', { name: /subir/i }))
      .not.toBeInTheDocument()

    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveBeenRequested()
    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveBeenIntercepted()
    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })

    const mapContainer = document.querySelector('.explorer-map-container')
    expect(mapContainer).not.toBeNull()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    const firstPin = document.getElementById(`pin-${firstPhoto.id}`)
    expect(firstPin).not.toBeNull()
    const firstPinImg = firstPin?.querySelector('img')
    expect(firstPinImg?.getAttribute('alt')).toBe(
      firstPhoto.place || firstPhoto.filename,
    )
  })

  test('uses inline fallback on 503 without extra MapLibre retries and recovers when back online', async () => {
    let requestCount = 0

    const screen = await mount(<App />, {
      path: '/',
      network: [
        http.get(OPENFREEMAP_BASE_STYLE_URL, () => {
          requestCount += 1
          if (requestCount === 1) {
            return new HttpResponse(null, { status: 503 })
          }
          return HttpResponse.json({
            version: 8,
            sources: {},
            layers: [
              {
                id: 'background',
                type: 'background',
                paint: { 'background-color': '#f8f4f0' },
              },
            ],
          })
        }),
      ],
    })

    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(503)
    await expect
      .poll(() => document.querySelector('.explorer-map-container canvas'))
      .not.toBeNull()
    expect(requestCount).toBe(1)

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    expect(document.getElementById(`pin-${firstPhoto.id}`)).not.toBeNull()

    window.dispatchEvent(new Event('online'))

    await expect.poll(() => requestCount).toBe(2)
    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('falls back to inline parchment style when OpenFreeMap style request times out', async () => {
    await mount(<App />, {
      path: '/',
      network: [
        http.get(OPENFREEMAP_BASE_STYLE_URL, async () => {
          await delay(500)
          return HttpResponse.json({ version: 8, sources: {}, layers: [] })
        }),
      ],
    })

    const style = await loadVintageMapStyle({ timeoutMs: 25 })
    expect(isVintageFallbackStyle(style)).toBe(true)
  })

  test('remains visible and interactive across iOS viewport resize, visibilitychange, pageshow, and WebGL context loss', async () => {
    await page.viewport(390, 844)

    const screen = await mount(<App />, { path: '/' })

    await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)
    await expect
      .poll(() => document.querySelector('.explorer-map-container canvas'))
      .not.toBeNull()

    await page.viewport(390, 740)

    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    )

    const initialCanvas = document.querySelector<HTMLCanvasElement>(
      '.explorer-map-container canvas',
    )
    expect(initialCanvas).not.toBeNull()

    const lostEvent = new Event('webglcontextlost', { cancelable: true })
    initialCanvas?.dispatchEvent(lostEvent)
    expect(lostEvent.defaultPrevented).toBe(true)

    initialCanvas?.dispatchEvent(new Event('webglcontextrestored'))

    await expect
      .poll(() => document.querySelector('.explorer-map-container canvas'))
      .not.toBeNull()

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    expect(document.getElementById(`pin-${firstPhoto.id}`)).not.toBeNull()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('does not throw if the explorer unmounts in the same frame as a viewport resize', async () => {
    try {
      await page.viewport(1280, 720)
      const screen = await mount(<App />, { path: '/' })

      await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)
      await expect
        .poll(() => document.querySelector('.explorer-map-container canvas'))
        .not.toBeNull()

      const unhandledErrors: unknown[] = []
      const onError = (event: ErrorEvent): void => {
        unhandledErrors.push(event.error ?? event.message)
      }
      window.addEventListener('error', onError)

      try {
        // Leaflet's _onResize runs on rAF #1 and calls invalidateSize(), which fires 'resize'
        // and schedules @maplibre/maplibre-gl-leaflet's uncancellable _transitionEnd rAF #2.
        // Unmounting right after rAF #1 guarantees rAF #2 fires after map.remove().
        const mapContainer = document.querySelector<HTMLElement>(
          '.explorer-map-container',
        )
        expect(mapContainer).not.toBeNull()
        if (mapContainer) {
          mapContainer.style.width = '390px'
          mapContainer.style.height = '844px'
        }
        window.dispatchEvent(new Event('resize'))
        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => resolve())
        })
        await screen.unmount()

        await new Promise<void>((resolve) => {
          requestAnimationFrame(() => {
            requestAnimationFrame(() => resolve())
          })
        })

        expect(unhandledErrors).toEqual([])
      } finally {
        window.removeEventListener('error', onError)
      }
    } finally {
      await page.viewport(1280, 720)
    }
  })
})
