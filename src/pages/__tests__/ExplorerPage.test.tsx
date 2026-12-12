import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { expect, vi, describe, it, beforeAll } from 'vitest'

import { ExplorerPage } from '../ExplorerPage'

vi.mock('@maplibre/maplibre-gl-leaflet', () => ({}))

// Mock Leaflet
vi.mock('leaflet', (): Record<string, unknown> => {
  return {
    default: {
      map: (): Record<string, unknown> => ({
        setView: vi.fn().mockReturnThis(),
        remove: vi.fn(),
        fitBounds: vi.fn(),
        setMinZoom: vi.fn(),
        getMinZoom: vi.fn().mockReturnValue(1.75),
        getZoom: vi.fn().mockReturnValue(2),
        setZoom: vi.fn(),
      }),
      latLng: vi.fn((lat: number, lng: number) => ({ lat, lng })),
      latLngBounds: vi.fn((sw: unknown, ne: unknown) => ({ sw, ne })),
      control: {
        zoom: (): Record<string, unknown> => ({
          addTo: vi.fn(),
        }),
      },
      maplibreGL: (): Record<string, unknown> => ({
        addTo: vi.fn(),
      }),
      tileLayer: (): Record<string, unknown> => ({
        addTo: vi.fn(),
      }),
      featureGroup: (): Record<string, unknown> => ({
        addLayer: vi.fn(),
        getBounds: vi.fn(),
      }),
      divIcon: vi.fn(),
      marker: (): Record<string, unknown> => ({
        on: vi.fn().mockReturnThis(),
        addTo: vi.fn(),
      }),
    },
  }
})

// Mock HTMLDialogElement functions
beforeAll((): void => {
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})

describe('ExplorerPage', () => {
  it('renders correctly with all subcomponents and layout wrapper', () => {
    const { container } = render(
      <MemoryRouter>
        <ExplorerPage />
      </MemoryRouter>,
    )

    // Check that layout container is rendered
    const layout = container.querySelector('.explorer-page-layout')
    expect(layout).toBeInTheDocument()

    // Check Header rendering
    expect(
      screen.getByRole('heading', { name: 'Jump Around', level: 1 }),
    ).toBeInTheDocument()

    // Check RouteControls rendering
    expect(screen.getByTestId('route-open-btn')).toHaveTextContent('Modo vuelo')

    // Check Timeline is NOT rendered
    expect(
      screen.queryByRole('heading', {
        name: 'Línea Temporal de Capturas',
        level: 3,
      }),
    ).not.toBeInTheDocument()
  })
})
