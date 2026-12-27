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

    await expect
      .element(screen.getByRole('region', { name: 'Mapa de viajes' }))
      .toBeVisible()
    await expect
      .element(screen.getByRole('region', { name: 'Map' }))
      .toBeVisible()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    await expect
      .element(
        screen.getByRole('img', {
          name: firstPhoto.place || firstPhoto.filename,
        }),
      )
      .toBeVisible()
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
      .element(screen.getByRole('region', { name: 'Map' }))
      .toBeVisible()
    expect(requestCount).toBe(1)

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    await expect
      .element(screen.getByRole('button', { name: 'Modo vuelo' }))
      .toBeVisible()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    await expect
      .element(
        screen.getByRole('img', {
          name: firstPhoto.place || firstPhoto.filename,
        }),
      )
      .toBeVisible()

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
    const mapCanvas = screen.getByRole('region', { name: 'Map' })
    await expect.element(mapCanvas).toBeVisible()

    await page.viewport(390, 740)

    document.dispatchEvent(new Event('visibilitychange'))
    window.dispatchEvent(
      new PageTransitionEvent('pageshow', { persisted: true }),
    )

    const initialCanvas = mapCanvas.element()

    const lostEvent = new Event('webglcontextlost', { cancelable: true })
    initialCanvas.dispatchEvent(lostEvent)
    expect(lostEvent.defaultPrevented).toBe(true)

    initialCanvas.dispatchEvent(new Event('webglcontextrestored'))

    await expect.element(mapCanvas).toBeVisible()

    await expect
      .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
      .toBeVisible()

    const firstPhoto = rawMetadata[0]
    expect(firstPhoto).toBeDefined()
    await expect
      .element(
        screen.getByRole('img', {
          name: firstPhoto.place || firstPhoto.filename,
        }),
      )
      .toBeVisible()
    await expect.network().toHaveNoUnhandledRequests({ ignore: ['/images/'] })
  })

  test('does not throw if the explorer unmounts in the same frame as a viewport resize', async () => {
    try {
      await page.viewport(1280, 720)
      const screen = await mount(<App />, { path: '/' })

      await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)
      await expect
        .element(screen.getByRole('region', { name: 'Map' }))
        .toBeVisible()

      const unhandledErrors: unknown[] = []
      const onError = (event: ErrorEvent): void => {
        unhandledErrors.push(event.error ?? event.message)
      }
      window.addEventListener('error', onError)

      try {
        // Leaflet's _onResize runs on rAF #1 and calls invalidateSize(), which fires 'resize'
        // and schedules @maplibre/maplibre-gl-leaflet's uncancellable _transitionEnd rAF #2.
        // Unmounting right after rAF #1 guarantees rAF #2 fires after map.remove().
        const mapContainer = screen
          .getByRole('region', { name: 'Mapa de viajes' })
          .element() as HTMLElement
        mapContainer.style.width = '390px'
        mapContainer.style.height = '844px'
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

  test('does not throw Invalid LatLng when mounted in a viewport smaller than fitBounds padding', async () => {
    const unhandledErrors: unknown[] = []
    const onError = (event: ErrorEvent): void => {
      unhandledErrors.push(event.error ?? event.message)
    }
    window.addEventListener('error', onError)

    try {
      await page.viewport(80, 80)
      const screen = await mount(<App />, { path: '/' })

      await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)
      expect(unhandledErrors).toEqual([])

      await page.viewport(1280, 720)
      await expect
        .element(screen.getByRole('region', { name: 'Mapa de viajes' }))
        .toBeVisible()
      await expect
        .element(screen.getByRole('region', { name: 'Map' }))
        .toBeVisible()
      const firstPhoto = rawMetadata[0]
      expect(firstPhoto).toBeDefined()
      await expect
        .element(
          screen.getByRole('img', {
            name: firstPhoto.place || firstPhoto.filename,
          }),
        )
        .toBeVisible()
      // Verify the deferred initial fit actually framed the furthest west and east pins.
      const westPhoto = rawMetadata.reduce((west, current) =>
        current.lon < west.lon ? current : west,
      )
      const eastPhoto = rawMetadata.reduce((east, current) =>
        current.lon > east.lon ? current : east,
      )
      const westEl = screen.getByRole('img', {
        name: westPhoto.place || westPhoto.filename,
      })
      const eastEl = screen.getByRole('img', {
        name: eastPhoto.place || eastPhoto.filename,
      })
      // Assert horizontal framing (west near left 50px padding, east near right 1230px):
      // without src/main.tsx's Leaflet CSS import, markers stack vertically in flow.
      await expect
        .poll(() => westEl.element().getBoundingClientRect().left)
        .toBeLessThan(120)
      await expect
        .poll(() => eastEl.element().getBoundingClientRect().right)
        .toBeGreaterThan(1160)
      expect(unhandledErrors).toEqual([])
    } finally {
      window.removeEventListener('error', onError)
      await page.viewport(1280, 720)
    }
  })

  test('falls back silently to the parchment map when WebGL2 context creation fails', async () => {
    const unhandledErrors: unknown[] = []
    const onError = (event: ErrorEvent): void => {
      unhandledErrors.push(event.error ?? event.message)
    }
    const onUnhandledRejection = (event: PromiseRejectionEvent): void => {
      unhandledErrors.push(event.reason)
    }
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      contextId: string,
      options?: unknown,
    ) {
      if (contextId === 'webgl2') return null
      return originalGetContext.call(
        this,
        contextId as '2d',
        options as CanvasRenderingContext2DSettings,
      )
    } as typeof HTMLCanvasElement.prototype.getContext

    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onUnhandledRejection)

    try {
      const screen = await mount(<App />, { path: '/' })

      await expect(get(OPENFREEMAP_BASE_STYLE_URL)).toHaveRespondedWith(200)
      await expect
        .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
        .toBeVisible()
      await expect
        .element(screen.getByRole('button', { name: 'Modo vuelo' }))
        .toBeVisible()
      await expect
        .element(screen.getByRole('region', { name: 'Mapa de viajes' }))
        .toBeVisible()
      await expect
        .element(screen.getByRole('region', { name: 'Map' }))
        .not.toBeInTheDocument()

      const firstPhoto = rawMetadata[0]
      expect(firstPhoto).toBeDefined()
      await expect
        .element(
          screen.getByRole('img', {
            name: firstPhoto.place || firstPhoto.filename,
          }),
        )
        .toBeVisible()

      window.dispatchEvent(new Event('online'))
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      )
      await screen.unmount()

      expect(unhandledErrors).toEqual([])
    } finally {
      HTMLCanvasElement.prototype.getContext = originalGetContext
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onUnhandledRejection)
    }
  })

  test('skips loading the OpenFreeMap style when WebGL2RenderingContext is unavailable', async () => {
    const unhandledErrors: unknown[] = []
    const onError = (event: ErrorEvent): void => {
      unhandledErrors.push(event.error ?? event.message)
    }
    const onUnhandledRejection = (event: PromiseRejectionEvent): void => {
      unhandledErrors.push(event.reason)
    }
    const originalDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      'WebGL2RenderingContext',
    )
    Object.defineProperty(globalThis, 'WebGL2RenderingContext', {
      configurable: true,
      writable: true,
      value: undefined,
    })

    let requestCount = 0
    window.addEventListener('error', onError)
    window.addEventListener('unhandledrejection', onUnhandledRejection)

    try {
      const screen = await mount(<App />, {
        path: '/',
        network: [
          http.get(OPENFREEMAP_BASE_STYLE_URL, () => {
            requestCount += 1
            return HttpResponse.json({ version: 8, sources: {}, layers: [] })
          }),
        ],
      })

      await expect
        .element(screen.getByRole('heading', { level: 1, name: 'Jump Around' }))
        .toBeVisible()
      await expect
        .element(screen.getByRole('region', { name: 'Mapa de viajes' }))
        .toBeVisible()
      await expect
        .element(screen.getByRole('region', { name: 'Map' }))
        .not.toBeInTheDocument()

      window.dispatchEvent(new Event('online'))
      window.dispatchEvent(
        new PageTransitionEvent('pageshow', { persisted: true }),
      )
      await new Promise<void>((resolve) => {
        window.setTimeout(resolve, 50)
      })
      await screen.unmount()

      expect(requestCount).toBe(0)
      expect(unhandledErrors).toEqual([])
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(
          globalThis,
          'WebGL2RenderingContext',
          originalDescriptor,
        )
      }
      window.removeEventListener('error', onError)
      window.removeEventListener('unhandledrejection', onUnhandledRejection)
    }
  })
})
