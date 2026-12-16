import type React from 'react'
import { useCallback, useMemo, useRef, useState } from 'react'

import type { PhotoMetadata } from '@/types'

import type { ExplorerActions, ExplorerState, PhotoModalSource } from './types'
import { useFlightModeController } from './useFlightModeController'

interface ExplorerControllerResult {
  state: ExplorerState
  actions: ExplorerActions
}

export const useExplorerController = (
  dialogRef: React.RefObject<HTMLDialogElement | null>,
): ExplorerControllerResult => {
  const [selectedPhoto, setSelectedPhotoState] = useState<PhotoMetadata | null>(
    null,
  )
  const [photoModalSource, setPhotoModalSourceState] =
    useState<PhotoModalSource>(null)
  const photoModalSourceRef = useRef<PhotoModalSource>(null)

  const setPhotoModalSource = useCallback((source: PhotoModalSource): void => {
    photoModalSourceRef.current = source
    setPhotoModalSourceState(source)
  }, [])

  const closeAutoModalIfOpen = useCallback((): void => {
    if (photoModalSourceRef.current !== 'flight-auto') return
    setPhotoModalSource(null)
    setSelectedPhotoState(null)
    if (dialogRef.current?.open) dialogRef.current.close()
  }, [dialogRef, setPhotoModalSource])

  const {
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
  } = useFlightModeController(closeAutoModalIfOpen)

  const setSelectedPhoto = useCallback(
    (photo: PhotoMetadata | null): void => {
      setSelectedPhotoState(photo)
      setPhotoModalSource(photo !== null ? 'manual' : null)
      if (photo !== null) pauseIfPlaying()
    },
    [pauseIfPlaying, setPhotoModalSource],
  )

  const openFlightArrivalModal = useCallback(
    (photo: PhotoMetadata): void => {
      if (!isFlightPlaying()) return
      setPhotoModalSource('flight-auto')
      setSelectedPhotoState(photo)
    },
    [isFlightPlaying, setPhotoModalSource],
  )

  const completeFlightModal = useCallback((): void => {
    if (photoModalSourceRef.current !== 'flight-auto') return
    setPhotoModalSource(null)
    setSelectedPhotoState(null)
    if (dialogRef.current?.open) dialogRef.current.close()
    advanceOrFinishLeg()
  }, [advanceOrFinishLeg, dialogRef, setPhotoModalSource])

  const state: ExplorerState = useMemo(
    () => ({
      selectedPhoto,
      photoModalSource,
      flightModeOpen,
      showingInitialStop,
      isPlaying,
      activeLegIndex,
      legPlayRequestId,
      totalLegs,
      currentLegLabel,
    }),
    [
      selectedPhoto,
      photoModalSource,
      flightModeOpen,
      showingInitialStop,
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
      openFlightArrivalModal,
      completeFlightModal,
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
      openFlightArrivalModal,
      completeFlightModal,
      openFlightMode,
      closeFlightMode,
      togglePlay,
      setIsPlaying,
      goToLeg,
      nextLeg,
      prevLeg,
      setTotalLegs,
      setCurrentLegLabel,
    ],
  )

  return { state, actions }
}
