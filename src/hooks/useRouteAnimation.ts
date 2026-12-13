import L from 'leaflet'
import { useCallback, useEffect, useMemo, useRef } from 'react'

import { FEATURE_FLAGS, useFeatureFlag } from '../featureFlags'
import { useExplorer } from '../pages/ExplorerPage/components/ExplorerProvider'
import type { PhotoMetadata } from '../types'
import {
  buildChronologicalStops,
  buildRouteLegs,
  calculateBearing,
  computeFlightZoomProfile,
  computeLegDurationMs,
  evaluateFlightFrame,
  sampleArcPoint,
} from '../utils/routeGeometry'
import {
  ROUTE_POLYLINE_OPTIONS,
  createPlaneIcon,
  createStopDot,
  setActivePinHighlight,
  updatePlaneTransform,
} from './routeLayers'

const ARC_STEPS = 96
const LANDING_PAUSE_MS = 1300
const ARRIVAL_MODAL_DELAY_MS = 500
const REDUCED_MOTION_MAX_ZOOM = 13.5

const getLegFramePadding = (
  containerWidth: number,
): { topLeft: L.PointTuple; bottomRight: L.PointTuple; bounds: L.Point } =>
  containerWidth < 640
    ? { topLeft: [48, 84], bottomRight: [48, 148], bounds: L.point(96, 232) }
    : { topLeft: [80, 90], bottomRight: [80, 130], bounds: L.point(160, 220) }

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

export const useRouteAnimation = (photos: PhotoMetadata[]): void => {
  const { state, actions, meta } = useExplorer()
  const rafIdRef = useRef<number | null>(null)
  const landingTimerRef = useRef<number | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const wasOpenRef = useRef<boolean>(false)
  const isPlayingRef = useRef<boolean>(state.isPlaying)
  const autoModalEnabled = useFeatureFlag(
    FEATURE_FLAGS.FLIGHT_MODE_AUTO_MODAL_ENABLED,
  )
  const autoModalEnabledRef = useRef<boolean>(autoModalEnabled)

  isPlayingRef.current = state.isPlaying
  autoModalEnabledRef.current = autoModalEnabled

  const photosById = useMemo(
    () => new Map(photos.map((photo) => [photo.id, photo])),
    [photos],
  )

  const legs = useMemo(
    () => buildRouteLegs(buildChronologicalStops(photos), ARC_STEPS),
    [photos],
  )

  useEffect(() => {
    actions.setTotalLegs(legs.length)
  }, [legs.length, actions])

  const cleanupAnimation = useCallback((): void => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
    if (landingTimerRef.current !== null) {
      window.clearTimeout(landingTimerRef.current)
      landingTimerRef.current = null
    }
    if (layerGroupRef.current) {
      layerGroupRef.current.remove()
      layerGroupRef.current = null
    }
    setActivePinHighlight(null)
  }, [])

  useEffect(() => cleanupAnimation, [cleanupAnimation])

  useEffect(() => {
    const map = meta.mapInstance.current
    if (!state.flightModeOpen) {
      cleanupAnimation()
      if (wasOpenRef.current && map && meta.boundsRef.current) {
        map.fitBounds(meta.boundsRef.current, { padding: [50, 50] })
      }
      wasOpenRef.current = false
      return
    }

    wasOpenRef.current = true
    if (!map || legs.length === 0) return

    const leg = legs[Math.min(state.activeLegIndex, legs.length - 1)]
    if (!leg) return

    cleanupAnimation()
    actions.setCurrentLegLabel(leg.label)

    const routeGroup = L.layerGroup().addTo(map)
    layerGroupRef.current = routeGroup

    const minZoom =
      typeof map.getMinZoom === 'function' ? map.getMinZoom() : 1.75
    const legBounds = L.latLngBounds(leg.arc)
    const boundsCenter = legBounds.getCenter()
    const {
      topLeft,
      bottomRight,
      bounds: boundsPadding,
    } = getLegFramePadding(
      map.getSize().x || map.getContainer().clientWidth || window.innerWidth,
    )
    const rawFitZoom = map.getBoundsZoom(legBounds, false, boundsPadding)
    const profile = computeFlightZoomProfile({
      distanceKm: leg.distanceKm,
      minZoom,
      fitZoom: Number.isFinite(rawFitZoom) ? rawFitZoom : minZoom,
    })

    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      L.polyline(leg.arc, ROUTE_POLYLINE_OPTIONS).addTo(routeGroup)
      createStopDot(leg.from).addTo(routeGroup)
      createStopDot(leg.to).addTo(routeGroup)
      setActivePinHighlight(leg.to.id)
      map.fitBounds(legBounds, {
        paddingTopLeft: topLeft,
        paddingBottomRight: bottomRight,
        maxZoom: REDUCED_MOTION_MAX_ZOOM,
        animate: false,
      })
      return
    }

    const polyline = L.polyline(
      [[leg.from.lat, leg.from.lon]],
      ROUTE_POLYLINE_OPTIONS,
    ).addTo(routeGroup)
    createStopDot(leg.from).addTo(routeGroup)

    const initialBearing = calculateBearing(leg.from, leg.to)
    const planeMarker = L.marker([leg.from.lat, leg.from.lon], {
      icon: createPlaneIcon(initialBearing),
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(routeGroup)

    const startZoom = map.getZoom()
    const durationMs = computeLegDurationMs(leg.distanceKm)
    let startTime: number | null = null

    const step = (timestamp: number): void => {
      if (startTime === null) startTime = timestamp
      const rawProgress = Math.min(1, (timestamp - startTime) / durationMs)
      const eased = easeInOutCubic(rawProgress)
      const sample = sampleArcPoint(leg.arc, eased)
      const frame = evaluateFlightFrame({
        progress: rawProgress,
        profile,
        startZoom,
        minZoom,
      })

      polyline.setLatLngs(sample.drawnPoints)
      planeMarker.setLatLng(sample.point)
      updatePlaneTransform(planeMarker, {
        bearing: sample.bearing,
        altitude: frame.altitude,
        bankDeg: sample.bankDeg,
      })

      const cameraCenter: [number, number] = profile.isShortHop
        ? [
            boundsCenter.lat * 0.7 + sample.point[0] * 0.3,
            boundsCenter.lng * 0.7 + sample.point[1] * 0.3,
          ]
        : sample.point
      map.setView(cameraCenter, frame.zoom, { animate: false })

      if (rawProgress < 1) {
        rafIdRef.current = window.requestAnimationFrame(step)
        return
      }

      rafIdRef.current = null
      createStopDot(leg.to).addTo(routeGroup)
      setActivePinHighlight(leg.to.id)

      const destinationPhoto = photosById.get(leg.to.id)
      const shouldOpenAutoModal =
        autoModalEnabledRef.current && destinationPhoto !== undefined

      landingTimerRef.current = window.setTimeout(
        () => {
          landingTimerRef.current = null
          if (!isPlayingRef.current) return
          if (shouldOpenAutoModal && destinationPhoto) {
            actions.openFlightArrivalModal(destinationPhoto)
            return
          }
          if (leg.index + 1 < legs.length) {
            actions.goToLeg(leg.index + 1)
          } else {
            actions.setIsPlaying(false)
          }
        },
        shouldOpenAutoModal ? ARRIVAL_MODAL_DELAY_MS : LANDING_PAUSE_MS,
      )
    }

    rafIdRef.current = window.requestAnimationFrame(step)
  }, [
    state.flightModeOpen,
    state.activeLegIndex,
    state.legPlayRequestId,
    legs,
    photosById,
    actions,
    meta,
    cleanupAnimation,
  ])
}
