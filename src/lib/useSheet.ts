import { useCallback, useEffect, useRef } from 'react'
import { canStartDrag, firstMove, shouldDismiss } from './sheetDrag'
import { useEscape } from './useEscape'

const CONTROLS = 'textarea, select, input[type="range"], [data-no-sheet-drag]'
const OUT_MS = 220
const BACK_MS = 260

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

/**
 * What every sheet needs to close: Escape (desktop) and, on the phone, a swipe down from its top (or from anywhere
 * while its content is scrolled to the top), like iOS sheets. Put the returned ref on the `.sheet` element.
 * The drag moves the sheet directly, without re-rendering. Desktop dialogs (outside `.app`) don't drag.
 */
export function useSheet(onClose: () => void) {
  useEscape(onClose)
  const latest = useRef(onClose)
  useEffect(() => {
    latest.current = onClose
  })
  const detach = useRef<(() => void) | null>(null)

  return useCallback((el: HTMLElement | null) => {
    detach.current?.()
    detach.current = null
    if (!el) return

    let g: { x: number; y: number; state: 'maybe' | 'drag' | 'pass'; dy: number; lastY: number; lastT: number; v: number } | null = null

    const set = (dy: number, ms: number) => {
      el.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.32, 0.72, 0, 1)` : 'none'
      el.style.transform = dy ? `translateY(${dy}px)` : ''
    }

    const onStart = (e: TouchEvent) => {
      g = null
      const target = e.target as Element
      if (e.touches.length !== 1 || target.closest('.sheet') !== el || !el.closest('.app')) return
      const t = e.touches[0]
      const ok = canStartDrag({
        offsetFromTop: t.clientY - el.getBoundingClientRect().top,
        scrollTop: el.scrollTop,
        onControl: Boolean(target.closest(CONTROLS)),
      })
      if (ok) g = { x: t.clientX, y: t.clientY, state: 'maybe', dy: 0, lastY: t.clientY, lastT: e.timeStamp, v: 0 }
    }

    const onMove = (e: TouchEvent) => {
      if (!g || g.state === 'pass') return
      const t = e.touches[0]
      const dx = t.clientX - g.x
      const dy = t.clientY - g.y
      if (g.state === 'maybe') {
        const read = firstMove(dx, dy)
        if (read === null) {
          // Hold off the browser's own scrolling until the direction is clear, but only for downward starts.
          if (dy >= 0 && e.cancelable) e.preventDefault()
          return
        }
        g.state = read
        if (read === 'pass') return
        el.style.animation = 'none'
      }
      if (e.cancelable) e.preventDefault()
      const dt = e.timeStamp - g.lastT
      if (dt > 0) g.v = (t.clientY - g.lastY) / dt
      g.lastY = t.clientY
      g.lastT = e.timeStamp
      g.dy = Math.max(0, dy)
      set(g.dy, 0)
    }

    const onEnd = () => {
      const gesture = g
      g = null
      if (gesture?.state !== 'drag') return
      if (!shouldDismiss(gesture.dy, gesture.v, el.offsetHeight)) {
        set(0, BACK_MS)
        return
      }
      const backdrop = el.parentElement
      if (reducedMotion()) {
        latest.current()
        return
      }
      set(el.offsetHeight + 40, OUT_MS)
      if (backdrop) {
        backdrop.style.transition = `background-color ${OUT_MS}ms ease`
        backdrop.style.backgroundColor = 'transparent'
      }
      window.setTimeout(() => {
        latest.current()
        // If the sheet is still there (closing was refused), put it back.
        requestAnimationFrame(() => {
          if (!el.isConnected) return
          set(0, BACK_MS)
          if (backdrop) backdrop.style.backgroundColor = ''
        })
      }, OUT_MS)
    }

    el.addEventListener('touchstart', onStart, { passive: true })
    el.addEventListener('touchmove', onMove, { passive: false })
    el.addEventListener('touchend', onEnd)
    el.addEventListener('touchcancel', onEnd)
    detach.current = () => {
      el.removeEventListener('touchstart', onStart)
      el.removeEventListener('touchmove', onMove)
      el.removeEventListener('touchend', onEnd)
      el.removeEventListener('touchcancel', onEnd)
    }
  }, [])
}
