import type L from 'leaflet'
import type { MutableRefObject, RefObject } from 'react'

import type { PhotoMetadata } from '@/types'

export type PhotoModalSource = 'manual' | 'flight-auto' | null

export interface ExplorerState {
  selectedPhoto: PhotoMetadata | null
  photoModalSource: PhotoModalSource
  flightModeOpen: boolean
  showingInitialStop: boolean
  isPlaying: boolean
  activeLegIndex: number
  legPlayRequestId: number
  totalLegs: number
  currentLegLabel: string | null
}

export interface ExplorerActions {
  setSelectedPhoto: (photo: PhotoMetadata | null) => void
  openFlightArrivalModal: (photo: PhotoMetadata) => void
  completeFlightModal: () => void
  openFlightMode: () => void
  closeFlightMode: () => void
  togglePlay: () => void
  setIsPlaying: (playing: boolean) => void
  goToLeg: (index: number) => void
  nextLeg: () => void
  prevLeg: () => void
  setTotalLegs: (count: number) => void
  setCurrentLegLabel: (label: string | null) => void
}

export interface PendingFitRequest {
  bounds: L.LatLngBounds
  options: L.FitBoundsOptions
  paddingTotals: { horizontal: number; vertical: number }
}

export interface ExplorerMeta {
  mapInstance: MutableRefObject<L.Map | null>
  markersRef: MutableRefObject<{ [key: string]: L.Marker }>
  boundsRef: MutableRefObject<L.LatLngBounds | null>
  pendingFitRef: MutableRefObject<PendingFitRequest | null>
  lastMapStateRef: MutableRefObject<{
    center: L.LatLng
    zoom: number
  } | null>
  dialogRef: RefObject<HTMLDialogElement | null>
  mapRef: RefObject<HTMLDivElement | null>
}

export interface ExplorerContextValue {
  state: ExplorerState
  actions: ExplorerActions
  meta: ExplorerMeta
}
