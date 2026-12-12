import type React from 'react'
import type { PhotoMetadata } from '../../../../types'
import type L from 'leaflet'

export type RouteStatus = 'idle' | 'playing' | 'completed'

export interface ExplorerState {
  selectedPhoto: PhotoMetadata | null
  routeStatus: RouteStatus
  currentLegLabel: string | null
}

export interface ExplorerActions {
  setSelectedPhoto: (photo: PhotoMetadata | null) => void
  startRoute: () => void
  stopRoute: () => void
  clearRoute: () => void
  setRouteStatus: (status: RouteStatus) => void
  setCurrentLegLabel: (label: string | null) => void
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
