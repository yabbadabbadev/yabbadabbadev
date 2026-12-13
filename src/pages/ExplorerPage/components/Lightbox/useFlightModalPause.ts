import type React from 'react'
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'

interface UseFlightModalPauseOptions {
  active: boolean
  resetKey: string | null
}

interface InteractionPauseState {
  token: string
  mouseHovered: boolean
  touchHeld: boolean
  keyboardPaused: boolean
}

export interface UseFlightModalPauseResult {
  isPaused: boolean
  wrapperHandlers: {
    onPointerEnter: (event: React.PointerEvent<HTMLDivElement>) => void
    onPointerLeave: (event: React.PointerEvent<HTMLDivElement>) => void
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => void
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => void
    onPointerCancel: (event: React.PointerEvent<HTMLDivElement>) => void
  }
  handleDialogKeyDown: (event: React.KeyboardEvent<HTMLDialogElement>) => void
}

const isInteractiveTarget = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  target.closest('button, a, input, select, textarea, [role="button"]') !== null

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

const getWindowInactiveSnapshot = (): boolean =>
  typeof document !== 'undefined' && (document.hidden || !document.hasFocus())

const createEmptyPauseState = (token: string): InteractionPauseState => ({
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
  const [pauseState, setPauseState] = useState<InteractionPauseState>(() =>
    createEmptyPauseState(token),
  )
  const activeTouchPointersRef = useRef<Set<number>>(new Set())

  const isWindowInactive = useSyncExternalStore(
    subscribeWindowActivity,
    getWindowInactiveSnapshot,
    () => false,
  )

  useEffect(() => {
    activeTouchPointersRef.current.clear()
  }, [token])

  const updateInteraction = useCallback(
    (
      updater: (
        current: InteractionPauseState,
      ) => Partial<InteractionPauseState>,
    ): void => {
      setPauseState((prev) => {
        const base = prev.token === token ? prev : createEmptyPauseState(token)
        return { ...base, ...updater(base) }
      })
    },
    [token],
  )

  const setMouseHovered = useCallback(
    (hovered: boolean) =>
      (event: React.PointerEvent<HTMLDivElement>): void => {
        if (active && event.pointerType === 'mouse') {
          updateInteraction(() => ({ mouseHovered: hovered }))
        }
      },
    [active, updateInteraction],
  )

  const onPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>): void => {
      if (!active || event.pointerType === 'mouse') return
      activeTouchPointersRef.current.add(event.pointerId)
      updateInteraction(() => ({ touchHeld: true }))
    },
    [active, updateInteraction],
  )

  const onPointerRelease = useCallback(
    (event: React.PointerEvent<HTMLDivElement>): void => {
      if (!active || event.pointerType === 'mouse') return
      activeTouchPointersRef.current.delete(event.pointerId)
      const touchHeld = activeTouchPointersRef.current.size > 0
      updateInteraction(() => ({ touchHeld }))
    },
    [active, updateInteraction],
  )

  const handleDialogKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDialogElement>): void => {
      if (!active || event.key === 'Escape') return
      if (
        event.key === 'p' ||
        event.key === 'P' ||
        (event.key === ' ' && !isInteractiveTarget(event.target))
      ) {
        event.preventDefault()
        updateInteraction((cur) => ({ keyboardPaused: !cur.keyboardPaused }))
      }
    },
    [active, updateInteraction],
  )

  const cur = pauseState.token === token ? pauseState : null
  const isPaused =
    active &&
    Boolean(
      cur?.mouseHovered ||
      cur?.touchHeld ||
      cur?.keyboardPaused ||
      isWindowInactive,
    )

  return {
    isPaused,
    wrapperHandlers: {
      onPointerEnter: setMouseHovered(true),
      onPointerLeave: setMouseHovered(false),
      onPointerDown,
      onPointerUp: onPointerRelease,
      onPointerCancel: onPointerRelease,
    },
    handleDialogKeyDown,
  }
}
