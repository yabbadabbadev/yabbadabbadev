import { describe, expect, it } from 'vitest'
import type { PhotoMetadata } from '../../types'
import {
  haversineKm,
  buildChronologicalStops,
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
    it('sorts photos ascending by date and deduplicates consecutive stops within 1 km', () => {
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

      expect(stops).toHaveLength(3)
      expect(stops.map((stop) => stop.label)).toEqual([
        'Extremadura',
        'Colombia',
        'Sri Lanka',
      ])
      expect(stops[0].year).toBe(2024)
      expect(stops[2].year).toBe(2026)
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
      const deviation = Math.hypot(midLat - straightMidLat, midLon - straightMidLon)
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
})
