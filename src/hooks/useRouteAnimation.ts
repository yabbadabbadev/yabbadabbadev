import L from 'leaflet'
import { useCallback, useEffect, useMemo, useRef } from 'react'

import { useExplorer } from '../pages/ExplorerPage/components/ExplorerProvider'
import type { PhotoMetadata } from '../types'
import {
  buildChronologicalStops,
  buildRouteLegs,
  calculateBearing,
  computeLegDurationMs,
  computeLegZoom,
} from '../utils/routeGeometry'
import {
  ROUTE_POLYLINE_OPTIONS,
  createPlaneIcon,
  createStopDot,
  setActivePinHighlight,
  updatePlaneRotation,
} from './routeLayers'

const ARC_STEPS = 56
const LANDING_PAUSE_MS = 750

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
    const legZoom = computeLegZoom(leg.distanceKm, minZoom)

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReducedMotion) {
      L.polyline(leg.arc, ROUTE_POLYLINE_OPTIONS).addTo(routeGroup)
      createStopDot(leg.from).addTo(routeGroup)
      createStopDot(leg.to).addTo(routeGroup)
      setActivePinHighlight(leg.to.id)
      map.setView([leg.to.lat, leg.to.lon], legZoom, { animate: false })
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

    map.setView([leg.from.lat, leg.from.lon], legZoom, { animate: false })

    const durationMs = computeLegDurationMs(leg.distanceKm)
    let startTime: number | null = null

    const step = (timestamp: number): void => {
      if (startTime === null) startTime = timestamp
      const rawProgress = Math.min(1, (timestamp - startTime) / durationMs)
      const eased = easeInOutCubic(rawProgress)
      const pointIdx = Math.max(1, Math.round(eased * (leg.arc.length - 1)))

      polyline.setLatLngs(leg.arc.slice(0, pointIdx + 1))
      const prevPt = leg.arc[Math.max(0, pointIdx - 1)]
      const currPt = leg.arc[pointIdx]
      planeMarker.setLatLng(currPt)
      updatePlaneRotation(
        planeMarker,
        calculateBearing(
          { lat: prevPt[0], lon: prevPt[1] },
          { lat: currPt[0], lon: currPt[1] },
        ),
      )
      map.setView(currPt, legZoom, { animate: false })

      if (rawProgress < 1) {
        rafIdRef.current = window.requestAnimationFrame(step)
        return
      }

      rafIdRef.current = null
      createStopDot(leg.to).addTo(routeGroup)
      setActivePinHighlight(leg.to.id)

      landingTimerRef.current = window.setTimeout(() => {
        landingTimerRef.current = null
        if (!isPlayingRef.current) return
        if (leg.index + 1 < legs.length) {
          actions.goToLeg(leg.index + 1)
        } else {
          actions.setIsPlaying(false)
        }
      }, LANDING_PAUSE_MS)
    }

    rafIdRef.current = window.requestAnimationFrame(step)
  }, [
    state.flightModeOpen,
    state.activeLegIndex,
    state.legPlayRequestId,
    legs,
    actions,
    meta,
    cleanupAnimation,
  ])
}
