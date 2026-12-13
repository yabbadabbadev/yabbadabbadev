import type L from 'leaflet'

export interface MapResilienceOptions {
  map: L.Map
  getGlLayer: () => L.MaplibreGL | null
  onContextLostRecovery?: () => void
  onRetryStyle?: () => void
}

export interface MapResilienceHandle {
  bindCanvas: (canvas: HTMLCanvasElement | null) => void
  cleanup: () => void
}

export function attachMapResilience({
  map,
  getGlLayer,
  onContextLostRecovery,
  onRetryStyle,
}: MapResilienceOptions): MapResilienceHandle {
  let boundCanvas: HTMLCanvasElement | null = null

  const syncMapAndGl = (): void => {
    map.invalidateSize({ animate: false })
    const glMap = getGlLayer()?.getMaplibreMap()
    glMap?.resize()
    glMap?.triggerRepaint()
  }

  const recoverOrSync = (): void => {
    if (!getGlLayer()?.getMaplibreMap()) onContextLostRecovery?.()
    else syncMapAndGl()
  }

  const onVisibilityChange = (): void => {
    if (document.visibilityState !== 'visible') return
    syncMapAndGl()
    onRetryStyle?.()
  }

  const onOnline = (): void => onRetryStyle?.()

  const onPageShow = (event: PageTransitionEvent): void => {
    if (!event.persisted) return
    recoverOrSync()
    onRetryStyle?.()
  }

  const onContextLost = (event: Event): void => event.preventDefault()

  const onContextRestored = (): void => {
    recoverOrSync()
    onRetryStyle?.()
  }

  const unbindCanvas = (): void => {
    if (!boundCanvas) return
    boundCanvas.removeEventListener('webglcontextlost', onContextLost)
    boundCanvas.removeEventListener('webglcontextrestored', onContextRestored)
    boundCanvas = null
  }

  const bindCanvas = (canvas: HTMLCanvasElement | null): void => {
    if (boundCanvas === canvas) return
    unbindCanvas()
    if (!canvas) return
    boundCanvas = canvas
    canvas.addEventListener('webglcontextlost', onContextLost)
    canvas.addEventListener('webglcontextrestored', onContextRestored)
  }

  document.addEventListener('visibilitychange', onVisibilityChange)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener('online', onOnline)

  return {
    bindCanvas,
    cleanup: (): void => {
      unbindCanvas()
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('online', onOnline)
    },
  }
}
