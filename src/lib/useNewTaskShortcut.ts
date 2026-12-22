import { useEffect, useRef } from 'react'
import { isTyping } from './useSearchShortcut'

/** Starts a task with "N" on desktop, except while typing, with a modifier key or with a sheet open. */
export function useNewTaskShortcut(enabled: boolean, onNew: () => void) {
  const latest = useRef(onNew)
  useEffect(() => {
    latest.current = onNew
  })
  useEffect(() => {
    if (!enabled) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'n' || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (isTyping(e.target) || document.querySelector('[aria-modal="true"]')) return
      e.preventDefault()
      latest.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [enabled])
}
