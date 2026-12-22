import { useEffect, useLayoutEffect, useRef } from 'react'

// Open sheets, newest last. Escape closes only the top one (e.g. the delete prompt over a task sheet).
const open: (() => void)[] = []

function onKeyDown(e: KeyboardEvent) {
  if (e.key !== 'Escape' || !open.length) return
  e.preventDefault()
  open[open.length - 1]()
}

/** Closes a sheet or dialog when Escape is pressed, so desktop users needn't reach for the mouse. */
export function useEscape(onClose: () => void) {
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  // Listening by the time the sheet can be seen, so an early Escape isn't lost.
  useLayoutEffect(() => {
    const close = () => latest.current()
    if (!open.length) document.addEventListener('keydown', onKeyDown)
    open.push(close)
    return () => {
      open.splice(open.indexOf(close), 1)
      if (!open.length) document.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}
