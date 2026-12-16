import type L from 'leaflet'
import type React from 'react'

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
  openFlightMode: (withInitialStop?: boolean) => void
  closeFlightMode: () => void
  togglePlay: () => void
  setIsPlaying: (playing: boolean) => void
  goToLeg: (index: number) => void
  nextLeg: () => void
  prevLeg: () => void
  setTotalLegs: (count: number) => void
  setCurrentLegLabel: (label: string | null) => void
}

export interface ExplorerMeta {
  mapInstance: React.MutableRefObject<L.Map | null>
  markersRef: React.MutableRefObject<{ [key: string]: L.Marker }>
  boundsRef: React.MutableRefObject<L.LatLngBounds | null>
  lastMapStateRef: React.MutableRefObject<{
    center: L.LatLng
    zoom: number
  } | null>
  dialogRef: React.RefObject<HTMLDialogElement | null>
  mapRef: React.RefObject<HTMLDivElement | null>
}

export interface ExplorerContextValue {
  state: ExplorerState
  actions: ExplorerActions
  meta: ExplorerMeta
}
