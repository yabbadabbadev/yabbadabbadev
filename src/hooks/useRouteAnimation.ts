import L from 'leaflet'
import { useCallback, useEffect, useMemo, useRef } from 'react'

import { useExplorer } from '@/pages/ExplorerPage/components/ExplorerProvider'
import type { PendingFitRequest } from '@/pages/ExplorerPage/components/ExplorerProvider/types'
import type { PhotoMetadata } from '@/types'
import { canFitBoundsInViewport } from '@/utils/mapViewport'

const OVERVIEW_FIT_PADDING: [number, number] = [50, 50]
const OVERVIEW_FIT_PADDING_TOTALS = {
  horizontal: OVERVIEW_FIT_PADDING[0] * 2,
  vertical: OVERVIEW_FIT_PADDING[1] * 2,
}

const applyOrDeferFitBounds = (
  map: L.Map,
  pendingFitRef: { current: PendingFitRequest | null },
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

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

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

      const firstPhoto = photosById.get(firstStop.id)

      if (prefersReducedMotion) {
        map.setView([firstStop.lat, firstStop.lon], INITIAL_STOP_ZOOM, {
          animate: false,
        })
        return
      }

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
        const lat = startCenter.lat + (firstStop.lat - startCenter.lat) * eased
        const lon = startCenter.lng + (firstStop.lon - startCenter.lng) * eased
        const zoom = startZoom + (INITIAL_STOP_ZOOM - startZoom) * eased

        map.setView([lat, lon], zoom, { animate: false })

        if (rawProgress < 1) {
          rafIdRef.current = window.requestAnimationFrame(stepInitialFocus)
          return
        }

        rafIdRef.current = null
        landingTimerRef.current = window.setTimeout(() => {
          landingTimerRef.current = null
          if (!isPlayingRef.current) return
          if (firstPhoto) {
            actions.openFlightArrivalModal(firstPhoto)
            return
          }
          if (legs.length > 0) {
            actions.goToLeg(0)
          } else {
            actions.setIsPlaying(false)
          }
        }, ARRIVAL_MODAL_DELAY_MS)
      }

      rafIdRef.current = window.requestAnimationFrame(stepInitialFocus)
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
    const boundsCenter = legBounds.getCenter()
    const mapSize = map.getSize()
    const {
      topLeft,
      bottomRight,
      bounds: boundsPadding,
    } = getLegFramePadding(
      mapSize.x || map.getContainer().clientWidth || window.innerWidth,
    )
    const rawFitZoom = map.getBoundsZoom(legBounds, false, boundsPadding)
    const fallbackFitZoom =
      leg.distanceKm < MICRO_HOP_KM ? MAX_MICRO_HOP_ZOOM : minZoom
    const profile = computeFlightZoomProfile({
      distanceKm: leg.distanceKm,
      minZoom,
      fitZoom: Number.isFinite(rawFitZoom) ? rawFitZoom : fallbackFitZoom,
    })

    if (prefersReducedMotion) {
      L.polyline(leg.arc, ROUTE_POLYLINE_OPTIONS).addTo(routeGroup)
      createStopDot(leg.from).addTo(routeGroup)
      createStopDot(leg.to).addTo(routeGroup)
      setActivePinHighlight(leg.to.id)
      applyOrDeferFitBounds(
        map,
        meta.pendingFitRef,
        legBounds,
        {
          paddingTopLeft: topLeft,
          paddingBottomRight: bottomRight,
          maxZoom: REDUCED_MOTION_MAX_ZOOM,
          animate: false,
        },
        {
          horizontal: boundsPadding.x,
          vertical: boundsPadding.y,
        },
      )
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

      landingTimerRef.current = window.setTimeout(() => {
        landingTimerRef.current = null
        if (!isPlayingRef.current) return
        if (destinationPhoto) {
          actions.openFlightArrivalModal(destinationPhoto)
          return
        }
        if (leg.index + 1 < legs.length) {
          actions.goToLeg(leg.index + 1)
        } else {
          actions.setIsPlaying(false)
        }
      }, ARRIVAL_MODAL_DELAY_MS)
    }

    rafIdRef.current = window.requestAnimationFrame(step)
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
