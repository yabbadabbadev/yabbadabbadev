import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { ExplorerContextValue } from '../ExplorerPage/components/ExplorerProvider/types'
import { RouteControls } from '../ExplorerPage/components/RouteControls'

const mockOpenFlightMode = vi.fn()
const mockCloseFlightMode = vi.fn()
const mockTogglePlay = vi.fn()
const mockGoToLeg = vi.fn()
const mockNextLeg = vi.fn()
const mockPrevLeg = vi.fn()

const buildContext = (
  overrides?: Partial<ExplorerContextValue['state']>,
): ExplorerContextValue => ({
  state: {
    selectedPhoto: null,
    flightModeOpen: false,
    isPlaying: false,
    activeLegIndex: 0,
    legPlayRequestId: 0,
    totalLegs: 5,
    currentLegLabel: null,
    ...overrides,
  },
  actions: {
    setSelectedPhoto: vi.fn(),
    openFlightMode: mockOpenFlightMode,
    closeFlightMode: mockCloseFlightMode,
    togglePlay: mockTogglePlay,
    setIsPlaying: vi.fn(),
    goToLeg: mockGoToLeg,
    nextLeg: mockNextLeg,
    prevLeg: mockPrevLeg,
    setTotalLegs: vi.fn(),
    setCurrentLegLabel: vi.fn(),
  },
  meta: {
    mapInstance: { current: null },
    markersRef: { current: {} },
    boundsRef: { current: null },
    lastMapStateRef: { current: null },
    dialogRef: { current: null },
    mapRef: { current: null },
  },
})

let mockContextValue: ExplorerContextValue = buildContext()

vi.mock('../ExplorerPage/components/ExplorerProvider', () => ({
  useExplorer: (): ExplorerContextValue => mockContextValue,
}))

beforeEach(() => {
  vi.clearAllMocks()
  mockContextValue = buildContext()
})

describe('RouteControls Component', () => {
  it('renders compact "Modo vuelo" trigger when closed and opens flight mode on click', () => {
    render(<RouteControls />)

    const openBtn = screen.getByTestId('route-open-btn')
    expect(openBtn).toHaveTextContent('Modo vuelo')
    expect(openBtn.querySelector('svg')).toBeInTheDocument()
    expect(screen.queryByTestId('route-leg-slider')).not.toBeInTheDocument()

    fireEvent.click(openBtn)
    expect(mockOpenFlightMode).toHaveBeenCalledTimes(1)
  })

  it('renders dock with leg label, transport buttons, jump slider, and close button when open', () => {
    mockContextValue = buildContext({
      flightModeOpen: true,
      isPlaying: true,
      activeLegIndex: 2,
      totalLegs: 5,
      currentLegLabel: '2025 · Tenerife → China',
    })
    render(<RouteControls />)

    expect(screen.queryByTestId('route-open-btn')).not.toBeInTheDocument()
    expect(screen.getByTestId('route-leg-badge')).toHaveTextContent('3 / 5')
    expect(screen.getByTestId('route-leg-badge')).toHaveTextContent(
      '2025 · Tenerife → China',
    )

    const playBtn = screen.getByTestId('route-play-btn')
    expect(playBtn).toHaveAttribute('aria-label', 'Pausar película')
    fireEvent.click(playBtn)
    expect(mockTogglePlay).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('route-prev-btn'))
    expect(mockPrevLeg).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByTestId('route-next-btn'))
    expect(mockNextLeg).toHaveBeenCalledTimes(1)

    const slider = screen.getByTestId('route-leg-slider') as HTMLInputElement
    expect(slider.value).toBe('2')
    expect(slider.max).toBe('4')
    fireEvent.change(slider, { target: { value: '4' } })
    expect(mockGoToLeg).toHaveBeenCalledWith(4)

    fireEvent.click(screen.getByTestId('route-close-btn'))
    expect(mockCloseFlightMode).toHaveBeenCalledTimes(1)
  })

  it('disables prev button on first leg and next button on last leg', () => {
    mockContextValue = buildContext({
      flightModeOpen: true,
      isPlaying: false,
      activeLegIndex: 0,
      totalLegs: 3,
      currentLegLabel: '2024 · Extremadura → Colombia',
    })
    const { rerender } = render(<RouteControls />)

    expect(screen.getByTestId('route-prev-btn')).toBeDisabled()
    expect(screen.getByTestId('route-next-btn')).not.toBeDisabled()
    expect(screen.getByTestId('route-play-btn')).toHaveAttribute(
      'aria-label',
      'Reproducir película',
    )

    mockContextValue = buildContext({
      flightModeOpen: true,
      isPlaying: false,
      activeLegIndex: 2,
      totalLegs: 3,
      currentLegLabel: '2026 · Oporto → Suiza',
    })
    rerender(<RouteControls />)

    expect(screen.getByTestId('route-prev-btn')).not.toBeDisabled()
    expect(screen.getByTestId('route-next-btn')).toBeDisabled()
  })
})
