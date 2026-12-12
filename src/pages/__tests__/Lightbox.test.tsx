import { render, fireEvent, screen } from '@testing-library/react'
import { expect, vi, describe, it, beforeAll, beforeEach } from 'vitest'

import type { PhotoMetadata } from '../../types'
import type { ExplorerContextValue } from '../ExplorerPage/components/ExplorerProvider/types'
import { Lightbox } from '../ExplorerPage/components/Lightbox'

const mockSetSelectedPhoto = vi.fn()

const samplePhoto: PhotoMetadata = {
  id: 'photo-1',
  filename: 'playa.jpg',
  lat: 36.721274,
  lon: -4.421399,
  date: '2026-06-15T12:00:00Z',
  year: 2026,
  month: 6,
  thumbnail: '/thumb/playa.jpg',
  display: '/display/playa.jpg',
}

const mockDialogRef: { current: HTMLDialogElement | null } = { current: null }

const mockContextValue: ExplorerContextValue = {
  state: {
    selectedPhoto: samplePhoto,
    flightModeOpen: false,
    isPlaying: false,
    activeLegIndex: 0,
    legPlayRequestId: 0,
    totalLegs: 0,
    currentLegLabel: null,
  },
  actions: {
    setSelectedPhoto: mockSetSelectedPhoto,
    openFlightMode: vi.fn(),
    closeFlightMode: vi.fn(),
    togglePlay: vi.fn(),
    setIsPlaying: vi.fn(),
    goToLeg: vi.fn(),
    nextLeg: vi.fn(),
    prevLeg: vi.fn(),
    setTotalLegs: vi.fn(),
    setCurrentLegLabel: vi.fn(),
  },
  meta: {
    mapInstance: { current: null },
    markersRef: { current: {} },
    boundsRef: { current: null },
    lastMapStateRef: { current: null },
    dialogRef: mockDialogRef,
    mapRef: { current: null },
  },
}

vi.mock(
  '../ExplorerPage/components/ExplorerProvider',
  (): { useExplorer: () => ExplorerContextValue } => ({
    useExplorer: (): ExplorerContextValue => mockContextValue,
  }),
)

beforeAll((): void => {
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})

beforeEach((): void => {
  vi.clearAllMocks()
  mockContextValue.state.selectedPhoto = { ...samplePhoto }
})

describe('Lightbox Component', () => {
  it('renders classic Polaroid frame structure with photo, caption, and expedition stamp', () => {
    mockContextValue.state.selectedPhoto = {
      ...samplePhoto,
      place: 'Colombia',
      comment: 'Islas del Rosario',
    }

    const { container } = render(<Lightbox />)

    const polaroidFrame = container.querySelector('.polaroid-frame')
    const photoFrame = container.querySelector('.polaroid-photo-frame')
    const caption = container.querySelector('.polaroid-caption')
    const stamp = container.querySelector('.polaroid-stamp')

    expect(polaroidFrame).toBeInTheDocument()
    expect(photoFrame).toBeInTheDocument()
    expect(caption).toBeInTheDocument()
    expect(stamp).toBeInTheDocument()

    // Close button uses clean SVG icon and accessible label
    const closeButton = screen.getByRole('button', {
      name: 'Cerrar',
      hidden: true,
    })
    expect(closeButton).toBeInTheDocument()
    expect(closeButton.querySelector('svg')).toBeInTheDocument()

    // Caption shows place and comment
    expect(caption?.querySelector('h2')).toHaveTextContent('Colombia')
    expect(caption?.querySelector('p')).toHaveTextContent('Islas del Rosario')

    // Expedition stamp shows formatted date, coordinates, and Google Maps link
    expect(stamp).toHaveTextContent(/2026/)
    expect(stamp).toHaveTextContent('36.721274')
    expect(stamp).toHaveTextContent('-4.421399')

    const mapsLink = screen.getByRole('link', {
      name: 'Ver en Google Maps',
      hidden: true,
    })
    expect(mapsLink).toHaveAttribute(
      'href',
      'https://www.google.com/maps/search/?api=1&query=36.721274,-4.421399',
    )
    expect(stamp).toContainElement(mapsLink)
  })

  it('closes the modal and clears selectedPhoto when clicking directly on the dialog backdrop', () => {
    const { container } = render(<Lightbox />)
    const dialog = container.querySelector('dialog')

    expect(dialog).toBeInTheDocument()

    if (dialog) {
      fireEvent.click(dialog)
    }

    expect(HTMLDialogElement.prototype.close).toHaveBeenCalledTimes(1)
    expect(mockSetSelectedPhoto).toHaveBeenCalledTimes(1)
    expect(mockSetSelectedPhoto).toHaveBeenCalledWith(null)
  })

  it('does not close the modal when clicking inside .lightbox-wrapper', () => {
    const { container } = render(<Lightbox />)
    const wrapper = container.querySelector('.lightbox-wrapper')

    expect(wrapper).toBeInTheDocument()

    if (wrapper) {
      fireEvent.click(wrapper)
    }

    expect(HTMLDialogElement.prototype.close).not.toHaveBeenCalled()
    expect(mockSetSelectedPhoto).not.toHaveBeenCalled()
  })

  it('renders place and optional comment instead of filename when provided', () => {
    mockContextValue.state.selectedPhoto = {
      ...samplePhoto,
      place: 'Colombia',
      comment: 'Islas del Rosario',
    }

    render(<Lightbox />)

    expect(
      screen.getByRole('heading', { name: 'Colombia', level: 2, hidden: true }),
    ).toBeInTheDocument()
    expect(screen.getByText('Islas del Rosario')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', {
        name: 'playa.jpg',
        level: 2,
        hidden: true,
      }),
    ).not.toBeInTheDocument()
  })

  it('falls back to filename when place is omitted and hides comment paragraph', () => {
    const { container } = render(<Lightbox />)

    expect(
      screen.getByRole('heading', {
        name: 'playa.jpg',
        level: 2,
        hidden: true,
      }),
    ).toBeInTheDocument()
    expect(
      container.querySelector('.polaroid-caption p'),
    ).not.toBeInTheDocument()
  })
})
