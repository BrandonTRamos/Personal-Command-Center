import { useRef, useState, type ReactNode, type TouchEvent } from 'react'

type Action = { label: string; onSwipe: () => void }

type Props = {
  className: string
  children: ReactNode
  /** Revealed when the row is dragged to the right. */
  right?: Action
  /** Revealed when the row is dragged to the left. */
  left?: Action
}

/** How far a row must be dragged before letting go triggers its action. */
const TRIGGER = 84
const MAX_DRAG = 140

/**
 * A list row that can be swiped sideways to run an action, like iOS Mail. Only a clearly sideways drag counts,
 * so vertical scrolling and taps work as normal.
 */
export function SwipeRow({ className, children, right, left }: Props) {
  const [dx, setDx] = useState(0)
  const [dragging, setDragging] = useState(false)
  const gesture = useRef<{ x: number; y: number; axis: 'x' | 'y' | null } | null>(null)

  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    gesture.current = { x: t.clientX, y: t.clientY, axis: null }
  }

  const onTouchMove = (e: TouchEvent) => {
    const g = gesture.current
    if (!g) return
    const t = e.touches[0]
    const mx = t.clientX - g.x
    const my = t.clientY - g.y
    if (!g.axis && (Math.abs(mx) > 10 || Math.abs(my) > 10)) g.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
    if (g.axis !== 'x') return
    const allowed = (mx > 0 && right) || (mx < 0 && left) ? mx : 0
    setDragging(true)
    setDx(Math.max(-MAX_DRAG, Math.min(MAX_DRAG, allowed)))
  }

  const onTouchEnd = () => {
    if (gesture.current?.axis === 'x') {
      if (dx >= TRIGGER) right?.onSwipe()
      else if (dx <= -TRIGGER) left?.onSwipe()
    }
    gesture.current = null
    setDragging(false)
    setDx(0)
  }

  const armed = Math.abs(dx) >= TRIGGER
  return (
    <div className="swipe">
      {right && dx > 0 && (
        <div className="swipe-bg swipe-right" data-armed={armed} aria-hidden="true">
          {right.label}
        </div>
      )}
      {left && dx < 0 && (
        <div className="swipe-bg swipe-left" data-armed={armed} aria-hidden="true">
          {left.label}
        </div>
      )}
      <div
        className={`swipe-content ${className}`}
        style={{ transform: `translateX(${dx}px)`, transition: dragging ? 'none' : 'transform 180ms ease' }}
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
