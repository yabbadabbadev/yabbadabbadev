import type { FC } from 'react'
import { useExplorer } from '../ExplorerProvider'
import './RouteControls.css'

const PlaneIcon: FC = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M12 2L13.8 8.6L21 11.4V13.6L13.6 12.2L13.2 18.2L16.5 20.1V21.8L12 20.7L7.5 21.8V20.1L10.8 18.2L10.4 12.2L3 13.6V11.4L10.2 8.6L12 2Z" />
  </svg>
)

const StopIcon: FC = () => (
  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
    <rect x="5" y="5" width="14" height="14" rx="2" />
  </svg>
)

const ReplayIcon: FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="15"
    height="15"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
)

const ClearIcon: FC = () => (
  <svg
    viewBox="0 0 24 24"
    width="14"
    height="14"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    aria-hidden="true"
  >
    <path d="M18 6L6 18M6 6l12 12" />
  </svg>
)

export const RouteControls: FC = () => {
  const { state, actions } = useExplorer()
  const { routeStatus, currentLegLabel } = state

  const handlePrimaryClick = (): void => {
    if (routeStatus === 'playing') {
      actions.stopRoute()
    } else {
      actions.startRoute()
    }
  }

  const primaryLabel =
    routeStatus === 'playing'
      ? 'Detener ruta'
      : routeStatus === 'completed'
        ? 'Repetir ruta'
        : 'Iniciar ruta'

  return (
    <div className="route-controls" role="region" aria-label="Control de ruta de expedición">
      {routeStatus === 'playing' && currentLegLabel && (
        <div
          className="route-leg-badge"
          role="status"
          aria-live="polite"
          data-testid="route-leg-badge"
        >
          <span className="route-leg-dot" aria-hidden="true" />
          <span className="route-leg-text">{currentLegLabel}</span>
        </div>
      )}

      <div className="route-controls-actions">
        <button
          type="button"
          className={`route-btn route-btn-primary ${routeStatus === 'playing' ? 'is-playing' : ''}`}
          data-testid="route-toggle-btn"
          onClick={handlePrimaryClick}
        >
          {routeStatus === 'playing' ? (
            <StopIcon />
          ) : routeStatus === 'completed' ? (
            <ReplayIcon />
          ) : (
            <PlaneIcon />
          )}
          <span>{primaryLabel}</span>
        </button>

        {routeStatus === 'completed' && (
          <button
            type="button"
            className="route-btn route-btn-secondary"
            data-testid="route-clear-btn"
            onClick={actions.clearRoute}
          >
            <ClearIcon />
            <span>Limpiar</span>
          </button>
        )}
      </div>
    </div>
  )
}
