import {
  createContext,
  useCallback,
  useContext,
  useState,
  useMemo,
  useRef,
  type FC,
  type ReactNode,
} from 'react'
import type { PhotoMetadata } from '../../../../types'
import type {
  ExplorerContextValue,
  ExplorerState,
  ExplorerActions,
  ExplorerMeta,
  RouteStatus,
} from './types'
import type L from 'leaflet'

const ExplorerContext = createContext<ExplorerContextValue | null>(null)

export const ExplorerProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<L.Map | null>(null)
  const markersRef = useRef<{ [key: string]: L.Marker }>({})
  const boundsRef = useRef<L.LatLngBounds | null>(null)
  const lastMapStateRef = useRef<{ center: L.LatLng; zoom: number } | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const routeStatusRef = useRef<RouteStatus>('idle')

  const [selectedPhoto, setSelectedPhotoState] = useState<PhotoMetadata | null>(null)
  const [routeStatus, setRouteStatusState] = useState<RouteStatus>('idle')
  const [currentLegLabel, setCurrentLegLabelState] = useState<string | null>(null)

  const setRouteStatus = useCallback((status: RouteStatus): void => {
    routeStatusRef.current = status
    setRouteStatusState(status)
  }, [])

  const setCurrentLegLabel = useCallback((label: string | null): void => {
    setCurrentLegLabelState(label)
  }, [])

  const startRoute = useCallback((): void => {
    routeStatusRef.current = 'playing'
    setRouteStatusState('playing')
    setCurrentLegLabelState(null)
  }, [])

  const stopRoute = useCallback((): void => {
    routeStatusRef.current = 'idle'
    setRouteStatusState('idle')
    setCurrentLegLabelState(null)
  }, [])

  const clearRoute = useCallback((): void => {
    routeStatusRef.current = 'idle'
    setRouteStatusState('idle')
    setCurrentLegLabelState(null)
  }, [])

  const setSelectedPhoto = useCallback((photo: PhotoMetadata | null): void => {
    setSelectedPhotoState(photo)
    if (photo !== null && routeStatusRef.current === 'playing') {
      routeStatusRef.current = 'idle'
      setRouteStatusState('idle')
      setCurrentLegLabelState(null)
    }
  }, [])

  const state: ExplorerState = useMemo(
    () => ({
      selectedPhoto,
      routeStatus,
      currentLegLabel,
    }),
    [selectedPhoto, routeStatus, currentLegLabel]
  )

  const actions: ExplorerActions = useMemo(
    () => ({
      setSelectedPhoto,
      startRoute,
      stopRoute,
      clearRoute,
      setRouteStatus,
      setCurrentLegLabel,
    }),
    [setSelectedPhoto, startRoute, stopRoute, clearRoute, setRouteStatus, setCurrentLegLabel]
  )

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
