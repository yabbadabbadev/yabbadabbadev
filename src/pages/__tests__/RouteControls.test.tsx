import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RouteControls } from '../ExplorerPage/components/RouteControls'
import type { ExplorerContextValue, RouteStatus } from '../ExplorerPage/components/ExplorerProvider/types'

const mockStartRoute = vi.fn()
const mockStopRoute = vi.fn()
const mockClearRoute = vi.fn()

const buildContext = (
  routeStatus: RouteStatus,
  currentLegLabel: string | null = null
): ExplorerContextValue => ({
  state: {
    selectedPhoto: null,
    routeStatus,
    currentLegLabel,
  },
  actions: {
    setSelectedPhoto: vi.fn(),
    startRoute: mockStartRoute,
    stopRoute: mockStopRoute,
    clearRoute: mockClearRoute,
    setRouteStatus: vi.fn(),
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

let mockContextValue: ExplorerContextValue = buildContext('idle')

vi.mock('../ExplorerPage/components/ExplorerProvider', () => ({
  useExplorer: (): ExplorerContextValue => mockContextValue,
}))

beforeEach(() => {
  vi.clearAllMocks()
  mockContextValue = buildContext('idle')
})

describe('RouteControls Component', () => {
  it('renders "Iniciar ruta" in idle state with SVG icon and triggers startRoute', () => {
    render(<RouteControls />)

    const toggleBtn = screen.getByTestId('route-toggle-btn')
    expect(toggleBtn).toHaveTextContent('Iniciar ruta')
    expect(toggleBtn.querySelector('svg')).toBeInTheDocument()
    expect(screen.queryByTestId('route-leg-badge')).not.toBeInTheDocument()
    expect(screen.queryByTestId('route-clear-btn')).not.toBeInTheDocument()

    fireEvent.click(toggleBtn)
    expect(mockStartRoute).toHaveBeenCalledTimes(1)
  })

  it('renders "Detener ruta" and live leg badge in playing state and triggers stopRoute', () => {
    mockContextValue = buildContext('playing', '2024 · Extremadura → Colombia')
    render(<RouteControls />)

    const toggleBtn = screen.getByTestId('route-toggle-btn')
    expect(toggleBtn).toHaveTextContent('Detener ruta')

    const badge = screen.getByTestId('route-leg-badge')
    expect(badge).toHaveTextContent('2024 · Extremadura → Colombia')

    fireEvent.click(toggleBtn)
    expect(mockStopRoute).toHaveBeenCalledTimes(1)
  })

  it('renders "Repetir ruta" and "Limpiar" in completed state', () => {
    mockContextValue = buildContext('completed')
    render(<RouteControls />)

    const replayBtn = screen.getByTestId('route-toggle-btn')
    const clearBtn = screen.getByTestId('route-clear-btn')

    expect(replayBtn).toHaveTextContent('Repetir ruta')
    expect(clearBtn).toHaveTextContent('Limpiar')

    fireEvent.click(replayBtn)
    expect(mockStartRoute).toHaveBeenCalledTimes(1)

    fireEvent.click(clearBtn)
    expect(mockClearRoute).toHaveBeenCalledTimes(1)
  })
})
