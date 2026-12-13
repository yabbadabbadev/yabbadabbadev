import { useEffect, useRef, useState } from 'react'

export interface UseAutoAdvanceTimerOptions {
  active: boolean
  durationMs: number
  paused: boolean
  resetKey: string | number | null
  onComplete: () => void
}

export interface UseAutoAdvanceTimerResult {
  progress: number
}

interface ProgressSnapshot {
  token: string
  value: number
}

export const useAutoAdvanceTimer = ({
  active,
  durationMs,
  paused,
  resetKey,
  onComplete,
}: UseAutoAdvanceTimerOptions): UseAutoAdvanceTimerResult => {
  const token = `${active}:${resetKey ?? ''}:${durationMs}`
  const [snapshot, setSnapshot] = useState<ProgressSnapshot>({
    token,
    value: 1,
  })
  const elapsedRef = useRef<number>(0)
  const lastFrameTimeRef = useRef<number | null>(null)
  const completedRef = useRef<boolean>(false)
  const onCompleteRef = useRef<() => void>(onComplete)

  onCompleteRef.current = onComplete

  useEffect(() => {
    elapsedRef.current = 0
    lastFrameTimeRef.current = null
    completedRef.current = false
  }, [token])

  useEffect(() => {
    if (!active || paused || completedRef.current) {
      lastFrameTimeRef.current = null
      return
    }

    let rafId: number | null = null

    const tick = (timestamp: number): void => {
      if (durationMs <= 0) {
        completedRef.current = true
        rafId = null
        setSnapshot({ token, value: 0 })
        onCompleteRef.current()
        return
      }

      if (lastFrameTimeRef.current === null) {
        lastFrameTimeRef.current = timestamp
      } else {
        elapsedRef.current += Math.max(0, timestamp - lastFrameTimeRef.current)
        lastFrameTimeRef.current = timestamp
      }

      const remaining = Math.max(0, 1 - elapsedRef.current / durationMs)
      setSnapshot({ token, value: remaining })

      if (remaining <= 0) {
        completedRef.current = true
        rafId = null
        onCompleteRef.current()
        return
      }

      rafId = window.requestAnimationFrame(tick)
    }

    rafId = window.requestAnimationFrame(tick)

    return () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId)
      }
      lastFrameTimeRef.current = null
    }
  }, [active, paused, durationMs, token])

  return {
    progress: active && snapshot.token === token ? snapshot.value : 1,
  }
}
