import { useCallback, useEffect, useRef, useState } from 'react'
import type { Task } from '../data/types'

const UNDO_MS = 8000

/** Something just changed, kept for a few seconds so it can be undone (the Undo bar shows while it's set). */
export function useUndoWindow<T>() {
  const [value, setValue] = useState<T | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const remember = useCallback((next: T) => {
    window.clearTimeout(timer.current)
    setValue(next)
    timer.current = window.setTimeout(() => setValue(null), UNDO_MS)
  }, [])

  const forget = useCallback(() => {
    window.clearTimeout(timer.current)
    setValue(null)
  }, [])

  return { value, remember, forget }
}

/** The task just ticked off on Today, kept for a few seconds so it can be undone after it leaves the list. */
export function useJustDone() {
  const { value: task, remember, forget } = useUndoWindow<Task>()
  return { task, remember, forget }
}
