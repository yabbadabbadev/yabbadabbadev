import { createContext, useContext, useState, useMemo, useRef, type FC, type ReactNode } from 'react'
import type { PhotoMetadata } from '../../../../types'
import type { ExplorerContextValue, ExplorerState, ExplorerActions, ExplorerMeta } from './types'
import type L from 'leaflet'

const ExplorerContext = createContext<ExplorerContextValue | null>(null)

export const ExplorerProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<L.Map | null>(null)
  const markersRef = useRef<{ [key: string]: L.Marker }>({})
  const boundsRef = useRef<L.LatLngBounds | null>(null)
  const lastMapStateRef = useRef<{ center: L.LatLng; zoom: number } | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)

  const [selectedPhoto, setSelectedPhoto] = useState<PhotoMetadata | null>(null)

  const state: ExplorerState = useMemo(() => ({
    selectedPhoto
  }), [selectedPhoto])

  const actions: ExplorerActions = useMemo(() => ({
    setSelectedPhoto
  }), [])

  const meta: ExplorerMeta = useMemo(() => ({
    mapInstance,
    markersRef,
    boundsRef,
    lastMapStateRef,
    dialogRef,
    mapRef
  }), [])

  const contextValue: ExplorerContextValue = useMemo(() => ({
    state,
    actions,
    meta
  }), [state, actions, meta])

  return (
    <ExplorerContext.Provider value={contextValue}>
      {children}
    </ExplorerContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useExplorer = (): ExplorerContextValue => {
  const context = useContext(ExplorerContext)
  if (!context) {
    throw new Error('useExplorer must be used within an ExplorerProvider')
  }
  return context
}
