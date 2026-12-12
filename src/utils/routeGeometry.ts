import type { PhotoMetadata } from '../types'

export interface RoutePoint {
  lat: number
  lon: number
}

export interface RouteStop extends RoutePoint {
  id: string
  date: string
  year: number
  label: string
}

export interface RouteLeg {
  index: number
  from: RouteStop
  to: RouteStop
  distanceKm: number
  arc: [number, number][]
  label: string
}

const EARTH_RADIUS_KM = 6371
const DEDUPLICATION_DISTANCE_KM = 1

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180
const toDegrees = (radians: number): number => (radians * 180) / Math.PI

export const haversineKm = (a: RoutePoint, b: RoutePoint): number => {
  const dLat = toRadians(b.lat - a.lat)
  const dLon = toRadians(b.lon - a.lon)
  const lat1 = toRadians(a.lat)
  const lat2 = toRadians(b.lat)

  const sinLat = Math.sin(dLat / 2)
  const sinLon = Math.sin(dLon / 2)

  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h))
  return EARTH_RADIUS_KM * c
}

export const buildChronologicalStops = (
  photos: PhotoMetadata[],
): RouteStop[] => {
  const sorted = [...photos].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date)
    return byDate !== 0 ? byDate : a.id.localeCompare(b.id)
  })

  const stops: RouteStop[] = []

  for (const photo of sorted) {
    const candidate: RouteStop = {
      id: photo.id,
      lat: photo.lat,
      lon: photo.lon,
      date: photo.date,
      year: photo.year,
      label: photo.place?.trim() || photo.comment?.trim() || photo.filename,
    }

    const previous = stops[stops.length - 1]
    if (
      previous &&
      haversineKm(previous, candidate) < DEDUPLICATION_DISTANCE_KM
    ) {
      continue
    }

    stops.push(candidate)
  }

  return stops
}

export const interpolateRouteArc = (
  from: RoutePoint,
  to: RoutePoint,
  steps: number,
): [number, number][] => {
  const safeSteps = Math.max(1, Math.floor(steps))
  const dLat = to.lat - from.lat
  const dLon = to.lon - from.lon
  const distanceDeg = Math.hypot(dLat, dLon)

  if (distanceDeg === 0) {
    return Array.from({ length: safeSteps + 1 }, () => [from.lat, from.lon])
  }

  const midLat = (from.lat + to.lat) / 2
  const midLon = (from.lon + to.lon) / 2

  // Perpendicular vector normalized, biased northward for classic flight-arc aesthetic
  let perpLat = -dLon / distanceDeg
  let perpLon = dLat / distanceDeg
  if (perpLat < 0) {
    perpLat = -perpLat
    perpLon = -perpLon
  }

  const arcOffset = Math.min(distanceDeg * 0.2, 14)
  const controlLat = Math.max(-82, Math.min(82, midLat + perpLat * arcOffset))
  const controlLon = midLon + perpLon * arcOffset

  const points: [number, number][] = []
  for (let i = 0; i <= safeSteps; i += 1) {
    const t = i / safeSteps
    const oneMinusT = 1 - t
    const lat =
      oneMinusT * oneMinusT * from.lat +
      2 * oneMinusT * t * controlLat +
      t * t * to.lat
    const lon =
      oneMinusT * oneMinusT * from.lon +
      2 * oneMinusT * t * controlLon +
      t * t * to.lon
    points.push([lat, lon])
  }

  return points
}

export const calculateBearing = (from: RoutePoint, to: RoutePoint): number => {
  const phi1 = toRadians(from.lat)
  const phi2 = toRadians(to.lat)
  const deltaLambda = toRadians(to.lon - from.lon)

  const y = Math.sin(deltaLambda) * Math.cos(phi2)
  const x =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda)

  const theta = Math.atan2(y, x)
  return (toDegrees(theta) + 360) % 360
}

export const buildRouteLegs = (
  stops: RouteStop[],
  arcSteps: number = 56,
): RouteLeg[] => {
  if (stops.length < 2) return []

  return stops.slice(0, -1).map((from, index) => {
    const to = stops[index + 1]
    return {
      index,
      from,
      to,
      distanceKm: haversineKm(from, to),
      arc: interpolateRouteArc(from, to, arcSteps),
      label: `${to.year} · ${from.label} → ${to.label}`,
    }
  })
}

export const computeLegZoom = (distanceKm: number, minZoom: number): number => {
  let targetZoom = 5.25
  if (distanceKm < 150) {
    targetZoom = 9.5
  } else if (distanceKm < 800) {
    targetZoom = 7.5
  } else if (distanceKm < 2500) {
    targetZoom = 6.25
  }
  return Math.max(minZoom, targetZoom)
}

export const computeLegDurationMs = (distanceKm: number): number => {
  const MIN_MS = 1600
  const MAX_MS = 2600
  const clampedRatio = Math.min(1, Math.max(0, distanceKm / 10000))
  return Math.round(MIN_MS + clampedRatio * (MAX_MS - MIN_MS))
}
