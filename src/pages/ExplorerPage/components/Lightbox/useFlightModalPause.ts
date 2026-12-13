import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

type PointerHandler = (event: ReactPointerEvent<HTMLDivElement>) => void

interface UseFlightModalPauseOptions {
  active: boolean
  resetKey: string | null
}

interface PauseState {
  token: string
  mouseHovered: boolean
  touchHeld: boolean
  keyboardPaused: boolean
}

export interface UseFlightModalPauseResult {
  isPaused: boolean
  wrapperHandlers: {
    onPointerEnter: PointerHandler
    onPointerLeave: PointerHandler
    onPointerDown: PointerHandler
    onPointerUp: PointerHandler
    onPointerCancel: PointerHandler
  }
  handleDialogKeyDown: (event: KeyboardEvent<HTMLDialogElement>) => void
}

const INTERACTIVE = 'button, a, input, select, textarea, [role="button"]'
const isInteractive = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement && target.closest(INTERACTIVE) !== null

const subscribeWindowActivity = (onChange: () => void): (() => void) => {
  document.addEventListener('visibilitychange', onChange)
  window.addEventListener('blur', onChange)
  window.addEventListener('focus', onChange)
  return () => {
    document.removeEventListener('visibilitychange', onChange)
    window.removeEventListener('blur', onChange)
    window.removeEventListener('focus', onChange)
  }
}

const isWindowHiddenOrBlurred = (): boolean =>
  typeof document !== 'undefined' && (document.hidden || !document.hasFocus())

const emptyState = (token: string): PauseState => ({
  token,
  mouseHovered: false,
  touchHeld: false,
  keyboardPaused: false,
})

export const useFlightModalPause = ({
  active,
  resetKey,
}: UseFlightModalPauseOptions): UseFlightModalPauseResult => {
  const token = `${active}:${resetKey ?? ''}`
  const [state, setState] = useState(() => emptyState(token))
  const touchPointersRef = useRef(new Set<number>())

  const isWindowInactive = useSyncExternalStore(
    subscribeWindowActivity,
    isWindowHiddenOrBlurred,
    () => false,
  )

  const patchState = useCallback(
    (patch: (s: PauseState) => Partial<PauseState>): void => {
      setState((prev) => {
        const base = prev.token === token ? prev : emptyState(token)
        return { ...base, ...patch(base) }
      })
    },
    [token],
  )

  const releasePointer = useCallback(
    (pointerId: number, pointerType: string): void => {
      if (!active || pointerType === 'mouse') return
      if (!touchPointersRef.current.delete(pointerId)) return
      patchState(() => ({ touchHeld: touchPointersRef.current.size > 0 }))
    },
    [active, patchState],
  )

  useEffect(() => {
    touchPointersRef.current.clear()
    if (!active) return
    const onWinRelease = (e: PointerEvent): void =>
      releasePointer(e.pointerId, e.pointerType)
    window.addEventListener('pointerup', onWinRelease)
    window.addEventListener('pointercancel', onWinRelease)
    return () => {
      window.removeEventListener('pointerup', onWinRelease)
      window.removeEventListener('pointercancel', onWinRelease)
    }
  }, [active, token, releasePointer])

  const onHover =
    (mouseHovered: boolean): PointerHandler =>
    (e): void => {
      if (active && e.pointerType === 'mouse')
        patchState(() => ({ mouseHovered }))
    }

  const onPointerDown: PointerHandler = (e): void => {
    if (!active || e.pointerType === 'mouse') return
    touchPointersRef.current.add(e.pointerId)
    patchState(() => ({ touchHeld: true }))
  }

  const onPointerRelease: PointerHandler = (e): void =>
    releasePointer(e.pointerId, e.pointerType)

  const handleDialogKeyDown = (e: KeyboardEvent<HTMLDialogElement>): void => {
    if (!active || e.key === 'Escape') return
    const isPauseKey =
      e.key.toLowerCase() === 'p' || (e.key === ' ' && !isInteractive(e.target))
    if (!isPauseKey) return
    e.preventDefault()
    if (!e.repeat)
      patchState((cur) => ({ keyboardPaused: !cur.keyboardPaused }))
  }

  const cur = state.token === token ? state : null
  const interactionPaused =
    cur?.mouseHovered || cur?.touchHeld || cur?.keyboardPaused
  const isPaused = active && Boolean(interactionPaused || isWindowInactive)

  return {
    isPaused,
    wrapperHandlers: {
      onPointerEnter: onHover(true),
      onPointerLeave: onHover(false),
      onPointerDown,
      onPointerUp: onPointerRelease,
      onPointerCancel: onPointerRelease,
    },
    handleDialogKeyDown,
  }
}
