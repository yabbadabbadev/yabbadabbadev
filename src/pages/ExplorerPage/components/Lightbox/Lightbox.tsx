import { useId, type FC, type MouseEvent } from 'react'

import { useExplorer } from '../ExplorerProvider'

import './Lightbox.css'

const CLOSED_BY_ANY_ATTR: Record<string, string> = { closedby: 'any' }

export const Lightbox: FC = () => {
  const { state, actions, meta } = useExplorer()
  const titleId = useId()

  const formatDate = (dateStr: string): string => {
    const d = new Date(dateStr)
    return d.toLocaleDateString('es-ES', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  const handleCloseDialog = (): void => {
    meta.dialogRef.current?.close()
    actions.setSelectedPhoto(null)
    if (meta.mapInstance.current && meta.lastMapStateRef.current) {
      meta.mapInstance.current.setView(
        meta.lastMapStateRef.current.center,
        meta.lastMapStateRef.current.zoom,
        { animate: true },
      )
      meta.lastMapStateRef.current = null
    }
  }

  // Fallback light-dismiss for browsers without native <dialog closedby="any"> (e.g. Safari)
  const handleDialogClick = (event: MouseEvent<HTMLDialogElement>): void => {
    const dialog = meta.dialogRef.current
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return
    if (event.target !== dialog) return

    const rect = dialog.getBoundingClientRect()
    const isInsideDialog =
      rect.top <= event.clientY &&
      event.clientY <= rect.top + rect.height &&
      rect.left <= event.clientX &&
      event.clientX <= rect.left + rect.width

    if (!isInsideDialog) {
      handleCloseDialog()
    }
  }

  return (
    <dialog
      ref={meta.dialogRef}
      {...CLOSED_BY_ANY_ATTR}
      aria-labelledby={state.selectedPhoto ? titleId : undefined}
      onClose={handleCloseDialog}
      onClick={handleDialogClick}
      className="lightbox-dialog"
    >
      {state.selectedPhoto ? (
        <div className="lightbox-wrapper polaroid-frame">
          <div className="polaroid-photo-frame">
            <img
              src={state.selectedPhoto.display}
              alt={state.selectedPhoto.place || state.selectedPhoto.filename}
              fetchPriority="high"
              className="lightbox-img"
            />
            <button
              type="button"
              onClick={handleCloseDialog}
              className="lightbox-close-btn"
              aria-label="Cerrar"
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.25"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="polaroid-caption">
            <h2 id={titleId} className="polaroid-place">
              {state.selectedPhoto.place || state.selectedPhoto.filename}
            </h2>
            {state.selectedPhoto.comment ? (
              <p className="polaroid-comment">{state.selectedPhoto.comment}</p>
            ) : null}
          </div>

          <div className="polaroid-stamp">
            <div className="polaroid-stamp-meta">
              <span className="polaroid-date">
                Capturada el {formatDate(state.selectedPhoto.date)}
              </span>
              <div className="polaroid-coords">
                <span className="polaroid-coord-item">
                  <span className="polaroid-label">Lat</span>
                  <span className="polaroid-value">
                    {state.selectedPhoto.lat.toFixed(6)}
                  </span>
                </span>
                <span className="polaroid-coord-sep" aria-hidden="true">
                  ·
                </span>
                <span className="polaroid-coord-item">
                  <span className="polaroid-label">Lon</span>
                  <span className="polaroid-value">
                    {state.selectedPhoto.lon.toFixed(6)}
                  </span>
                </span>
              </div>
            </div>

            <a
              href={`https://www.google.com/maps/search/?api=1&query=${state.selectedPhoto.lat},${state.selectedPhoto.lon}`}
              target="_blank"
              rel="noopener noreferrer"
              className="lightbox-maps-link"
            >
              Ver en Google Maps
            </a>
          </div>
        </div>
      ) : null}
    </dialog>
  )
}
