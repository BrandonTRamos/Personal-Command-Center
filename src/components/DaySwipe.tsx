import { useEffect, useRef, type ReactNode, type TouchEvent } from 'react'

type Props = {
  /** Called with 1 for the next day (swipe left) or -1 for the previous one (swipe right). */
  onStep: (dir: 1 | -1) => void
  children: ReactNode
  className?: string
}

/** How far a swipe must go to change the day. */
const TRIGGER = 60
const OUT_MS = 140
const IN_MS = 200

/**
 * Runs a function later, unless the component has gone. On its own because the cleanup lives as long as the component:
 * inside DaySwipe it would keep the first render's lists in memory too.
 */
function useTimers() {
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  return (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms))
}

/**
 * Swipe sideways to step through days. The content follows the finger, slides out and the next day slides in from the
 * other side. Swipes that start on a task row are left to the row (Done / Tomorrow), and only a clearly sideways drag
 * counts, so scrolling and taps work as normal. The drag moves the element directly, without re-rendering.
 */
export function DaySwipe({ onStep, children, className = '' }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; dx: number } | null>(null)
  const later = useTimers()

  const place = (dx: number, ms: number) => {
    const el = ref.current
    if (!el) return
    el.style.transition = ms ? `transform ${ms}ms ease, opacity ${ms}ms ease` : 'none'
    el.style.transform = dx ? `translateX(${dx}px)` : ''
    el.style.opacity = dx ? String(Math.max(0, 1 - Math.abs(dx) / (el.offsetWidth || 1))) : ''
  }

  const step = (dir: 1 | -1) => {
    const el = ref.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      place(0, 0)
      onStep(dir)
      return
    }
    const width = el.offsetWidth
    place(-dir * width, OUT_MS)
    later(OUT_MS, () => {
      onStep(dir)
      place(dir * width * 0.4, 0)
      // Let the new position apply before animating back to the middle.
      void el.offsetWidth
      place(0, IN_MS)
    })
  }

  const onTouchStart = (e: TouchEvent) => {
    if ((e.target as Element).closest('.swipe')) return
    const t = e.touches[0]
    gesture.current = { x: t.clientX, y: t.clientY, axis: null, dx: 0 }
  }

  const onTouchMove = (e: TouchEvent) => {
    const g = gesture.current
    if (!g) return
    const t = e.touches[0]
    const mx = t.clientX - g.x
    const my = t.clientY - g.y
    if (!g.axis && (Math.abs(mx) > 10 || Math.abs(my) > 10)) g.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
    if (g.axis !== 'x') return
    g.dx = mx
    place(mx, 0)
  }

  const onTouchEnd = () => {
    const g = gesture.current
    gesture.current = null
    if (g?.axis !== 'x') return
    if (Math.abs(g.dx) >= TRIGGER) step(g.dx < 0 ? 1 : -1)
    else place(0, 180)
  }

  return (
    <div
      ref={ref}
      className={`day-swipe ${className}`}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={onTouchEnd}
    >
      {children}
    </div>
  )
}
