import type { ChangeEvent, FC } from 'react'

import { FEATURE_FLAGS, useFeatureFlag } from '@/featureFlags'

import { useExplorer } from '../ExplorerProvider'

import './RouteControls.css'

const PlaneIcon: FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12 2L13.8 8.6L21 11.4V13.6L13.6 12.2L13.2 18.2L16.5 20.1V21.8L12 20.7L7.5 21.8V20.1L10.8 18.2L10.4 12.2L3 13.6V11.4L10.2 8.6L12 2Z" />
  </svg>
)

const PlayIcon: FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="15"
    height="15"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M7 5.2v13.6c0 .9 1 1.4 1.7.9l10.2-6.8c.7-.4.7-1.4 0-1.8L8.7 4.3C8 3.8 7 4.3 7 5.2z" />
  </svg>
)

const PauseIcon: FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="15"
    height="15"
    fill="currentColor"
    aria-hidden="true"
  >
    <rect x="6" y="5" width="4.5" height="14" rx="1.2" />
    <rect x="13.5" y="5" width="4.5" height="14" rx="1.2" />
  </svg>
)

const ChevronIcon: FC<{ direction: 'prev' | 'next' }> = ({ direction }) => (
  <svg
    viewBox="0 0 24 24"
    width="16"
    height="16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={direction === 'prev' ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} />
  </svg>
)

const CloseIcon: FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.3"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
)

export const RouteControls: FC = () => {
  const { state, actions } = useExplorer()
  const initAndCloseEnabled = useFeatureFlag(
    FEATURE_FLAGS.FLIGHT_MODE_INIT_AND_CLOSE_WAYPOINTS_ENABLED,
  )
  const {
    flightModeOpen,
    showingInitialStop,
    isPlaying,
    activeLegIndex,
    totalLegs,
    currentLegLabel,
  } = state

  const maxLegIndex = Math.max(0, totalLegs - 1)
  const isFirstLeg = activeLegIndex <= 0
  const isLastLeg = activeLegIndex >= maxLegIndex

  const handleOpenFlightMode = (): void => {
    actions.openFlightMode(initAndCloseEnabled)
  }

  const handleSliderChange = (event: ChangeEvent<HTMLInputElement>): void => {
    actions.goToLeg(Number(event.target.value))
  }

  return (
    <div
      className="route-controls"
      role="region"
      aria-label="Control de modo vuelo"
    >
      {!flightModeOpen ? (
        <button
          type="button"
          className="route-btn route-btn-primary"
          data-testid="route-open-btn"
          onClick={handleOpenFlightMode}
        >
          <PlaneIcon />
          <span>Modo vuelo</span>
        </button>
      ) : (
        <div className="flight-dock" data-testid="flight-dock">
          <div className="flight-dock-header">
            <div
              className="route-leg-badge"
              role="status"
              aria-live="polite"
              data-testid="route-leg-badge"
            >
              <span className="route-leg-dot" aria-hidden="true" />
              <span className="route-leg-counter">
                {totalLegs > 0
                  ? `${showingInitialStop ? 0 : activeLegIndex + 1} / ${totalLegs}`
                  : '0 / 0'}
              </span>
              {currentLegLabel && (
                <span className="route-leg-text">{currentLegLabel}</span>
              )}
            </div>
            <button
              type="button"
              className="flight-icon-btn flight-close-btn"
              aria-label="Cerrar modo vuelo"
              data-testid="route-close-btn"
              onClick={actions.closeFlightMode}
            >
              <CloseIcon />
            </button>
          </div>

          <div className="flight-dock-body">
            <div className="flight-transport">
              <button
                type="button"
                className="flight-icon-btn"
                aria-label="Salto anterior"
                data-testid="route-prev-btn"
                disabled={isFirstLeg || showingInitialStop}
                onClick={actions.prevLeg}
              >
                <ChevronIcon direction="prev" />
              </button>
              <button
                type="button"
                className={`flight-play-btn ${isPlaying ? 'is-playing' : ''}`}
                aria-label={
                  isPlaying ? 'Pausar película' : 'Reproducir película'
                }
                data-testid="route-play-btn"
                onClick={actions.togglePlay}
              >
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </button>
              <button
                type="button"
                className="flight-icon-btn"
                aria-label="Siguiente salto"
                data-testid="route-next-btn"
                disabled={totalLegs === 0 || (!showingInitialStop && isLastLeg)}
                onClick={actions.nextLeg}
              >
                <ChevronIcon direction="next" />
              </button>
            </div>

            <input
              type="range"
              className="flight-slider"
              min={0}
              max={maxLegIndex}
              step={1}
              value={Math.min(activeLegIndex, maxLegIndex)}
              disabled={totalLegs <= 1}
              aria-label="Seleccionar salto de la ruta"
              data-testid="route-leg-slider"
              onChange={handleSliderChange}
            />
          </div>
        </div>
      )}
    </div>
  )
}
