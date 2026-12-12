import { render, screen, fireEvent } from '@testing-library/react'
import type React from 'react'
import { expect, vi, describe, it, beforeAll } from 'vitest'

import {
  ExplorerProvider,
  useExplorer,
} from '../ExplorerPage/components/ExplorerProvider/ExplorerProvider'

vi.mock('@maplibre/maplibre-gl-leaflet', () => ({}))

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
        <div data-testid="flight-open">{String(state.flightModeOpen)}</div>
        <div data-testid="is-playing">{String(state.isPlaying)}</div>
        <div data-testid="active-leg">{state.activeLegIndex}</div>
        <div data-testid="total-legs">{state.totalLegs}</div>
        <div data-testid="play-req">{state.legPlayRequestId}</div>
        <div data-testid="leg-label">{state.currentLegLabel ?? 'None'}</div>
        <button data-testid="set-total" onClick={() => actions.setTotalLegs(4)}>
          Set Total
        </button>
        <button data-testid="open-flight" onClick={actions.openFlightMode}>
          Open
        </button>
        <button data-testid="close-flight" onClick={actions.closeFlightMode}>
          Close
        </button>
        <button data-testid="toggle-play" onClick={actions.togglePlay}>
          Toggle Play
        </button>
        <button data-testid="next-leg" onClick={actions.nextLeg}>
          Next
        </button>
        <button data-testid="prev-leg" onClick={actions.prevLeg}>
          Prev
        </button>
        <button data-testid="goto-3" onClick={() => actions.goToLeg(3)}>
          Go 3
        </button>
        <button
          data-testid="set-leg-label"
          onClick={() =>
            actions.setCurrentLegLabel('2024 · Extremadura → Colombia')
          }
        >
          Set Label
        </button>
      </div>
    )
  }

  it('manages selectedPhoto state via actions.setSelectedPhoto', () => {
    render(
      <ExplorerProvider>
        <TestComponent />
      </ExplorerProvider>,
    )

    expect(screen.getByTestId('selected-photo').textContent).toBe('None')
    fireEvent.click(screen.getByTestId('set-photo'))
    expect(screen.getByTestId('selected-photo').textContent).toBe(
      'test-filename.jpg',
    )
  })

  it('manages flight session lifecycle: open, step, togglePlay, restart on last leg, and close', () => {
    render(
      <ExplorerProvider>
        <TestComponent />
      </ExplorerProvider>,
    )

    fireEvent.click(screen.getByTestId('set-total'))
    expect(screen.getByTestId('total-legs').textContent).toBe('4')
    expect(screen.getByTestId('flight-open').textContent).toBe('false')

    fireEvent.click(screen.getByTestId('open-flight'))
    expect(screen.getByTestId('flight-open').textContent).toBe('true')
    expect(screen.getByTestId('is-playing').textContent).toBe('true')
    expect(screen.getByTestId('active-leg').textContent).toBe('0')

    fireEvent.click(screen.getByTestId('next-leg'))
    expect(screen.getByTestId('active-leg').textContent).toBe('1')

    fireEvent.click(screen.getByTestId('prev-leg'))
    expect(screen.getByTestId('active-leg').textContent).toBe('0')

    // Go to last leg, pause, then togglePlay restarts from 0
    fireEvent.click(screen.getByTestId('goto-3'))
    expect(screen.getByTestId('active-leg').textContent).toBe('3')
    fireEvent.click(screen.getByTestId('toggle-play'))
    expect(screen.getByTestId('is-playing').textContent).toBe('false')
    fireEvent.click(screen.getByTestId('toggle-play'))
    expect(screen.getByTestId('is-playing').textContent).toBe('true')
    expect(screen.getByTestId('active-leg').textContent).toBe('0')

    fireEvent.click(screen.getByTestId('set-leg-label'))
    expect(screen.getByTestId('leg-label').textContent).toBe(
      '2024 · Extremadura → Colombia',
    )

    fireEvent.click(screen.getByTestId('close-flight'))
    expect(screen.getByTestId('flight-open').textContent).toBe('false')
    expect(screen.getByTestId('is-playing').textContent).toBe('false')
    expect(screen.getByTestId('leg-label').textContent).toBe('None')
  })

  it('pauses playback without closing flight mode when a photo is selected', () => {
    render(
      <ExplorerProvider>
        <TestComponent />
      </ExplorerProvider>,
    )

    fireEvent.click(screen.getByTestId('set-total'))
    fireEvent.click(screen.getByTestId('open-flight'))
    expect(screen.getByTestId('is-playing').textContent).toBe('true')

    fireEvent.click(screen.getByTestId('set-photo'))
    expect(screen.getByTestId('selected-photo').textContent).toBe(
      'test-filename.jpg',
    )
    expect(screen.getByTestId('flight-open').textContent).toBe('true')
    expect(screen.getByTestId('is-playing').textContent).toBe('false')
  })
})
