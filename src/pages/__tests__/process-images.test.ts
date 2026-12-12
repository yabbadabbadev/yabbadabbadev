import { describe, it, expect } from 'vitest'

import {
  parseMetadata,
  mergeAnnotation,
  // @ts-expect-error - process-images.js is JS in scripts folder outside TS source roots, so we ignore typing check for the import
} from '../../../scripts/process-images.js'

describe('process-images parseMetadata', () => {
  it('should return null if GPS latitude or longitude is missing', () => {
    const tags = {
      GPSLatitude: { description: '41.3851' },
      // GPSLongitude missing
    }
    expect(parseMetadata(tags)).toBeNull()
  })

  it('should parse valid EXIF tags successfully', () => {
    const tags = {
      GPSLatitude: { description: '41.3851' },
      GPSLongitude: { description: '2.1734' },
      DateTimeOriginal: { description: '2026:06:29 21:00:00' },
    }
    const result = parseMetadata(tags)
    expect(result).toEqual({
      lat: 41.3851,
      lon: 2.1734,
      date: '2026-06-29',
      year: 2026,
      month: 6,
    })
  })

  it('should fallback to DateTime if DateTimeOriginal is missing', () => {
    const tags = {
      GPSLatitude: { description: '-34.6037' },
      GPSLongitude: { description: '-58.3816' },
      DateTime: { description: '2024:12:25 12:00:00' },
    }
    const result = parseMetadata(tags)
    expect(result).toEqual({
      lat: -34.6037,
      lon: -58.3816,
      date: '2024-12-25',
      year: 2024,
      month: 12,
    })
  })

  it('should fallback to 2025-01-01 date if no date tags exist', () => {
    const tags = {
      GPSLatitude: { description: '35.6762' },
      GPSLongitude: { description: '139.6503' },
    }
    const result = parseMetadata(tags)
    expect(result).toEqual({
      lat: 35.6762,
      lon: 139.6503,
      date: '2025-01-01',
      year: 2025,
      month: 1,
    })
  })

  it('should parse coordinate signs correctly using GPSLatitudeRef and GPSLongitudeRef', () => {
    const tags = {
      GPSLatitude: { description: '41.3851' },
      GPSLatitudeRef: { value: ['S'], description: 'South latitude' },
      GPSLongitude: { description: '2.1734' },
      GPSLongitudeRef: { value: ['W'], description: 'West longitude' },
      DateTimeOriginal: { description: '2026:06:29 21:00:00' },
    }
    const result = parseMetadata(tags)
    expect(result).toEqual({
      lat: -41.3851,
      lon: -2.1734,
      date: '2026-06-29',
      year: 2026,
      month: 6,
    })
  })

  it('merges place and optional comment from annotations by id', () => {
    const base = {
      id: 'IMG_2822',
      filename: 'IMG_2822.jpeg',
      lat: 10.18,
      lon: -75.74,
    }
    const annotations = {
      IMG_2822: { place: 'Colombia', comment: 'Islas del Rosario' },
      IMG_3909: { place: 'Sri Lanka' },
    }

    expect(mergeAnnotation(base, annotations)).toEqual({
      ...base,
      place: 'Colombia',
      comment: 'Islas del Rosario',
    })

    expect(
      mergeAnnotation(
        { id: 'IMG_3909', filename: 'IMG_3909.jpeg' },
        annotations,
      ),
    ).toEqual({
      id: 'IMG_3909',
      filename: 'IMG_3909.jpeg',
      place: 'Sri Lanka',
    })

    expect(
      mergeAnnotation({ id: 'unknown', filename: 'unknown.jpeg' }, annotations),
    ).toEqual({
      id: 'unknown',
      filename: 'unknown.jpeg',
    })
  })
})
