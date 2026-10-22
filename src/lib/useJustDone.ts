import { useCallback, useEffect, useRef, useState } from 'react'
import type { Task } from '../data/types'

const UNDO_MS = 8000

/** The task just ticked off on Today, kept for a few seconds so it can be undone after it leaves the list. */
export function useJustDone() {
  const [task, setTask] = useState<Task | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  const remember = useCallback((t: Task) => {
    window.clearTimeout(timer.current)
    setTask(t)
    timer.current = window.setTimeout(() => setTask(null), UNDO_MS)
  }, [])

  const forget = useCallback(() => {
    window.clearTimeout(timer.current)
    setTask(null)
  }, [])

  return { task, remember, forget }
}
