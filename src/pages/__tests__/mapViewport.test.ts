import { describe, expect, it } from 'vitest'

import { computeMinCoverZoom } from '../../utils/mapViewport'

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
