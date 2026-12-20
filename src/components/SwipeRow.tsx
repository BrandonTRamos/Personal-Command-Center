import { useRef, useState, type ReactNode, type TouchEvent } from 'react'
import type { RowDragProps } from '../lib/useReorder'

type Action = { label: string; onSwipe: () => void }

type Props = {
  className: string
  children: ReactNode
  /** Revealed when the row is dragged to the right. */
  right?: Action
  /** Revealed when the row is dragged to the left. */
  left?: Action
  /** Touch and hold to drag the row to another place in its list (`rowProps` from useReorder). */
  reorder?: RowDragProps
}

/** How far a row must be dragged before letting go triggers its action. */
const TRIGGER = 84
const MAX_DRAG = 140

/**
 * A list row that can be swiped sideways to run an action, like iOS Mail. Only a clearly sideways drag counts,
 * so vertical scrolling and taps work as normal.
 */
export function SwipeRow({ className, children, right, left, reorder }: Props) {
  // The drag moves the row directly; React only re-renders when the revealed side or its armed state changes.
  const [reveal, setReveal] = useState<{ side: 'right' | 'left'; armed: boolean } | null>(null)
  const content = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ x: number; y: number; axis: 'x' | 'y' | null; dx: number } | null>(null)

  const move = (dx: number, animate: boolean) => {
    const el = content.current
    if (!el) return
    el.style.transition = animate ? 'transform 180ms ease' : 'none'
    el.style.transform = dx ? `translateX(${dx}px)` : ''
  }

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    gesture.current = { x: t.clientX, y: t.clientY, axis: null, dx: 0 }
  }

  const onTouchMove = (e: TouchEvent) => {
    const g = gesture.current
    // Held and lifted for reordering: the drag moves the row, not a swipe.
    if (!g || reorder?.['data-dragging']) return
    const t = e.touches[0]
    const mx = t.clientX - g.x
    const my = t.clientY - g.y
    if (!g.axis && (Math.abs(mx) > 10 || Math.abs(my) > 10)) g.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
    if (g.axis !== 'x') return
    const allowed = (mx > 0 && right) || (mx < 0 && left) ? mx : 0
    g.dx = Math.max(-MAX_DRAG, Math.min(MAX_DRAG, allowed))
    move(g.dx, false)
    const next = g.dx
      ? { side: g.dx > 0 ? ('right' as const) : ('left' as const), armed: Math.abs(g.dx) >= TRIGGER }
      : null
    setReveal((prev) => (prev?.side === next?.side && prev?.armed === next?.armed ? prev : next))
  }

  const onTouchEnd = () => {
    const g = gesture.current
    if (g?.axis === 'x') {
      if (g.dx >= TRIGGER) right?.onSwipe()
      else if (g.dx <= -TRIGGER) left?.onSwipe()
    }
    gesture.current = null
    move(0, true)
    setReveal(null)
  }

  return (
    <div className="swipe" {...reorder}>
      {right && reveal?.side === 'right' && (
        <div className="swipe-bg swipe-right" data-armed={reveal.armed} aria-hidden="true">
          {right.label}
        </div>
      )}
      {left && reveal?.side === 'left' && (
        <div className="swipe-bg swipe-left" data-armed={reveal.armed} aria-hidden="true">
          {left.label}
        </div>
      )}
      <div
        ref={content}
        className={`swipe-content ${className}`}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
      >
        {children}
      </div>
    </div>
  )
}
