import { act, render } from '@testing-library/react'
import type { FC } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useRouteAnimation } from '../../hooks/useRouteAnimation'
import type { PhotoMetadata } from '../../types'
import type { ExplorerContextValue } from '../ExplorerPage/components/ExplorerProvider/types'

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
  mockFitBounds,
  mockSetView,
  mockGetMinZoom,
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
  mockFitBounds: vi.fn(),
  mockSetView: vi.fn(),
  mockGetMinZoom: vi.fn().mockReturnValue(1.75),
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
  const circleMarkerInstance = { addTo: mockCircleMarkerAddTo }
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
    },
  }
})

const mockSetTotalLegs = vi.fn()
const mockSetCurrentLegLabel = vi.fn()
const mockGoToLeg = vi.fn()
const mockSetIsPlaying = vi.fn()

const mockBounds = {
  isMockBounds: true,
} as unknown as ExplorerContextValue['meta']['boundsRef']['current']

const createContext = (
  overrides?: Partial<ExplorerContextValue['state']>,
): ExplorerContextValue => ({
  state: {
    selectedPhoto: null,
    flightModeOpen: false,
    isPlaying: false,
    activeLegIndex: 0,
    legPlayRequestId: 0,
    totalLegs: 2,
    currentLegLabel: null,
    ...overrides,
  },
  actions: {
    setSelectedPhoto: vi.fn(),
    openFlightMode: vi.fn(),
    closeFlightMode: vi.fn(),
    togglePlay: vi.fn(),
    setIsPlaying: mockSetIsPlaying,
    goToLeg: mockGoToLeg,
    nextLeg: vi.fn(),
    prevLeg: vi.fn(),
    setTotalLegs: mockSetTotalLegs,
    setCurrentLegLabel: mockSetCurrentLegLabel,
  },
  meta: {
    mapInstance: {
      current: {
        fitBounds: mockFitBounds,
        setView: mockSetView,
        getMinZoom: mockGetMinZoom,
      } as unknown as ExplorerContextValue['meta']['mapInstance']['current'],
    },
    markersRef: { current: {} },
    boundsRef: { current: mockBounds },
    lastMapStateRef: { current: null },
    dialogRef: { current: null },
    mapRef: { current: null },
  },
})

let currentContext: ExplorerContextValue = createContext()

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
  {
    id: 'p3',
    filename: 'p3.jpg',
    lat: 40.34936,
    lon: 116.00321,
    date: '2025-09-13',
    year: 2025,
    month: 9,
    thumbnail: '/t3.jpg',
    display: '/d3.jpg',
    place: 'China',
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
  vi.useFakeTimers()
  currentContext = createContext()
  mockMatchMedia(false)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('useRouteAnimation', () => {
  it('registers totalLegs and draws no layers while flightModeOpen is false', () => {
    render(<TestHarness photos={samplePhotos} />)
    expect(mockSetTotalLegs).toHaveBeenCalledWith(2)
    expect(mockLayerGroupAddTo).not.toHaveBeenCalled()
    expect(mockPolylineAddTo).not.toHaveBeenCalled()
  })

  it('draws only active single leg immediately and centers on B when prefers-reduced-motion is enabled', () => {
    mockMatchMedia(true)
    currentContext = createContext({
      flightModeOpen: true,
      isPlaying: false,
      activeLegIndex: 0,
      legPlayRequestId: 1,
    })

    render(<TestHarness photos={samplePhotos} />)

    expect(mockLayerGroupAddTo).toHaveBeenCalledTimes(1)
    expect(mockPolylineAddTo).toHaveBeenCalledTimes(1)
    expect(mockCircleMarkerAddTo).toHaveBeenCalledTimes(2)
    expect(mockSetCurrentLegLabel).toHaveBeenCalledWith(
      '2024 · Extremadura → Colombia',
    )
    expect(mockSetView).toHaveBeenCalledWith([10.18313, -75.74721], 5.25, {
      animate: false,
    })
  })

  it('follows the plane at close zoom, advances to next leg when playing, and cleans up on close', () => {
    const rafQueue: FrameRequestCallback[] = []
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        rafQueue.push(cb)
        return rafQueue.length
      })
    const cancelSpy = vi
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(() => undefined)

    currentContext = createContext({
      flightModeOpen: true,
      isPlaying: true,
      activeLegIndex: 0,
      legPlayRequestId: 1,
    })
    const { rerender } = render(<TestHarness photos={samplePhotos} />)

    expect(mockSetCurrentLegLabel).toHaveBeenCalledWith(
      '2024 · Extremadura → Colombia',
    )
    expect(mockSetView).toHaveBeenCalledWith([39.97586, -6.05179], 5.25, {
      animate: false,
    })

    // Run RAF to completion of leg 0
    act(() => {
      const first = rafQueue.shift()
      if (first) first(0)
      const second = rafQueue.shift()
      if (second) second(4000)
    })

    expect(mockPolylineSetLatLngs).toHaveBeenCalled()
    // After landing pause, advances to leg 1
    act(() => {
      vi.advanceTimersByTime(800)
    })
    expect(mockGoToLeg).toHaveBeenCalledWith(1)

    // Closing flight mode removes layers and restores overview bounds
    currentContext = createContext({
      flightModeOpen: false,
      isPlaying: false,
      activeLegIndex: 0,
      legPlayRequestId: 1,
    })
    rerender(<TestHarness photos={samplePhotos} />)
    expect(mockLayerGroupRemove).toHaveBeenCalled()
    expect(mockFitBounds).toHaveBeenCalledWith(mockBounds, {
      padding: [50, 50],
    })

    rafSpy.mockRestore()
    cancelSpy.mockRestore()
  })

  it('stops at destination B without advancing when stepping manually while paused', () => {
    const rafQueue: FrameRequestCallback[] = []
    const rafSpy = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        rafQueue.push(cb)
        return rafQueue.length
      })
    const cancelSpy = vi
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation(() => undefined)

    currentContext = createContext({
      flightModeOpen: true,
      isPlaying: false,
      activeLegIndex: 1,
      legPlayRequestId: 2,
    })
    render(<TestHarness photos={samplePhotos} />)

    expect(mockSetCurrentLegLabel).toHaveBeenCalledWith(
      '2025 · Colombia → China',
    )

    act(() => {
      const first = rafQueue.shift()
      if (first) first(0)
      const second = rafQueue.shift()
      if (second) second(4000)
      vi.advanceTimersByTime(1000)
    })

    expect(mockGoToLeg).not.toHaveBeenCalled()

    rafSpy.mockRestore()
    cancelSpy.mockRestore()
  })
})
