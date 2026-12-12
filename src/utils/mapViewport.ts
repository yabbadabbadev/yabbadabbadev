const DEFAULT_TILE_SIZE = 256
const DEFAULT_ZOOM_SNAP = 0.25
const MIN_ABSOLUTE_ZOOM = 1.5
const FALLBACK_COVER_ZOOM = 2

export const computeMinCoverZoom = (
  viewportHeight: number,
  tileSize: number = DEFAULT_TILE_SIZE,
  snapStep: number = DEFAULT_ZOOM_SNAP,
): number => {
  if (
    !Number.isFinite(viewportHeight) ||
    viewportHeight <= 0 ||
    tileSize <= 0
  ) {
    return FALLBACK_COVER_ZOOM
  }

  const rawZoom = Math.log2(viewportHeight / tileSize)
  const snapped = Math.ceil(rawZoom / snapStep) * snapStep
  return Math.max(MIN_ABSOLUTE_ZOOM, snapped)
}
