import L from 'leaflet'
import { useCallback, useEffect, useMemo, useRef } from 'react'

import { useExplorer } from '@/pages/ExplorerPage/components/ExplorerProvider'
import type {
  ExplorerActions,
  PendingFitRequest,
} from '@/pages/ExplorerPage/components/ExplorerProvider/types'
import type { PhotoMetadata } from '@/types'
import { canFitBoundsInViewport } from '@/utils/mapViewport'
import {
  MAX_MICRO_HOP_ZOOM,
  MICRO_HOP_KM,
  buildChronologicalStops,
  buildRouteLegs,
  calculateBearing,
  computeFlightZoomProfile,
  computeLegDurationMs,
  evaluateFlightFrame,
  sampleArcPoint,
} from '@/utils/routeGeometry'
import type {
  FlightZoomProfile,
  RouteLeg,
  RouteStop,
} from '@/utils/routeGeometry'

import {
  ROUTE_POLYLINE_OPTIONS,
  createPlaneIcon,
  createStopDot,
  setActivePinHighlight,
  updatePlaneTransform,
} from './routeLayers'

const ARC_STEPS = 96
const ARRIVAL_MODAL_DELAY_MS = 500
const INITIAL_STOP_FOCUS_MS = 900
const INITIAL_STOP_ZOOM = 10.2
const REDUCED_MOTION_MAX_ZOOM = 13.5
const OVERVIEW_FIT_PADDING: [number, number] = [50, 50]
const OVERVIEW_FIT_PADDING_TOTALS = {
  horizontal: OVERVIEW_FIT_PADDING[0] * 2,
  vertical: OVERVIEW_FIT_PADDING[1] * 2,
}

type RefBox<T> = { current: T }

interface LegFramePadding {
  topLeft: L.PointTuple
  bottomRight: L.PointTuple
  bounds: L.Point
}

interface ArrivalTransitionParams {
  landingTimerRef: RefBox<number | null>
  isPlayingRef: RefBox<boolean>
  photo: PhotoMetadata | undefined
  nextLegIndex: number | null
  actions: Pick<
    ExplorerActions,
    'openFlightArrivalModal' | 'goToLeg' | 'setIsPlaying'
  >
}

interface InitialStopAnimationParams {
  map: L.Map
  stop: RouteStop
  photo: PhotoMetadata | undefined
  nextLegIndex: number | null
  rafIdRef: RefBox<number | null>
  landingTimerRef: RefBox<number | null>
  isPlayingRef: RefBox<boolean>
  actions: ExplorerActions
}

interface ReducedMotionLegParams {
  map: L.Map
  routeGroup: L.LayerGroup
  leg: RouteLeg
  legBounds: L.LatLngBounds
  framePadding: LegFramePadding
  pendingFitRef: RefBox<PendingFitRequest | null>
}

interface RouteLegAnimationParams {
  map: L.Map
  routeGroup: L.LayerGroup
  leg: RouteLeg
  boundsCenter: L.LatLng
  profile: FlightZoomProfile
  minZoom: number
  destinationPhoto: PhotoMetadata | undefined
  nextLegIndex: number | null
  rafIdRef: RefBox<number | null>
  landingTimerRef: RefBox<number | null>
  isPlayingRef: RefBox<boolean>
  actions: ExplorerActions
}

const applyOrDeferFitBounds = (
  map: L.Map,
  pendingFitRef: RefBox<PendingFitRequest | null>,
  bounds: L.LatLngBounds,
  options: L.FitBoundsOptions,
  paddingTotals: { horizontal: number; vertical: number },
): void => {
  const size = map.getSize()
  if (canFitBoundsInViewport(size.x, size.y, paddingTotals)) {
    pendingFitRef.current = null
    map.fitBounds(bounds, options)
    return
  }
  pendingFitRef.current = { bounds, options, paddingTotals }
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

const getLegFramePadding = (containerWidth: number): LegFramePadding =>
  containerWidth < 640
    ? { topLeft: [48, 84], bottomRight: [48, 148], bounds: L.point(96, 232) }
    : { topLeft: [80, 90], bottomRight: [80, 130], bounds: L.point(160, 220) }

const easeInOutCubic = (t: number): number =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

const scheduleArrivalTransition = ({
  landingTimerRef,
  isPlayingRef,
  photo,
  nextLegIndex,
  actions,
}: ArrivalTransitionParams): void => {
  landingTimerRef.current = window.setTimeout(() => {
    landingTimerRef.current = null
    if (!isPlayingRef.current) return
    if (photo) {
      actions.openFlightArrivalModal(photo)
      return
    }
    if (nextLegIndex !== null) {
      actions.goToLeg(nextLegIndex)
    } else {
      actions.setIsPlaying(false)
    }
  }, ARRIVAL_MODAL_DELAY_MS)
}

const animateInitialStop = ({
  map,
  stop,
  photo,
  nextLegIndex,
  rafIdRef,
  landingTimerRef,
  isPlayingRef,
  actions,
}: InitialStopAnimationParams): void => {
  const startCenter = map.getCenter()
  const startZoom = map.getZoom()
  let startTime: number | null = null

  const stepInitialFocus = (timestamp: number): void => {
    if (startTime === null) startTime = timestamp
    const rawProgress = Math.min(
      1,
      (timestamp - startTime) / INITIAL_STOP_FOCUS_MS,
    )
    const eased = easeInOutCubic(rawProgress)
    const lat = startCenter.lat + (stop.lat - startCenter.lat) * eased
    const lon = startCenter.lng + (stop.lon - startCenter.lng) * eased
    const zoom = startZoom + (INITIAL_STOP_ZOOM - startZoom) * eased

    map.setView([lat, lon], zoom, { animate: false })

    if (rawProgress < 1) {
      rafIdRef.current = window.requestAnimationFrame(stepInitialFocus)
      return
    }

    rafIdRef.current = null
    scheduleArrivalTransition({
      landingTimerRef,
      isPlayingRef,
      photo,
      nextLegIndex,
      actions,
    })
  }

  rafIdRef.current = window.requestAnimationFrame(stepInitialFocus)
}

const renderReducedMotionLeg = ({
  map,
  routeGroup,
  leg,
  legBounds,
  framePadding,
  pendingFitRef,
}: ReducedMotionLegParams): void => {
  L.polyline(leg.arc, ROUTE_POLYLINE_OPTIONS).addTo(routeGroup)
  createStopDot(leg.from).addTo(routeGroup)
  createStopDot(leg.to).addTo(routeGroup)
  setActivePinHighlight(leg.to.id)
  applyOrDeferFitBounds(
    map,
    pendingFitRef,
    legBounds,
    {
      paddingTopLeft: framePadding.topLeft,
      paddingBottomRight: framePadding.bottomRight,
      maxZoom: REDUCED_MOTION_MAX_ZOOM,
      animate: false,
    },
    {
      horizontal: framePadding.bounds.x,
      vertical: framePadding.bounds.y,
    },
  )
}

const animateRouteLeg = ({
  map,
  routeGroup,
  leg,
  boundsCenter,
  profile,
  minZoom,
  destinationPhoto,
  nextLegIndex,
  rafIdRef,
  landingTimerRef,
  isPlayingRef,
  actions,
}: RouteLegAnimationParams): void => {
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

    scheduleArrivalTransition({
      landingTimerRef,
      isPlayingRef,
      photo: destinationPhoto,
      nextLegIndex,
      actions,
    })
  }

  rafIdRef.current = window.requestAnimationFrame(step)
}

export const useRouteAnimation = (photos: PhotoMetadata[]): void => {
  const { state, actions, meta } = useExplorer()
  const rafIdRef = useRef<number | null>(null)
  const landingTimerRef = useRef<number | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)
  const wasOpenRef = useRef<boolean>(false)
  const isPlayingRef = useRef<boolean>(state.isPlaying)

  isPlayingRef.current = state.isPlaying

  const photosById = useMemo(
    () => new Map(photos.map((photo) => [photo.id, photo])),
    [photos],
  )
  const stops = useMemo(() => buildChronologicalStops(photos), [photos])
  const legs = useMemo(() => buildRouteLegs(stops, ARC_STEPS), [stops])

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
        applyOrDeferFitBounds(
          map,
          meta.pendingFitRef,
          meta.boundsRef.current,
          { padding: OVERVIEW_FIT_PADDING },
          OVERVIEW_FIT_PADDING_TOTALS,
        )
      }
      wasOpenRef.current = false
      return
    }

    wasOpenRef.current = true
    if (!map) return
    meta.pendingFitRef.current = null

    const reducedMotion = prefersReducedMotion()

    if (state.showingInitialStop) {
      const firstStop = stops[0]
      if (!firstStop) {
        cleanupAnimation()
        return
      }

      cleanupAnimation()
      actions.setCurrentLegLabel(
        `${firstStop.year} · ${firstStop.label} (Inicio)`,
      )

      const routeGroup = L.layerGroup().addTo(map)
      layerGroupRef.current = routeGroup
      createStopDot(firstStop).addTo(routeGroup)
      setActivePinHighlight(firstStop.id)

      if (reducedMotion) {
        map.setView([firstStop.lat, firstStop.lon], INITIAL_STOP_ZOOM, {
          animate: false,
        })
        return
      }

      animateInitialStop({
        map,
        stop: firstStop,
        photo: photosById.get(firstStop.id),
        nextLegIndex: legs.length > 0 ? 0 : null,
        rafIdRef,
        landingTimerRef,
        isPlayingRef,
        actions,
      })
      return
    }

    if (legs.length === 0) {
      cleanupAnimation()
      return
    }

    const leg = legs[Math.min(state.activeLegIndex, legs.length - 1)]
    if (!leg) return

    cleanupAnimation()
    actions.setCurrentLegLabel(leg.label)

    const routeGroup = L.layerGroup().addTo(map)
    layerGroupRef.current = routeGroup

    const minZoom =
      typeof map.getMinZoom === 'function' ? map.getMinZoom() : 1.75
    const legBounds = L.latLngBounds(leg.arc)
    const mapSize = map.getSize()
    const framePadding = getLegFramePadding(
      mapSize.x || map.getContainer().clientWidth || window.innerWidth,
    )
    const rawFitZoom = map.getBoundsZoom(legBounds, false, framePadding.bounds)
    const fallbackFitZoom =
      leg.distanceKm < MICRO_HOP_KM ? MAX_MICRO_HOP_ZOOM : minZoom
    const profile = computeFlightZoomProfile({
      distanceKm: leg.distanceKm,
      minZoom,
      fitZoom: Number.isFinite(rawFitZoom) ? rawFitZoom : fallbackFitZoom,
    })

    if (reducedMotion) {
      renderReducedMotionLeg({
        map,
        routeGroup,
        leg,
        legBounds,
        framePadding,
        pendingFitRef: meta.pendingFitRef,
      })
      return
    }

    animateRouteLeg({
      map,
      routeGroup,
      leg,
      boundsCenter: legBounds.getCenter(),
      profile,
      minZoom,
      destinationPhoto: photosById.get(leg.to.id),
      nextLegIndex: leg.index + 1 < legs.length ? leg.index + 1 : null,
      rafIdRef,
      landingTimerRef,
      isPlayingRef,
      actions,
    })
  }, [
    state.flightModeOpen,
    state.showingInitialStop,
    state.activeLegIndex,
    state.legPlayRequestId,
    stops,
    legs,
    photosById,
    actions,
    meta,
    cleanupAnimation,
  ])
}
