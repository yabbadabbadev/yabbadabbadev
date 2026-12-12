import { useCallback, useEffect, useRef } from 'react'
import L from 'leaflet'
import { useExplorer } from '../pages/ExplorerPage/components/ExplorerProvider'
import type { PhotoMetadata } from '../types'
import {
  buildChronologicalStops,
  calculateBearing,
  interpolateRouteArc,
} from '../utils/routeGeometry'
import {
  ROUTE_POLYLINE_OPTIONS,
  createPlaneIcon,
  createStopDot,
  updatePlaneRotation,
} from './routeLayers'

const ARC_STEPS = 44
const LEG_DURATION_MS = 1350

export const useRouteAnimation = (photos: PhotoMetadata[]): void => {
  const { state, actions, meta } = useExplorer()
  const rafIdRef = useRef<number | null>(null)
  const layerGroupRef = useRef<L.LayerGroup | null>(null)

  const cleanupLayers = useCallback((): void => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current)
      rafIdRef.current = null
    }
    if (layerGroupRef.current) {
      layerGroupRef.current.remove()
      layerGroupRef.current = null
    }
  }, [])

  useEffect(() => cleanupLayers, [cleanupLayers])

  useEffect(() => {
    if (state.routeStatus === 'idle') {
      cleanupLayers()
      return
    }
    if (state.routeStatus !== 'playing') return

    const map = meta.mapInstance.current
    if (!map) return

    cleanupLayers()
    const stops = buildChronologicalStops(photos)
    if (stops.length < 2) {
      actions.setCurrentLegLabel(null)
      actions.setRouteStatus('completed')
      return
    }

    const routeGroup = L.layerGroup().addTo(map)
    layerGroupRef.current = routeGroup

    const legs = stops.slice(0, -1).map((from, idx) => {
      const to = stops[idx + 1]
      return { from, to, arc: interpolateRouteArc(from, to, ARC_STEPS), label: `${to.year} · ${from.label} → ${to.label}` }
    })

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (prefersReducedMotion) {
      const fullPath = legs.flatMap((leg, idx) => (idx === 0 ? leg.arc : leg.arc.slice(1)))
      L.polyline(fullPath, ROUTE_POLYLINE_OPTIONS).addTo(routeGroup)
      stops.forEach((stop) => createStopDot(stop).addTo(routeGroup))
      map.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lon])), { padding: [50, 50] })
      actions.setCurrentLegLabel(null)
      actions.setRouteStatus('completed')
      return
    }

    const committedPoints: [number, number][] = [[stops[0].lat, stops[0].lon]]
    const polyline = L.polyline(committedPoints, ROUTE_POLYLINE_OPTIONS).addTo(routeGroup)
    createStopDot(stops[0]).addTo(routeGroup)

    const initialBearing = calculateBearing(legs[0].from, legs[0].to)
    const planeMarker = L.marker([stops[0].lat, stops[0].lon], {
      icon: createPlaneIcon(initialBearing),
      interactive: false,
      zIndexOffset: 1000,
    }).addTo(routeGroup)

    let legIndex = 0
    let legStartTime: number | null = null

    const beginLeg = (idx: number): void => {
      const leg = legs[idx]
      actions.setCurrentLegLabel(leg.label)
      const legBounds = L.latLngBounds([
        [leg.from.lat, leg.from.lon],
        [leg.to.lat, leg.to.lon],
      ])
      map.fitBounds(legBounds, { padding: [70, 70], maxZoom: 6, animate: true })
    }

    beginLeg(0)

    const step = (timestamp: number): void => {
      if (legStartTime === null) legStartTime = timestamp
      const leg = legs[legIndex]
      const progress = Math.min(1, (timestamp - legStartTime) / LEG_DURATION_MS)
      const pointIdx = Math.max(1, Math.round(progress * (leg.arc.length - 1)))

      polyline.setLatLngs([...committedPoints, ...leg.arc.slice(1, pointIdx + 1)])
      const prevPt = leg.arc[Math.max(0, pointIdx - 1)]
      const currPt = leg.arc[pointIdx]
      planeMarker.setLatLng(currPt)
      updatePlaneRotation(
        planeMarker,
        calculateBearing({ lat: prevPt[0], lon: prevPt[1] }, { lat: currPt[0], lon: currPt[1] })
      )

      if (progress < 1) {
        rafIdRef.current = window.requestAnimationFrame(step)
        return
      }

      committedPoints.push(...leg.arc.slice(1))
      createStopDot(leg.to).addTo(routeGroup)
      legIndex += 1
      legStartTime = null

      if (legIndex < legs.length) {
        beginLeg(legIndex)
        rafIdRef.current = window.requestAnimationFrame(step)
      } else {
        planeMarker.remove()
        rafIdRef.current = null
        map.fitBounds(L.latLngBounds(stops.map((s) => [s.lat, s.lon])), { padding: [50, 50] })
        actions.setCurrentLegLabel(null)
        actions.setRouteStatus('completed')
      }
    }

    rafIdRef.current = window.requestAnimationFrame(step)
  }, [state.routeStatus, photos, actions, meta, cleanupLayers])
}
