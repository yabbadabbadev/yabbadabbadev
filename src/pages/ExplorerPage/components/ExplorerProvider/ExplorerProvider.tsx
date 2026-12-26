import type L from 'leaflet'
import { useMemo, useRef, type ReactElement, type ReactNode } from 'react'

import { ExplorerContext } from './context'
import type {
  ExplorerContextValue,
  ExplorerMeta,
  PendingFitRequest,
} from './types'
import { useExplorerController } from './useExplorerController'

export const ExplorerProvider = ({
  children,
}: {
  children: ReactNode
}): ReactElement => {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<L.Map | null>(null)
  const markersRef = useRef<{ [key: string]: L.Marker }>({})
  const boundsRef = useRef<L.LatLngBounds | null>(null)
  const pendingFitRef = useRef<PendingFitRequest | null>(null)
  const lastMapStateRef = useRef<{ center: L.LatLng; zoom: number } | null>(
    null,
  )
  const dialogRef = useRef<HTMLDialogElement>(null)

  const { state, actions } = useExplorerController(dialogRef)

  const meta: ExplorerMeta = useMemo(
    () => ({
      mapInstance,
      markersRef,
      boundsRef,
      pendingFitRef,
      lastMapStateRef,
      dialogRef,
      mapRef,
    }),
    [],
  )

  const contextValue = useMemo<ExplorerContextValue>(
    () => ({ state, actions, meta }),
    [state, actions, meta],
  )

  return (
    <ExplorerContext.Provider value={contextValue}>
      {children}
    </ExplorerContext.Provider>
  )
}
