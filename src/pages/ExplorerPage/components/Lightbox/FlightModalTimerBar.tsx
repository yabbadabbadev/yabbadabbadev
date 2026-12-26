import type { ReactElement } from 'react'

interface FlightModalTimerBarProps {
  progress: number
  paused: boolean
}

export const FlightModalTimerBar = ({
  progress,
  paused,
}: FlightModalTimerBarProps): ReactElement => {
  const clamped = Math.min(1, Math.max(0, progress))
  const percent = Math.round(clamped * 100)

  return (
    <div
      className={`flight-modal-timer-track${paused ? ' is-paused' : ''}`}
      role="progressbar"
      aria-label="Tiempo restante antes del siguiente destino"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={paused ? `${percent}% (en pausa)` : `${percent}%`}
    >
      <div
        className="flight-modal-timer-fill"
        style={{ transform: `scaleX(${clamped})` }}
      />
    </div>
  )
}
