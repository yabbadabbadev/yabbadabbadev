import { useCallback, useRef, useState } from 'react'

export interface FlightModeController {
  flightModeOpen: boolean
  showingInitialStop: boolean
  isPlaying: boolean
  activeLegIndex: number
  legPlayRequestId: number
  totalLegs: number
  currentLegLabel: string | null
  openFlightMode: (withInitialStop?: boolean) => void
  closeFlightMode: () => void
  togglePlay: () => void
  setIsPlaying: (playing: boolean) => void
  goToLeg: (index: number) => void
  nextLeg: () => void
  prevLeg: () => void
  setTotalLegs: (count: number) => void
  setCurrentLegLabel: (label: string | null) => void
  isFlightPlaying: () => boolean
  pauseIfPlaying: () => void
  advanceOrFinishLeg: () => void
}

export const useFlightModeController = (
  onCloseAutoModal: () => void,
): FlightModeController => {
  const [flightModeOpen, setFlightModeOpenState] = useState<boolean>(false)
  const [showingInitialStop, setShowingInitialStopState] =
    useState<boolean>(false)
  const [isPlaying, setIsPlayingState] = useState<boolean>(false)
  const [activeLegIndex, setActiveLegIndex] = useState<number>(0)
  const [legPlayRequestId, setLegPlayRequestId] = useState<number>(0)
  const [totalLegs, setTotalLegsState] = useState<number>(0)
  const [currentLegLabel, setCurrentLegLabel] = useState<string | null>(null)

  const totalLegsRef = useRef<number>(0)
  const activeLegRef = useRef<number>(0)
  const isPlayingRef = useRef<boolean>(false)
  const flightModeOpenRef = useRef<boolean>(false)
  const showingInitialStopRef = useRef<boolean>(false)

  const setShowingInitialStop = useCallback((value: boolean): void => {
    showingInitialStopRef.current = value
    setShowingInitialStopState(value)
  }, [])

  const setTotalLegs = useCallback((count: number): void => {
    const safeCount = Math.max(0, count)
    totalLegsRef.current = safeCount
    setTotalLegsState(safeCount)
  }, [])

  const setIsPlaying = useCallback((playing: boolean): void => {
    isPlayingRef.current = playing
    setIsPlayingState(playing)
  }, [])

  const goToLeg = useCallback(
    (index: number): void => {
      onCloseAutoModal()
      setShowingInitialStop(false)
      const maxIndex = Math.max(0, totalLegsRef.current - 1)
      const target = Math.min(maxIndex, Math.max(0, index))
      activeLegRef.current = target
      setActiveLegIndex(target)
      setLegPlayRequestId((n) => n + 1)
    },
    [onCloseAutoModal, setShowingInitialStop],
  )

  const openFlightMode = useCallback(
    (withInitialStop = false): void => {
      setShowingInitialStop(withInitialStop)
      flightModeOpenRef.current = true
      setFlightModeOpenState(true)
      activeLegRef.current = 0
      setActiveLegIndex(0)
      isPlayingRef.current = true
      setIsPlayingState(true)
      setLegPlayRequestId((n) => n + 1)
    },
    [setShowingInitialStop],
  )

  const closeFlightMode = useCallback((): void => {
    onCloseAutoModal()
    setShowingInitialStop(false)
    flightModeOpenRef.current = false
    setFlightModeOpenState(false)
    isPlayingRef.current = false
    setIsPlayingState(false)
    setCurrentLegLabel(null)
  }, [onCloseAutoModal, setShowingInitialStop])

  const nextLeg = useCallback((): void => {
    if (showingInitialStopRef.current) {
      goToLeg(0)
      return
    }
    goToLeg(activeLegRef.current + 1)
  }, [goToLeg])

  const prevLeg = useCallback((): void => {
    setShowingInitialStop(false)
    goToLeg(activeLegRef.current - 1)
  }, [goToLeg, setShowingInitialStop])

  const togglePlay = useCallback((): void => {
    if (isPlayingRef.current) {
      onCloseAutoModal()
      setIsPlaying(false)
      return
    }
    const maxIndex = Math.max(0, totalLegsRef.current - 1)
    if (activeLegRef.current >= maxIndex && maxIndex > 0) {
      activeLegRef.current = 0
      setActiveLegIndex(0)
    }
    setIsPlaying(true)
    setLegPlayRequestId((n) => n + 1)
  }, [onCloseAutoModal, setIsPlaying])

  const isFlightPlaying = useCallback(
    (): boolean => flightModeOpenRef.current && isPlayingRef.current,
    [],
  )

  const pauseIfPlaying = useCallback((): void => {
    if (isPlayingRef.current) setIsPlaying(false)
  }, [setIsPlaying])

  const advanceOrFinishLeg = useCallback((): void => {
    if (!flightModeOpenRef.current || !isPlayingRef.current) return
    if (showingInitialStopRef.current) {
      if (totalLegsRef.current > 0) {
        goToLeg(0)
      } else {
        setShowingInitialStop(false)
        setIsPlaying(false)
      }
      return
    }
    if (activeLegRef.current + 1 < totalLegsRef.current) {
      goToLeg(activeLegRef.current + 1)
    } else {
      setIsPlaying(false)
    }
  }, [goToLeg, setIsPlaying, setShowingInitialStop])

  return {
    flightModeOpen,
    showingInitialStop,
    isPlaying,
    activeLegIndex,
    legPlayRequestId,
    totalLegs,
    currentLegLabel,
    openFlightMode,
    closeFlightMode,
    togglePlay,
    setIsPlaying,
    goToLeg,
    nextLeg,
    prevLeg,
    setTotalLegs,
    setCurrentLegLabel,
    isFlightPlaying,
    pauseIfPlaying,
    advanceOrFinishLeg,
  }
}
