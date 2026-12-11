import { render, fireEvent, screen } from '@testing-library/react'
import { expect, vi, describe, it, beforeAll, beforeEach } from 'vitest'
import { Lightbox } from '../ExplorerPage/components/Lightbox'
import type { PhotoMetadata } from '../../types'
import type { ExplorerContextValue } from '../ExplorerPage/components/ExplorerProvider/types'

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
  display: '/display/playa.jpg'
}

const mockDialogRef: { current: HTMLDialogElement | null } = { current: null }

const mockContextValue: ExplorerContextValue = {
  state: {
    selectedPhoto: samplePhoto
  },
  actions: {
    setSelectedPhoto: mockSetSelectedPhoto
  },
  meta: {
    mapInstance: { current: null },
    markersRef: { current: {} },
    boundsRef: { current: null },
    lastMapStateRef: { current: null },
    dialogRef: mockDialogRef,
    mapRef: { current: null }
  }
}

vi.mock('../ExplorerPage/components/ExplorerProvider', (): { useExplorer: () => ExplorerContextValue } => ({
  useExplorer: (): ExplorerContextValue => mockContextValue
}))

beforeAll((): void => {
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})

beforeEach((): void => {
  vi.clearAllMocks()
})

describe('Lightbox Component', () => {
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
      comment: 'Islas del Rosario'
    }

    render(<Lightbox />)

    expect(screen.getByRole('heading', { name: 'Colombia', level: 2, hidden: true })).toBeInTheDocument()
    expect(screen.getByText('Islas del Rosario')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'playa.jpg', level: 2, hidden: true })).not.toBeInTheDocument()
  })
})
