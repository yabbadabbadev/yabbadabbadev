import type React from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { expect, vi, describe, it, beforeAll } from 'vitest'
import { ExplorerProvider, useExplorer } from '../ExplorerPage/components/ExplorerProvider/ExplorerProvider'

vi.mock('@maplibre/maplibre-gl-leaflet', () => ({}))

// Mock Leaflet
vi.mock('leaflet', (): Record<string, unknown> => {
  return {
    default: {
      map: (): Record<string, unknown> => ({
        setView: vi.fn().mockReturnThis(),
        remove: vi.fn(),
        fitBounds: vi.fn(),
      }),
      control: {
        zoom: (): Record<string, unknown> => ({
          addTo: vi.fn()
        })
      },
      maplibreGL: (): Record<string, unknown> => ({
        addTo: vi.fn()
      }),
      tileLayer: (): Record<string, unknown> => ({
        addTo: vi.fn()
      }),
      featureGroup: (): Record<string, unknown> => ({
        addLayer: vi.fn(),
        getBounds: vi.fn()
      }),
      divIcon: vi.fn(),
      marker: (): Record<string, unknown> => ({
        on: vi.fn().mockReturnThis(),
        addTo: vi.fn()
      })
    }
  }
})

// Mock HTMLDialogElement functions
beforeAll((): void => {
  HTMLDialogElement.prototype.showModal = vi.fn()
  HTMLDialogElement.prototype.close = vi.fn()
})

describe('ExplorerProvider', () => {
  const TestComponent = (): React.ReactElement => {
    const { state, actions } = useExplorer()
    return (
      <div>
        <button
          data-testid="set-photo"
          onClick={() =>
            actions.setSelectedPhoto({
              id: '1',
              filename: 'test-filename.jpg',
              lat: 0,
              lon: 0,
              date: '2025-09-13',
              year: 2025,
              month: 9,
              thumbnail: 'thumb',
              display: 'display',
            })
          }
        >
          Set Photo
        </button>
        <div data-testid="selected-photo">
          {state.selectedPhoto ? state.selectedPhoto.filename : 'None'}
        </div>
        <div data-testid="route-status">{state.routeStatus}</div>
        <div data-testid="leg-label">{state.currentLegLabel ?? 'None'}</div>
        <button data-testid="start-route" onClick={actions.startRoute}>
          Start
        </button>
        <button data-testid="stop-route" onClick={actions.stopRoute}>
          Stop
        </button>
        <button data-testid="clear-route" onClick={actions.clearRoute}>
          Clear
        </button>
        <button
          data-testid="complete-route"
          onClick={() => actions.setRouteStatus('completed')}
        >
          Complete
        </button>
        <button
          data-testid="set-leg"
          onClick={() => actions.setCurrentLegLabel('2024 · Extremadura → Colombia')}
        >
          Set Leg
        </button>
      </div>
    )
  }

  it('manages selectedPhoto state via actions.setSelectedPhoto', () => {
    render(
      <ExplorerProvider>
        <TestComponent />
      </ExplorerProvider>
    )

    expect(screen.getByTestId('selected-photo').textContent).toBe('None')

    const setPhotoButton = screen.getByTestId('set-photo')
    fireEvent.click(setPhotoButton)
    expect(screen.getByTestId('selected-photo').textContent).toBe('test-filename.jpg')
  })

  it('manages routeStatus and currentLegLabel transitions cleanly', () => {
    render(
      <ExplorerProvider>
        <TestComponent />
      </ExplorerProvider>
    )

    expect(screen.getByTestId('route-status').textContent).toBe('idle')
    expect(screen.getByTestId('leg-label').textContent).toBe('None')

    fireEvent.click(screen.getByTestId('start-route'))
    expect(screen.getByTestId('route-status').textContent).toBe('playing')

    fireEvent.click(screen.getByTestId('set-leg'))
    expect(screen.getByTestId('leg-label').textContent).toBe('2024 · Extremadura → Colombia')

    fireEvent.click(screen.getByTestId('stop-route'))
    expect(screen.getByTestId('route-status').textContent).toBe('idle')
    expect(screen.getByTestId('leg-label').textContent).toBe('None')

    fireEvent.click(screen.getByTestId('complete-route'))
    expect(screen.getByTestId('route-status').textContent).toBe('completed')

    fireEvent.click(screen.getByTestId('clear-route'))
    expect(screen.getByTestId('route-status').textContent).toBe('idle')
  })

  it('stops playing route when a photo is selected', () => {
    render(
      <ExplorerProvider>
        <TestComponent />
      </ExplorerProvider>
    )

    fireEvent.click(screen.getByTestId('start-route'))
    fireEvent.click(screen.getByTestId('set-leg'))
    expect(screen.getByTestId('route-status').textContent).toBe('playing')

    fireEvent.click(screen.getByTestId('set-photo'))
    expect(screen.getByTestId('selected-photo').textContent).toBe('test-filename.jpg')
    expect(screen.getByTestId('route-status').textContent).toBe('idle')
    expect(screen.getByTestId('leg-label').textContent).toBe('None')
  })
})
