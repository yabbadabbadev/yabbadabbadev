import {
  useCallback,
  useId,
  useState,
  type MouseEvent,
  type ReactElement,
  type TransitionEvent,
} from 'react'

import { useAutoAdvanceTimer } from '@/hooks/useAutoAdvanceTimer'
import type { PhotoMetadata } from '@/types'

import { useExplorer } from '../ExplorerProvider'
import { FlightModalTimerBar } from './FlightModalTimerBar'
import { LightboxCloseButton } from './LightboxCloseButton'
import { PolaroidStamp } from './PolaroidStamp'
import { useFlightModalPause } from './useFlightModalPause'

import './Lightbox.css'

const CLOSED_BY_ANY_ATTR: Record<string, string> = { closedby: 'any' }
const FLIGHT_MODAL_DURATION_MS = 5000

const isOutsideDialogBounds = (
  dialog: HTMLDialogElement,
  clientX: number,
  clientY: number,
): boolean => {
  const rect = dialog.getBoundingClientRect()
  return !(
    rect.top <= clientY &&
    clientY <= rect.top + rect.height &&
    rect.left <= clientX &&
    clientX <= rect.left + rect.width
  )
}

export const Lightbox = (): ReactElement => {
  const { state, actions, meta } = useExplorer()
  const titleId = useId()
  const [closingPhoto, setClosingPhoto] = useState<PhotoMetadata | null>(null)
  const displayedPhoto = state.selectedPhoto ?? closingPhoto
  const isFlightAuto =
    state.selectedPhoto !== null && state.photoModalSource === 'flight-auto'
  const autoModalSessionKey = state.selectedPhoto
    ? `${state.selectedPhoto.id}:${state.legPlayRequestId}`
    : null

  const { isPaused, wrapperHandlers, handleDialogKeyDown } =
    useFlightModalPause({
      active: isFlightAuto,
      resetKey: autoModalSessionKey,
    })

  const handleTimerComplete = useCallback((): void => {
    if (state.selectedPhoto) setClosingPhoto(state.selectedPhoto)
    actions.completeFlightModal()
  }, [actions, state.selectedPhoto])

  const { progress } = useAutoAdvanceTimer({
    active: isFlightAuto,
    durationMs: FLIGHT_MODAL_DURATION_MS,
    paused: isPaused,
    resetKey: autoModalSessionKey,
    onComplete: handleTimerComplete,
  })

  const handleCloseDialog = useCallback((): void => {
    if (!state.selectedPhoto) return
    setClosingPhoto(state.selectedPhoto)

    if (state.photoModalSource === 'flight-auto') {
      actions.completeFlightModal()
      return
    }

    if (meta.dialogRef.current?.open) meta.dialogRef.current.close()
    actions.setSelectedPhoto(null)
    if (meta.mapInstance.current && meta.lastMapStateRef.current) {
      meta.mapInstance.current.setView(
        meta.lastMapStateRef.current.center,
        meta.lastMapStateRef.current.zoom,
        { animate: true },
      )
      meta.lastMapStateRef.current = null
    }
  }, [state.selectedPhoto, state.photoModalSource, actions, meta])

  const handleTransitionEnd = (
    event: TransitionEvent<HTMLDialogElement>,
  ): void => {
    if (event.target === meta.dialogRef.current && !meta.dialogRef.current.open)
      setClosingPhoto(null)
  }

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari)
  const handleDialogClick = (event: MouseEvent<HTMLDialogElement>): void => {
    const dialog = meta.dialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
    if (event.target !== dialog) return
    if (isOutsideDialogBounds(dialog, event.clientX, event.clientY)) {
      handleCloseDialog()
    }
  }

  return (
    <dialog
      ref={meta.dialogRef}
      {...CLOSED_BY_ANY_ATTR}
      aria-labelledby={displayedPhoto ? titleId : undefined}
      onClose={handleCloseDialog}
      onClick={handleDialogClick}
      onKeyDown={handleDialogKeyDown}
      onTransitionEnd={handleTransitionEnd}
      className="lightbox-dialog"
    >
      {displayedPhoto ? (
        <div className="lightbox-wrapper polaroid-frame" {...wrapperHandlers}>
          <div className="polaroid-photo-frame">
            {isFlightAuto ? (
              <FlightModalTimerBar progress={progress} paused={isPaused} />
            ) : null}
            <img
              src={displayedPhoto.display}
              alt={displayedPhoto.place || displayedPhoto.filename}
              fetchPriority="high"
              className="lightbox-img"
            />
            <LightboxCloseButton onClick={handleCloseDialog} />
          </div>

          <div className="polaroid-caption">
            <h2 id={titleId} className="polaroid-place">
              {displayedPhoto.place || displayedPhoto.filename}
            </h2>
            {displayedPhoto.comment ? (
              <p className="polaroid-comment">{displayedPhoto.comment}</p>
            ) : null}
          </div>

          <PolaroidStamp photo={displayedPhoto} />
        </div>
      ) : null}
    </dialog>
  )
}
