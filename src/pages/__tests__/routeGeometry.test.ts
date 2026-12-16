import { describe, expect, it } from 'vitest'

import type { PhotoMetadata } from '../../types'
import {
  haversineKm,
  buildChronologicalStops,
  buildRouteLegs,
  computeLegZoom,
  computeLegDurationMs,
  computeFlightZoomProfile,
  sampleArcPoint,
  evaluateFlightFrame,
  interpolateRouteArc,
  calculateBearing,
} from '../../utils/routeGeometry'

const makePhoto = (overrides: Partial<PhotoMetadata>): PhotoMetadata => ({
  id: 'photo-1',
  filename: 'photo.jpg',
  lat: 0,
  lon: 0,
  date: '2024-01-01',
  year: 2024,
  month: 1,
  thumbnail: '/thumb.jpg',
  display: '/display.jpg',
  ...overrides,
})

describe('routeGeometry', () => {
  describe('haversineKm', () => {
    it('returns 0 for identical coordinates', () => {
      const point = { lat: 40.4168, lon: -3.7038 }
      expect(haversineKm(point, point)).toBeCloseTo(0, 5)
    })

    it('calculates approximate distance between Madrid and London (~1264 km)', () => {
      const madrid = { lat: 40.4168, lon: -3.7038 }
      const london = { lat: 51.5074, lon: -0.1278 }
      const distance = haversineKm(madrid, london)
      expect(distance).toBeGreaterThan(1240)
      expect(distance).toBeLessThan(1290)
    })
  })

  describe('buildChronologicalStops', () => {
    it('sorts photos ascending by date and preserves close consecutive stops', () => {
      const photos: PhotoMetadata[] = [
        makePhoto({
          id: 'lions-rock-2',
          date: '2026-10-06',
          year: 2026,
          lat: 7.95628,
          lon: 80.75971,
          place: 'Sri Lanka',
          comment: "Lion's Rock",
        }),
        makePhoto({
          id: 'extremadura',
          date: '2024-03-29',
          year: 2024,
          lat: 39.97586,
          lon: -6.05179,
          place: 'Extremadura',
        }),
        makePhoto({
          id: 'lions-rock-1',
          date: '2026-10-06',
          year: 2026,
          lat: 7.95742,
          lon: 80.75505,
          place: 'Sri Lanka',
          comment: "Lion's Rock",
        }),
        makePhoto({
          id: 'colombia',
          date: '2024-08-18',
          year: 2024,
          lat: 10.18313,
          lon: -75.74721,
          place: 'Colombia',
        }),
      ]

      const stops = buildChronologicalStops(photos)

      expect(stops).toHaveLength(4)
      expect(stops.map((stop) => stop.id)).toEqual([
        'extremadura',
        'colombia',
        'lions-rock-1',
        'lions-rock-2',
      ])
      expect(stops.map((stop) => stop.label)).toEqual([
        'Extremadura',
        'Colombia',
        'Sri Lanka',
        'Sri Lanka',
      ])
      expect(stops[0].year).toBe(2024)
      expect(stops[3].year).toBe(2026)
    })

    it('preserves close consecutive stops (e.g. Sri Lanka 0.529 km)', () => {
      const photos: PhotoMetadata[] = [
        makePhoto({
          id: 'IMG_3772',
          date: '2026-10-06T08:00:00',
          year: 2026,
          lat: 7.95742,
          lon: 80.75505,
          place: 'Sri Lanka',
          comment: "Lion's Rock",
        }),
        makePhoto({
          id: 'IMG_3789',
          date: '2026-10-06T09:00:00',
          year: 2026,
          lat: 7.95628,
          lon: 80.75971,
          place: 'Sri Lanka',
          comment: "Lion's Rock",
        }),
      ]

      const allStops = buildChronologicalStops(photos)
      expect(allStops).toHaveLength(2)
      expect(allStops.map((stop) => stop.id)).toEqual(['IMG_3772', 'IMG_3789'])
    })

    it('falls back to filename when place is missing', () => {
      const photos: PhotoMetadata[] = [
        makePhoto({
          id: 'no-place',
          filename: 'expedition.jpg',
          date: '2025-05-01',
          year: 2025,
          lat: 10,
          lon: 20,
        }),
      ]

      const stops = buildChronologicalStops(photos)
      expect(stops).toHaveLength(1)
      expect(stops[0].label).toBe('expedition.jpg')
    })

    it('returns an empty array for empty input without mutating input', () => {
      const photos: PhotoMetadata[] = []
      expect(buildChronologicalStops(photos)).toEqual([])
    })
  })

  describe('interpolateRouteArc', () => {
    it('generates steps + 1 curved intermediate points starting at from and ending at to', () => {
      const from = { lat: 39.97586, lon: -6.05179 }
      const to = { lat: 10.18313, lon: -75.74721 }
      const steps = 20

      const arc = interpolateRouteArc(from, to, steps)

      expect(arc).toHaveLength(steps + 1)
      expect(arc[0][0]).toBeCloseTo(from.lat, 5)
      expect(arc[0][1]).toBeCloseTo(from.lon, 5)
      expect(arc[steps][0]).toBeCloseTo(to.lat, 5)
      expect(arc[steps][1]).toBeCloseTo(to.lon, 5)

      const straightMidLat = (from.lat + to.lat) / 2
      const straightMidLon = (from.lon + to.lon) / 2
      const [midLat, midLon] = arc[steps / 2]

      // Midpoint should curve away from the straight chord
      const deviation = Math.hypot(
        midLat - straightMidLat,
        midLon - straightMidLon,
      )
      expect(deviation).toBeGreaterThan(0.5)
    })
  })

  describe('calculateBearing', () => {
    it('returns compass bearings in [0, 360) for cardinal directions', () => {
      const origin = { lat: 0, lon: 0 }

      expect(calculateBearing(origin, { lat: 10, lon: 0 })).toBeCloseTo(0, 1)
      expect(calculateBearing(origin, { lat: 0, lon: 10 })).toBeCloseTo(90, 1)
      expect(calculateBearing(origin, { lat: -10, lon: 0 })).toBeCloseTo(180, 1)
      expect(calculateBearing(origin, { lat: 0, lon: -10 })).toBeCloseTo(270, 1)
    })
  })

  describe('buildRouteLegs', () => {
    it('builds consecutive A->B legs with distance, arc, and formatted label', () => {
      const stops = buildChronologicalStops([
        makePhoto({
          id: 'a',
          date: '2024-03-29',
          year: 2024,
          lat: 39.97,
          lon: -6.05,
          place: 'Extremadura',
        }),
        makePhoto({
          id: 'b',
          date: '2024-08-18',
          year: 2024,
          lat: 10.18,
          lon: -75.74,
          place: 'Colombia',
        }),
        makePhoto({
          id: 'c',
          date: '2025-09-13',
          year: 2025,
          lat: 40.35,
          lon: 116.0,
          place: 'China',
        }),
      ])

      const legs = buildRouteLegs(stops, 20)
      expect(legs).toHaveLength(2)
      expect(legs[0]).toMatchObject({
        index: 0,
        label: '2024 · Extremadura → Colombia',
      })
      expect(legs[0].from.id).toBe('a')
      expect(legs[0].to.id).toBe('b')
      expect(legs[0].arc).toHaveLength(21)
      expect(legs[0].distanceKm).toBeGreaterThan(7000)

      expect(legs[1].from.id).toBe('b')
      expect(legs[1].to.id).toBe('c')
      expect(legs[1].label).toBe('2025 · Colombia → China')
    })

    it('returns empty array when fewer than 2 stops exist', () => {
      expect(buildRouteLegs([])).toEqual([])
      const single = buildChronologicalStops([
        makePhoto({ id: 'only', place: 'Madrid' }),
      ])
      expect(buildRouteLegs(single)).toEqual([])
    })
  })

  describe('computeLegZoom', () => {
    it('selects closer zoom for short hops and readable close-up zoom for intercontinental flights', () => {
      expect(computeLegZoom(80, 1.75)).toBe(9.5)
      expect(computeLegZoom(450, 1.75)).toBe(7.5)
      expect(computeLegZoom(1600, 1.75)).toBe(6.25)
      expect(computeLegZoom(9000, 1.75)).toBe(5.25)
    })

    it('never drops below minZoom', () => {
      expect(computeLegZoom(9000, 6)).toBe(6)
    })
  })

  describe('computeLegDurationMs', () => {
    it('uses agile micro-hop durations between 1200ms and 1800ms for legs under 5 km', () => {
      expect(computeLegDurationMs(0)).toBe(1200)
      expect(computeLegDurationMs(2.5)).toBe(1500)
      expect(computeLegDurationMs(4.9)).toBeLessThan(1800)
      expect(computeLegDurationMs(4.9)).toBeGreaterThan(1500)
      expect(computeLegDurationMs(5)).toBeGreaterThanOrEqual(3500)
      expect(computeLegDurationMs(10)).toBeGreaterThanOrEqual(3500)
    })

    it('scales duration smoothly between 3500ms and 5500ms', () => {
      expect(computeLegDurationMs(20)).toBeGreaterThanOrEqual(3500)
      expect(computeLegDurationMs(20)).toBeLessThanOrEqual(3600)
      expect(computeLegDurationMs(12000)).toBe(5500)
      expect(computeLegDurationMs(2000)).toBeGreaterThan(
        computeLegDurationMs(100),
      )
      expect(computeLegDurationMs(2000)).toBeLessThan(
        computeLegDurationMs(10000),
      )
    })
  })

  describe('computeFlightZoomProfile', () => {
    it('keeps short hops framed tightly around fitZoom with minimal zoom-out', () => {
      const tenerifeHop = computeFlightZoomProfile({
        distanceKm: 7.4,
        minZoom: 2,
        fitZoom: 12.8,
      })

      expect(tenerifeHop.isShortHop).toBe(true)
      expect(tenerifeHop.endpointZoom).toBeCloseTo(12.8, 2)
      expect(tenerifeHop.cruiseZoom).toBeCloseTo(12.45, 2)
      expect(
        tenerifeHop.endpointZoom - tenerifeHop.cruiseZoom,
      ).toBeLessThanOrEqual(0.4)
    })

    it('caps short hop zoom at MAX_FIT_ZOOM (13.5) and respects minZoom', () => {
      const closeShortHop = computeFlightZoomProfile({
        distanceKm: 15,
        minZoom: 2,
        fitZoom: 16,
      })
      expect(closeShortHop.endpointZoom).toBe(13.5)
      expect(closeShortHop.cruiseZoom).toBe(13.15)
    })

    it('uses closer zoom and minimal cruise drop for micro-hops under 5 km', () => {
      const sriLankaMicroHop = computeFlightZoomProfile({
        distanceKm: 0.529,
        minZoom: 2,
        fitZoom: 15.2,
      })
      expect(sriLankaMicroHop.isShortHop).toBe(true)
      expect(sriLankaMicroHop.endpointZoom).toBeCloseTo(15.2, 2)
      expect(sriLankaMicroHop.cruiseZoom).toBeCloseTo(15.05, 2)

      const cappedMicroHop = computeFlightZoomProfile({
        distanceKm: 0.2,
        minZoom: 2,
        fitZoom: 18,
      })
      expect(cappedMicroHop.isShortHop).toBe(true)
      expect(cappedMicroHop.endpointZoom).toBe(15.5)
      expect(cappedMicroHop.cruiseZoom).toBeCloseTo(15.35, 2)

      const flooredMicroHop = computeFlightZoomProfile({
        distanceKm: 0.5,
        minZoom: 2,
        fitZoom: 10,
      })
      expect(flooredMicroHop.isShortHop).toBe(true)
      expect(flooredMicroHop.endpointZoom).toBe(12.5)
      expect(flooredMicroHop.cruiseZoom).toBeCloseTo(12.35, 2)
    })

    it('zooms in at endpoints and pulls back smoothly for medium and intercontinental legs', () => {
      const regional = computeFlightZoomProfile({
        distanceKm: 1350,
        minZoom: 2,
        fitZoom: 5.5,
      })
      expect(regional.isShortHop).toBe(false)
      expect(regional.endpointZoom).toBeGreaterThanOrEqual(8.8)
      expect(regional.endpointZoom).toBeLessThanOrEqual(10.2)
      expect(regional.cruiseZoom).toBeLessThan(regional.endpointZoom - 1)
      expect(regional.cruiseZoom).toBeGreaterThanOrEqual(2)

      const intercontinental = computeFlightZoomProfile({
        distanceKm: 11000,
        minZoom: 2,
        fitZoom: 2.5,
      })
      expect(intercontinental.isShortHop).toBe(false)
      expect(
        intercontinental.endpointZoom - intercontinental.cruiseZoom,
      ).toBeLessThanOrEqual(4.01)
      expect(intercontinental.cruiseZoom).toBeGreaterThanOrEqual(2)
    })
  })

  describe('sampleArcPoint', () => {
    it('interpolates continuously between arc vertices and returns smooth drawn points', () => {
      const arc: [number, number][] = [
        [0, 0],
        [0, 10],
        [10, 10],
      ]

      const mid = sampleArcPoint(arc, 0.25)
      expect(mid.point[0]).toBeCloseTo(0, 5)
      expect(mid.point[1]).toBeCloseTo(5, 5)
      expect(mid.drawnPoints).toHaveLength(2)
      expect(mid.drawnPoints[1]).toEqual(mid.point)
      expect(mid.bearing).toBeCloseTo(90, 1)

      const end = sampleArcPoint(arc, 1)
      expect(end.point).toEqual([10, 10])
      expect(end.drawnPoints).toHaveLength(3)
    })

    it('handles empty and single-point arcs safely', () => {
      expect(sampleArcPoint([], 0.5)).toEqual({
        point: [0, 0],
        drawnPoints: [],
        bearing: 0,
        bankDeg: 0,
      })
      expect(sampleArcPoint([[40, -3]], 0.5)).toEqual({
        point: [40, -3],
        drawnPoints: [[40, -3]],
        bearing: 0,
        bankDeg: 0,
      })
    })
  })

  describe('evaluateFlightFrame', () => {
    it('peaks altitude at midpoint and smoothly blends startZoom during initial handoff', () => {
      const profile = computeFlightZoomProfile({
        distanceKm: 1350,
        minZoom: 2,
        fitZoom: 5.5,
      })

      const atStart = evaluateFlightFrame({
        progress: 0,
        profile,
        startZoom: 12,
        minZoom: 2,
      })
      const atMid = evaluateFlightFrame({
        progress: 0.5,
        profile,
        startZoom: 12,
        minZoom: 2,
      })
      const atEnd = evaluateFlightFrame({
        progress: 1,
        profile,
        startZoom: 12,
        minZoom: 2,
      })

      expect(atStart.altitude).toBeCloseTo(0, 5)
      expect(atStart.zoom).toBeCloseTo(12, 3)
      expect(atMid.altitude).toBeCloseTo(1, 5)
      expect(atMid.zoom).toBeCloseTo(profile.cruiseZoom, 3)
      expect(atEnd.altitude).toBeCloseTo(0, 5)
      expect(atEnd.zoom).toBeCloseTo(profile.endpointZoom, 3)
    })
  })
})
