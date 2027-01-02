import type { PhotoMetadata } from '@/types'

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

export interface FlightZoomProfileInput {
  distanceKm: number
  minZoom: number
  fitZoom: number
}

export interface FlightZoomProfile {
  endpointZoom: number
  cruiseZoom: number
  isShortHop: boolean
}

export interface ArcSample {
  point: [number, number]
  drawnPoints: [number, number][]
  bearing: number
  bankDeg: number
}

export interface FlightFrameInput {
  progress: number
  profile: FlightZoomProfile
  startZoom: number
  minZoom: number
}

export interface FlightFrameState {
  altitude: number
  zoom: number
}

const EARTH_RADIUS_KM = 6371
const MAX_ARC_OFFSET_DEG = 14
const ARC_OFFSET_RATIO = 0.2
const MAX_CONTROL_LAT = 82
const HANDOFF_PORTION = 0.25
const MAX_BANK_DEG = 8

export const MICRO_HOP_KM = 5
export const MAX_MICRO_HOP_ZOOM = 15.5
const MICRO_HOP_MIN_ENDPOINT_ZOOM = 12.5
const MICRO_HOP_CRUISE_DROP = 0.15
const MICRO_HOP_MIN_MS = 1200
const MICRO_HOP_MAX_MS = 1800

const SHORT_HOP_KM = 120
const MAX_FIT_ZOOM = 13.5
const SHORT_HOP_MIN_ENDPOINT_ZOOM = 8.5
const SHORT_HOP_CRUISE_DROP = 0.35

const LONG_HOP_MIN_ENDPOINT_ZOOM = 8.8
const LONG_HOP_MAX_ENDPOINT_ZOOM = 10.2
const LONG_HOP_MIN_CRUISE_DROP = 1.2
const LONG_HOP_MAX_CRUISE_DROP = 4.0
const LONG_HOP_MIN_MS = 3500
const LONG_HOP_MAX_MS = 5500
const LONG_HOP_DISTANCE_SCALE_KM = 10000

const toRadians = (degrees: number): number => (degrees * Math.PI) / 180
const toDegrees = (radians: number): number => (radians * 180) / Math.PI
const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value))

const smoothstep = (edge0: number, edge1: number, x: number): number => {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

const shortestAngleDelta = (fromDeg: number, toDeg: number): number =>
  ((toDeg - fromDeg + 540) % 360) - 180

const biasArcNorth = (
  dLat: number,
  dLon: number,
  distanceDeg: number,
): [number, number] => {
  // Keeps flight arcs curving visually upward across standard north-up maps.
  const perpLat = -dLon / distanceDeg
  const perpLon = dLat / distanceDeg
  return perpLat < 0 ? [-perpLat, -perpLon] : [perpLat, perpLon]
}

const computeMicroHopProfile = (
  fitZoom: number,
  minZoom: number,
): FlightZoomProfile => {
  const safeFitZoom = clamp(fitZoom, minZoom, MAX_MICRO_HOP_ZOOM)
  const endpointZoom = clamp(
    safeFitZoom,
    Math.max(minZoom, MICRO_HOP_MIN_ENDPOINT_ZOOM),
    MAX_MICRO_HOP_ZOOM,
  )
  const cruiseZoom = Math.max(minZoom, endpointZoom - MICRO_HOP_CRUISE_DROP)
  return { endpointZoom, cruiseZoom, isShortHop: true }
}

const computeShortHopProfile = (
  fitZoom: number,
  minZoom: number,
): FlightZoomProfile => {
  const safeFitZoom = clamp(fitZoom, minZoom, MAX_FIT_ZOOM)
  const endpointZoom = clamp(
    safeFitZoom,
    Math.max(minZoom, SHORT_HOP_MIN_ENDPOINT_ZOOM),
    MAX_FIT_ZOOM,
  )
  const cruiseZoom = Math.max(minZoom, endpointZoom - SHORT_HOP_CRUISE_DROP)
  return { endpointZoom, cruiseZoom, isShortHop: true }
}

const computeLongHopProfile = (
  fitZoom: number,
  minZoom: number,
): FlightZoomProfile => {
  const safeFitZoom = clamp(fitZoom, minZoom, MAX_FIT_ZOOM)
  const endpointZoom = clamp(
    Math.max(safeFitZoom + 2.2, LONG_HOP_MIN_ENDPOINT_ZOOM),
    Math.max(minZoom, LONG_HOP_MIN_ENDPOINT_ZOOM),
    LONG_HOP_MAX_ENDPOINT_ZOOM,
  )
  const desiredCruise = Math.min(
    endpointZoom - LONG_HOP_MIN_CRUISE_DROP,
    safeFitZoom + 0.4,
  )
  const cruiseZoom = Math.max(
    minZoom,
    Math.max(endpointZoom - LONG_HOP_MAX_CRUISE_DROP, desiredCruise),
  )
  return { endpointZoom, cruiseZoom, isShortHop: false }
}

const computeBankAngle = (
  arc: [number, number][],
  lowerIdx: number,
  progress: number,
): number => {
  const prevIdx = Math.max(0, lowerIdx - 1)
  const nextIdx = Math.min(arc.length - 1, lowerIdx + 2)
  const p0 = arc[lowerIdx]
  const p1 = arc[lowerIdx + 1]
  const prevBearing = calculateBearing(
    { lat: arc[prevIdx][0], lon: arc[prevIdx][1] },
    { lat: p0[0], lon: p0[1] },
  )
  const nextBearing = calculateBearing(
    { lat: p1[0], lon: p1[1] },
    { lat: arc[nextIdx][0], lon: arc[nextIdx][1] },
  )
  const turnDelta = shortestAngleDelta(prevBearing, nextBearing)
  return clamp(
    turnDelta * 0.45 * Math.sin(Math.PI * progress),
    -MAX_BANK_DEG,
    MAX_BANK_DEG,
  )
}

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
  const sorted = photos.toSorted((a, b) => {
    const byDate = a.date.localeCompare(b.date)
    return byDate !== 0 ? byDate : a.id.localeCompare(b.id)
  })

  return sorted.map((photo) => ({
    id: photo.id,
    lat: photo.lat,
    lon: photo.lon,
    date: photo.date,
    year: photo.year,
    label: photo.place?.trim() || photo.comment?.trim() || photo.filename,
  }))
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
  const [perpLat, perpLon] = biasArcNorth(dLat, dLon, distanceDeg)
  const arcOffset = Math.min(distanceDeg * ARC_OFFSET_RATIO, MAX_ARC_OFFSET_DEG)
  const controlLat = clamp(
    midLat + perpLat * arcOffset,
    -MAX_CONTROL_LAT,
    MAX_CONTROL_LAT,
  )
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
  if (distanceKm < MICRO_HOP_KM) {
    const ratio = clamp(distanceKm / MICRO_HOP_KM, 0, 1)
    return Math.round(
      MICRO_HOP_MIN_MS + ratio * (MICRO_HOP_MAX_MS - MICRO_HOP_MIN_MS),
    )
  }

  const clampedRatio = clamp(distanceKm / LONG_HOP_DISTANCE_SCALE_KM, 0, 1)
  return Math.round(
    LONG_HOP_MIN_MS + clampedRatio * (LONG_HOP_MAX_MS - LONG_HOP_MIN_MS),
  )
}

export const computeFlightZoomProfile = ({
  distanceKm,
  minZoom,
  fitZoom,
}: FlightZoomProfileInput): FlightZoomProfile => {
  const finiteFitZoom = Number.isFinite(fitZoom) ? fitZoom : minZoom

  if (distanceKm < MICRO_HOP_KM) {
    return computeMicroHopProfile(finiteFitZoom, minZoom)
  }
  if (distanceKm < SHORT_HOP_KM) {
    return computeShortHopProfile(finiteFitZoom, minZoom)
  }
  return computeLongHopProfile(finiteFitZoom, minZoom)
}

export const sampleArcPoint = (
  arc: [number, number][],
  easedProgress: number,
): ArcSample => {
  if (arc.length === 0) {
    return { point: [0, 0], drawnPoints: [], bearing: 0, bankDeg: 0 }
  }
  if (arc.length === 1) {
    return { point: arc[0], drawnPoints: [arc[0]], bearing: 0, bankDeg: 0 }
  }

  const t = clamp(easedProgress, 0, 1)
  const scaled = t * (arc.length - 1)
  const lowerIdx = Math.min(arc.length - 2, Math.floor(scaled))
  const frac = scaled - lowerIdx

  const p0 = arc[lowerIdx]
  const p1 = arc[lowerIdx + 1]
  const point: [number, number] = [
    p0[0] + (p1[0] - p0[0]) * frac,
    p0[1] + (p1[1] - p0[1]) * frac,
  ]
  const drawnPoints =
    t >= 1 ? arc.slice() : [...arc.slice(0, lowerIdx + 1), point]
  const bearing = calculateBearing(
    { lat: p0[0], lon: p0[1] },
    { lat: p1[0], lon: p1[1] },
  )
  const bankDeg = computeBankAngle(arc, lowerIdx, t)

  return { point, drawnPoints, bearing, bankDeg }
}

export const evaluateFlightFrame = ({
  progress,
  profile,
  startZoom,
  minZoom,
}: FlightFrameInput): FlightFrameState => {
  const t = clamp(progress, 0, 1)
  const altitude = Math.pow(Math.sin(Math.PI * t), 1.35)
  const idealZoom =
    profile.endpointZoom -
    altitude * (profile.endpointZoom - profile.cruiseZoom)
  const safeStart = Number.isFinite(startZoom)
    ? startZoom
    : profile.endpointZoom
  const handoff = smoothstep(0, HANDOFF_PORTION, t)
  const blendedZoom = safeStart + (idealZoom - safeStart) * handoff

  return {
    altitude,
    zoom: Math.max(minZoom, blendedZoom),
  }
}
