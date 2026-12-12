import { render, waitFor } from '@testing-library/react'
import { expect, vi, describe, it, beforeAll, beforeEach } from 'vitest'

import { ExplorerProvider } from '../ExplorerPage/components/ExplorerProvider/ExplorerProvider'
import { Map } from '../ExplorerPage/components/Map/Map'

const {
  mockMap,
  mockSetView,
  mockRemove,
  mockFitBounds,
  mockGetCenter,
  mockGetZoom,
  mockSetMinZoom,
  mockGetMinZoom,
  mockSetZoom,
  mockAddTo,
  mockAddLayer,
  mockGetBounds,
  mockMarkerOn,
  mockZoom,
  mockMaplibreGL,
  mockDivIcon,
  mockLatLngBounds,
  mockLatLng,
} = vi.hoisted(() => ({
  mockMap: vi.fn(),
  mockSetView: vi.fn().mockReturnThis(),
  mockRemove: vi.fn(),
  mockFitBounds: vi.fn(),
  mockGetCenter: vi.fn().mockReturnValue({ lat: 25, lng: 10 }),
  mockGetZoom: vi.fn().mockReturnValue(2),
  mockSetMinZoom: vi.fn(),
  mockGetMinZoom: vi.fn().mockReturnValue(1.75),
  mockSetZoom: vi.fn(),
  mockAddTo: vi.fn(),
  mockAddLayer: vi.fn(),
  mockGetBounds: vi.fn().mockReturnValue({ pad: vi.fn() }),
  mockMarkerOn: vi.fn().mockReturnThis(),
  mockZoom: vi.fn(),
  mockMaplibreGL: vi.fn(),
  mockDivIcon: vi.fn(),
  mockLatLngBounds: vi.fn((sw: unknown, ne: unknown) => ({ sw, ne })),
  mockLatLng: vi.fn((lat: number, lng: number) => ({ lat, lng })),
}))

vi.mock('@maplibre/maplibre-gl-leaflet', () => ({}))

// Mock Leaflet
vi.mock('leaflet', (): Record<string, unknown> => {
  return {
    default: {
      map: mockMap.mockReturnValue({
        setView: mockSetView,
        remove: mockRemove,
        fitBounds: mockFitBounds,
        getCenter: mockGetCenter,
        getZoom: mockGetZoom,
        setMinZoom: mockSetMinZoom,
        getMinZoom: mockGetMinZoom,
        setZoom: mockSetZoom,
      }),
      latLng: mockLatLng,
      latLngBounds: mockLatLngBounds,
      control: {
        zoom: mockZoom.mockReturnValue({
          addTo: mockAddTo,
        }),
      },
      maplibreGL: mockMaplibreGL.mockReturnValue({
        addTo: mockAddTo,
      }),
      tileLayer: vi.fn().mockReturnValue({
        addTo: mockAddTo,
      }),
      featureGroup: vi.fn().mockReturnValue({
        addLayer: mockAddLayer,
        getBounds: mockGetBounds,
      }),
      divIcon: mockDivIcon,
      marker: vi.fn().mockReturnValue({
        on: mockMarkerOn,
        addTo: mockAddTo,
      }),
    },
  }
})

// Mock HTMLDialogElement functions
beforeAll((): void => {
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})

beforeEach((): void => {
  vi.clearAllMocks()
})

describe('Map Component', () => {
  it('renders map shell, parchment overlay, vintage style, and mini-polaroid pins', async () => {
    const { container } = render(
      <ExplorerProvider>
        <Map />
      </ExplorerProvider>,
    )

    const mapShell = container.querySelector('.explorer-map-shell')
    const mapDiv = container.querySelector('.explorer-map-container')
    const parchmentOverlay = container.querySelector('.map-parchment-overlay')

    expect(mapShell).toBeInTheDocument()
    expect(mapDiv).toBeInTheDocument()
    expect(parchmentOverlay).toBeInTheDocument()
    expect(parchmentOverlay).toHaveAttribute('aria-hidden', 'true')
    expect(mockMap).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({
        zoomControl: false,
        zoomSnap: 0.25,
        zoomDelta: 0.5,
        maxBoundsViscosity: 1,
        worldCopyJump: true,
        minZoom: expect.any(Number),
        maxBounds: expect.anything(),
      }),
    )
    expect(mockZoom).toHaveBeenCalledWith({ position: 'bottomright' })

    await waitFor(() => {
      expect(mockMaplibreGL).toHaveBeenCalledWith(
        expect.objectContaining({
          style: expect.objectContaining({
            layers: expect.arrayContaining([
              expect.objectContaining({
                id: 'background',
                paint: expect.objectContaining({
                  'background-color': '#e6cfa0',
                }),
              }),
            ]),
          }),
        }),
      )
    })

    expect(mockDivIcon).toHaveBeenCalled()
    const firstPinCall = mockDivIcon.mock.calls[0]?.[0] as {
      html: string
      className: string
    }
    expect(firstPinCall.className).toBe('custom-photo-pin')
    expect(firstPinCall.html).toContain(
      'pin-wrapper pin-polaroid pin-tilt-left',
    )
    expect(firstPinCall.html).toContain('pin-pushpin')
    expect(firstPinCall.html).toContain('pin-polaroid-frame')
    expect(firstPinCall.html).toMatch(/id="pin-[^"]+"/)

    if (mockDivIcon.mock.calls.length > 1) {
      const secondPinCall = mockDivIcon.mock.calls[1]?.[0] as { html: string }
      expect(secondPinCall.html).toContain(
        'pin-wrapper pin-polaroid pin-tilt-right',
      )
    }
  })
})
