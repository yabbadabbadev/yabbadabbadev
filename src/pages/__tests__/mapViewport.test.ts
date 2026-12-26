import { describe, expect, it } from 'vitest'

import {
  canFitBoundsInViewport,
  computeMinCoverZoom,
} from '@/utils/mapViewport'

describe('computeMinCoverZoom', () => {
  it('returns zoom that covers a portrait iPhone 14 viewport (844px tall)', () => {
    const zoom = computeMinCoverZoom(844)
    expect(zoom).toBe(1.75)
    expect(256 * Math.pow(2, zoom)).toBeGreaterThanOrEqual(844)
  })

  it('returns zoom that covers a compact iPhone SE viewport (667px tall)', () => {
    const zoom = computeMinCoverZoom(667)
    expect(zoom).toBe(1.5)
    expect(256 * Math.pow(2, zoom)).toBeGreaterThanOrEqual(667)
  })

  it('returns zoom that covers a tall desktop viewport (1080px tall)', () => {
    const zoom = computeMinCoverZoom(1080)
    expect(zoom).toBe(2.25)
    expect(256 * Math.pow(2, zoom)).toBeGreaterThanOrEqual(1080)
  })

  it('falls back safely to 2 when viewportHeight is zero or negative', () => {
    expect(computeMinCoverZoom(0)).toBe(2)
    expect(computeMinCoverZoom(-120)).toBe(2)
  })
})

describe('canFitBoundsInViewport', () => {
  it('returns true only when viewport strictly exceeds total padding on both axes', () => {
    expect(
      canFitBoundsInViewport(101, 101, { horizontal: 100, vertical: 100 }),
    ).toBe(true)
    expect(
      canFitBoundsInViewport(100, 101, { horizontal: 100, vertical: 100 }),
    ).toBe(false)
    expect(
      canFitBoundsInViewport(80, 80, { horizontal: 100, vertical: 100 }),
    ).toBe(false)
    expect(
      canFitBoundsInViewport(0, 0, { horizontal: 100, vertical: 100 }),
    ).toBe(false)
  })

  it('returns false for non-finite dimensions or padding', () => {
    expect(
      canFitBoundsInViewport(Number.NaN, 500, {
        horizontal: 100,
        vertical: 100,
      }),
    ).toBe(false)
    expect(
      canFitBoundsInViewport(500, 500, {
        horizontal: Number.POSITIVE_INFINITY,
        vertical: 100,
      }),
    ).toBe(false)
  })
})
