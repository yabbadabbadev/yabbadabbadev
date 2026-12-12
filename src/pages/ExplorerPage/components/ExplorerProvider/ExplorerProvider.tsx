import type L from 'leaflet'
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type FC,
  type ReactNode,
} from 'react'

import type { PhotoMetadata } from '../../../../types'
import type {
  ExplorerActions,
  ExplorerContextValue,
  ExplorerMeta,
  ExplorerState,
} from './types'

const ExplorerContext = createContext<ExplorerContextValue | null>(null)

export const ExplorerProvider: FC<{ children: ReactNode }> = ({ children }) => {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstance = useRef<L.Map | null>(null)
  const markersRef = useRef<{ [key: string]: L.Marker }>({})
  const boundsRef = useRef<L.LatLngBounds | null>(null)
  const lastMapStateRef = useRef<{ center: L.LatLng; zoom: number } | null>(
    null,
  )
  const dialogRef = useRef<HTMLDialogElement>(null)

  const [selectedPhoto, setSelectedPhotoState] = useState<PhotoMetadata | null>(
    null,
  )
  const [flightModeOpen, setFlightModeOpen] = useState<boolean>(false)
  const [isPlaying, setIsPlayingState] = useState<boolean>(false)
  const [activeLegIndex, setActiveLegIndex] = useState<number>(0)
  const [legPlayRequestId, setLegPlayRequestId] = useState<number>(0)
  const [totalLegs, setTotalLegsState] = useState<number>(0)
  const [currentLegLabel, setCurrentLegLabel] = useState<string | null>(null)

  const totalLegsRef = useRef<number>(0)
  const activeLegRef = useRef<number>(0)
  const isPlayingRef = useRef<boolean>(false)

  const setTotalLegs = useCallback((count: number): void => {
    const safeCount = Math.max(0, count)
    totalLegsRef.current = safeCount
    setTotalLegsState(safeCount)
  }, [])

  const setIsPlaying = useCallback((playing: boolean): void => {
    isPlayingRef.current = playing
    setIsPlayingState(playing)
  }, [])

  const openFlightMode = useCallback((): void => {
    setFlightModeOpen(true)
    activeLegRef.current = 0
    setActiveLegIndex(0)
    isPlayingRef.current = true
    setIsPlayingState(true)
    setLegPlayRequestId((n) => n + 1)
  }, [])

  const closeFlightMode = useCallback((): void => {
    setFlightModeOpen(false)
    isPlayingRef.current = false
    setIsPlayingState(false)
    setCurrentLegLabel(null)
  }, [])

  const goToLeg = useCallback((index: number): void => {
    const maxIndex = Math.max(0, totalLegsRef.current - 1)
    const target = Math.min(maxIndex, Math.max(0, index))
    activeLegRef.current = target
    setActiveLegIndex(target)
    setLegPlayRequestId((n) => n + 1)
  }, [])

  const nextLeg = useCallback(
    (): void => goToLeg(activeLegRef.current + 1),
    [goToLeg],
  )
  const prevLeg = useCallback(
    (): void => goToLeg(activeLegRef.current - 1),
    [goToLeg],
  )

  const togglePlay = useCallback((): void => {
    if (isPlayingRef.current) {
      isPlayingRef.current = false
      setIsPlayingState(false)
      return
    }
    const maxIndex = Math.max(0, totalLegsRef.current - 1)
    if (activeLegRef.current >= maxIndex && maxIndex > 0) {
      activeLegRef.current = 0
      setActiveLegIndex(0)
    }
    isPlayingRef.current = true
    setIsPlayingState(true)
    setLegPlayRequestId((n) => n + 1)
  }, [])

  const setSelectedPhoto = useCallback((photo: PhotoMetadata | null): void => {
    setSelectedPhotoState(photo)
    if (photo !== null && isPlayingRef.current) {
      isPlayingRef.current = false
      setIsPlayingState(false)
    }
  }, [])

  const state: ExplorerState = useMemo(
    () => ({
      selectedPhoto,
      flightModeOpen,
      isPlaying,
      activeLegIndex,
      legPlayRequestId,
      totalLegs,
      currentLegLabel,
    }),
    [
      selectedPhoto,
      flightModeOpen,
      isPlaying,
      activeLegIndex,
      legPlayRequestId,
      totalLegs,
      currentLegLabel,
    ],
  )

  const actions: ExplorerActions = useMemo(
    () => ({
      setSelectedPhoto,
      openFlightMode,
      closeFlightMode,
      togglePlay,
      setIsPlaying,
      goToLeg,
      nextLeg,
      prevLeg,
      setTotalLegs,
      setCurrentLegLabel,
    }),
    [
      setSelectedPhoto,
      openFlightMode,
      closeFlightMode,
      togglePlay,
      setIsPlaying,
      goToLeg,
      nextLeg,
      prevLeg,
      setTotalLegs,
    ],
  )

  const meta: ExplorerMeta = useMemo(
    () => ({
      mapInstance,
      markersRef,
      boundsRef,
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

// oxlint-disable-next-line react/only-export-components
export const useExplorer = (): ExplorerContextValue => {
  const context = useContext(ExplorerContext)
  if (!context) {
    throw new Error('useExplorer must be used within an ExplorerProvider')
  }
  return context
}
