import { act, render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { FC } from 'react'
import type { PhotoMetadata } from '../../types'
import type { ExplorerContextValue, RouteStatus } from '../ExplorerPage/components/ExplorerProvider/types'
import { useRouteAnimation } from '../../hooks/useRouteAnimation'

const {
  mockLayerGroupRemove,
  mockLayerGroupAddTo,
  mockPolylineSetLatLngs,
  mockPolylineAddTo,
  mockCircleMarkerAddTo,
  mockMarkerSetLatLng,
  mockMarkerAddTo,
  mockMarkerRemove,
  mockMarkerGetElement,
  mockDivIcon,
  mockLatLngBounds,
  mockFitBounds,
} = vi.hoisted(() => ({
  mockLayerGroupRemove: vi.fn(),
  mockLayerGroupAddTo: vi.fn(),
  mockPolylineSetLatLngs: vi.fn(),
  mockPolylineAddTo: vi.fn(),
  mockCircleMarkerAddTo: vi.fn(),
  mockMarkerSetLatLng: vi.fn(),
  mockMarkerAddTo: vi.fn(),
  mockMarkerRemove: vi.fn(),
  mockMarkerGetElement: vi.fn().mockReturnValue(null),
  mockDivIcon: vi.fn((opts: unknown) => opts),
  mockLatLngBounds: vi.fn((points: unknown) => ({ points })),
  mockFitBounds: vi.fn(),
}))

vi.mock('leaflet', () => {
  const layerGroupInstance = {
    addTo: mockLayerGroupAddTo,
    remove: mockLayerGroupRemove,
  }
  mockLayerGroupAddTo.mockReturnValue(layerGroupInstance)

  const polylineInstance = {
    addTo: mockPolylineAddTo,
    setLatLngs: mockPolylineSetLatLngs,
  }
  mockPolylineAddTo.mockReturnValue(polylineInstance)

  const circleMarkerInstance = {
    addTo: mockCircleMarkerAddTo,
  }
  mockCircleMarkerAddTo.mockReturnValue(circleMarkerInstance)

  const markerInstance = {
    addTo: mockMarkerAddTo,
    setLatLng: mockMarkerSetLatLng,
    remove: mockMarkerRemove,
    getElement: mockMarkerGetElement,
  }
  mockMarkerAddTo.mockReturnValue(markerInstance)

  return {
    default: {
      layerGroup: vi.fn(() => layerGroupInstance),
      polyline: vi.fn(() => polylineInstance),
      circleMarker: vi.fn(() => circleMarkerInstance),
      marker: vi.fn(() => markerInstance),
      divIcon: mockDivIcon,
      latLngBounds: mockLatLngBounds,
    },
  }
})

const mockSetRouteStatus = vi.fn()
const mockSetCurrentLegLabel = vi.fn()

const createContext = (routeStatus: RouteStatus): ExplorerContextValue => ({
  state: {
    selectedPhoto: null,
    routeStatus,
    currentLegLabel: null,
  },
  actions: {
    setSelectedPhoto: vi.fn(),
    startRoute: vi.fn(),
    stopRoute: vi.fn(),
    clearRoute: vi.fn(),
    setRouteStatus: mockSetRouteStatus,
    setCurrentLegLabel: mockSetCurrentLegLabel,
  },
  meta: {
    mapInstance: {
      current: {
        fitBounds: mockFitBounds,
      } as unknown as ExplorerContextValue['meta']['mapInstance']['current'],
    },
    markersRef: { current: {} },
    boundsRef: { current: null },
    lastMapStateRef: { current: null },
    dialogRef: { current: null },
    mapRef: { current: null },
  },
})

let currentContext: ExplorerContextValue = createContext('idle')

vi.mock('../ExplorerPage/components/ExplorerProvider', () => ({
  useExplorer: (): ExplorerContextValue => currentContext,
}))

const samplePhotos: PhotoMetadata[] = [
  {
    id: 'p1',
    filename: 'p1.jpg',
    lat: 39.97586,
    lon: -6.05179,
    date: '2024-03-29',
    year: 2024,
    month: 3,
    thumbnail: '/t1.jpg',
    display: '/d1.jpg',
    place: 'Extremadura',
  },
  {
    id: 'p2',
    filename: 'p2.jpg',
    lat: 10.18313,
    lon: -75.74721,
    date: '2024-08-18',
    year: 2024,
    month: 8,
    thumbnail: '/t2.jpg',
    display: '/d2.jpg',
    place: 'Colombia',
  },
]

const TestHarness: FC<{ photos: PhotoMetadata[] }> = ({ photos }) => {
  useRouteAnimation(photos)
  return null
}

const mockMatchMedia = (matches: boolean): void => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  currentContext = createContext('idle')
  mockMatchMedia(false)
})

describe('useRouteAnimation', () => {
  it('draws no layers while routeStatus is idle', () => {
    render(<TestHarness photos={samplePhotos} />)
    expect(mockLayerGroupAddTo).not.toHaveBeenCalled()
    expect(mockPolylineAddTo).not.toHaveBeenCalled()
  })

  it('draws full crimson route immediately and marks completed when prefers-reduced-motion is enabled', () => {
    mockMatchMedia(true)
    currentContext = createContext('playing')

    render(<TestHarness photos={samplePhotos} />)

    expect(mockLayerGroupAddTo).toHaveBeenCalledTimes(1)
    expect(mockPolylineAddTo).toHaveBeenCalledTimes(1)
    expect(mockCircleMarkerAddTo).toHaveBeenCalledTimes(2)
    expect(mockSetRouteStatus).toHaveBeenCalledWith('completed')
  })

  it('animates leg with vintage SVG plane, updates currentLegLabel, and cleans up on idle', () => {
    const rafQueue: FrameRequestCallback[] = []
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        rafQueue.push(cb)
        return rafQueue.length
      })
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined)

    currentContext = createContext('playing')
    const { rerender } = render(<TestHarness photos={samplePhotos} />)

    expect(mockSetCurrentLegLabel).toHaveBeenCalledWith('2024 · Extremadura → Colombia')
    expect(mockDivIcon).toHaveBeenCalledWith(
      expect.objectContaining({
        className: 'route-plane-icon',
        html: expect.stringContaining('<svg'),
      })
    )

    // Advance animation to completion
    act(() => {
      const first = rafQueue.shift()
      if (first) first(0)
      const second = rafQueue.shift()
      if (second) second(5000)
    })

    expect(mockPolylineSetLatLngs).toHaveBeenCalled()
    expect(mockSetRouteStatus).toHaveBeenCalledWith('completed')

    // Transitioning back to idle cleans up all route layers
    currentContext = createContext('idle')
    rerender(<TestHarness photos={samplePhotos} />)
    expect(mockLayerGroupRemove).toHaveBeenCalled()

    rafSpy.mockRestore()
    cancelSpy.mockRestore()
  })
})
