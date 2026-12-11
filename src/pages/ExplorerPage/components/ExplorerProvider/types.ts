import type React from 'react'
import type { PhotoMetadata } from '../../../../types'
import type L from 'leaflet'

export interface ExplorerState {
  selectedPhoto: PhotoMetadata | null
}

export interface ExplorerActions {
  setSelectedPhoto: (photo: PhotoMetadata | null) => void
}

export interface ExplorerMeta {
  mapInstance: React.MutableRefObject<L.Map | null>
  markersRef: React.MutableRefObject<{ [key: string]: L.Marker }>
  boundsRef: React.MutableRefObject<L.LatLngBounds | null>
  lastMapStateRef: React.MutableRefObject<{ center: L.LatLng; zoom: number } | null>
  dialogRef: React.RefObject<HTMLDialogElement | null>
  mapRef: React.RefObject<HTMLDivElement | null>
}

export interface ExplorerContextValue {
  state: ExplorerState
  actions: ExplorerActions
  meta: ExplorerMeta
}
