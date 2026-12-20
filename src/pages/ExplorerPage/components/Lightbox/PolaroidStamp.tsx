import type { ReactElement } from 'react'

import type { PhotoMetadata } from '@/types'

const formatDate = (dateStr: string): string =>
  new Date(dateStr).toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

interface PolaroidStampProps {
  photo: PhotoMetadata
}

export const PolaroidStamp = ({ photo }: PolaroidStampProps): ReactElement => (
  <div className="polaroid-stamp">
    <div className="polaroid-stamp-meta">
      <span className="polaroid-date">
        Capturada el {formatDate(photo.date)}
      </span>
      <div className="polaroid-coords">
        <span className="polaroid-coord-item">
          <span className="polaroid-label">Lat</span>
          <span className="polaroid-value">{photo.lat.toFixed(6)}</span>
        </span>
        <span className="polaroid-coord-sep" aria-hidden="true">
          ·
        </span>
        <span className="polaroid-coord-item">
          <span className="polaroid-label">Lon</span>
          <span className="polaroid-value">{photo.lon.toFixed(6)}</span>
        </span>
      </div>
    </div>

    <a
      href={`https://www.google.com/maps/search/?api=1&query=${photo.lat},${photo.lon}`}
      target="_blank"
      rel="noopener noreferrer"
      className="lightbox-maps-link"
    >
      Ver en Google Maps
    </a>
  </div>
)
