import { useEffect, useRef, useState, type HTMLAttributes, type TouchEvent } from 'react'
import { dropIndex, moveItem, shiftFor } from './reorder'

/** How long a finger rests on a row before it lifts for dragging. */
const HOLD_MS = 400
/** Moving further than this before then is a scroll or a swipe, not a hold. */
const SLOP = 8
/** Within this distance of the top or bottom of the screen, a drag scrolls the list. */
const EDGE = 90
const EDGE_BOTTOM = 150 // clears the floating tab bar

type Drag = {
  id: string
  from: number
  to: number
  /** Where the finger started, and the list's top then (the list may scroll during the drag). */
  startY: number
  listTop: number
  lastY: number
  mids: number[]
  height: number
  min: number
  max: number
  rows: HTMLElement[]
}

export type RowDragProps = HTMLAttributes<HTMLDivElement> & {
  ref: (el: HTMLDivElement | null) => void
  'data-dragging'?: boolean
}

/**
 * Touch and hold a row, then drag it up or down to reorder the list (phone). `ids` is the list as shown, top to
 * bottom; `onReorder` gets it in the new order on drop. The rows move directly while dragging (no re-render per
 * touch), and the screen doesn't scroll under the finger except near its top and bottom edges.
 */
export function useReorder(ids: string[], onReorder: (ids: string[]) => void, enabled = true) {
  const rows = useRef(new Map<string, HTMLDivElement>())
  const list = useRef<HTMLElement | null>(null)
  const drag = useRef<Drag | null>(null)
  const hold = useRef<{ id: string; x: number; y: number; timer: number } | null>(null)
  const swallowClick = useRef(false)
  const scrolling = useRef<number | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)

  // Scrolling has to be blocked from a listener that isn't passive (React's touch listeners are), and it has to be
  // in place before the gesture starts, so it sits on the list and only acts during a drag.
  const block = useRef((e: globalThis.TouchEvent) => {
    if (drag.current) e.preventDefault()
  })
  const listRef = (el: HTMLElement | null) => {
    if (list.current === el) return
    list.current?.removeEventListener('touchmove', block.current)
    el?.addEventListener('touchmove', block.current, { passive: false })
    list.current = el
  }

  const cancelHold = () => {
    if (hold.current) window.clearTimeout(hold.current.timer)
    hold.current = null
  }

  const scroller = () => list.current?.closest('.screen') ?? document.scrollingElement

  /** Places the dragged row under the finger and moves the others out of its way. */
  const follow = () => {
    const d = drag.current
    if (!d || !list.current) return
    const top = list.current.getBoundingClientRect().top
    const dy = Math.max(d.min, Math.min(d.max, d.lastY - top - (d.startY - d.listTop)))
    d.to = dropIndex(d.mids, d.from, d.mids[d.from] + dy)
    d.rows.forEach((el, i) => {
      if (i === d.from) {
        el.style.transform = `translateY(${dy}px) scale(1.02)`
        return
      }
      el.style.transition = 'transform 150ms ease'
      el.style.transform = `translateY(${shiftFor(i, d.from, d.to, d.height)}px)`
    })
  }

  /** Near the top or bottom edge, keeps the screen scrolling while the finger rests there. */
  const autoScroll = () => {
    const d = drag.current
    const el = scroller()
    if (!d || !el) {
      scrolling.current = null
      return
    }
    const step = d.lastY < EDGE ? -8 : d.lastY > window.innerHeight - EDGE_BOTTOM ? 8 : 0
    if (step) {
      el.scrollTop += step
      follow()
    }
    scrolling.current = window.requestAnimationFrame(autoScroll)
  }

  const start = (id: string) => {
    const at = ids.indexOf(id)
    const els = ids.map((x) => rows.current.get(x))
    if (at < 0 || !list.current || els.some((el) => !el) || !hold.current) return
    const listTop = list.current.getBoundingClientRect().top
    const rects = (els as HTMLElement[]).map((el) => el.getBoundingClientRect())
    const mids = rects.map((r) => r.top - listTop + r.height / 2)
    const first = rects[0].top - listTop
    const last = rects[rects.length - 1].bottom - listTop
    drag.current = {
      id,
      from: at,
      to: at,
      startY: hold.current.y,
      listTop,
      lastY: hold.current.y,
      mids,
      height: rects[at].height,
      min: first - (rects[at].top - listTop),
      max: last - (rects[at].bottom - listTop),
      rows: els as HTMLElement[],
    }
    hold.current = null
    setDragging(id)
    navigator.vibrate?.(10)
    follow()
    scrolling.current = window.requestAnimationFrame(autoScroll)
  }

  const finish = () => {
    const d = drag.current
    drag.current = null
    if (scrolling.current !== null) window.cancelAnimationFrame(scrolling.current)
    scrolling.current = null
    if (!d) return
    d.rows.forEach((el) => {
      el.style.transition = ''
      el.style.transform = ''
    })
    setDragging(null)
    // The finger lifting would otherwise also count as a tap and open the task.
    swallowClick.current = true
    window.setTimeout(() => (swallowClick.current = false), 400)
    if (d.to !== d.from) onReorder(moveItem(ids, d.from, d.to))
  }

  // A hold that hasn't lifted yet is forgotten if the list goes away.
  useEffect(() => () => cancelHold(), [])

  const rowProps = (id: string): RowDragProps => ({
    ref: (el) => {
      if (el) rows.current.set(id, el)
      else rows.current.delete(id)
    },
    'data-dragging': dragging === id || undefined,
    ...(enabled && ids.length > 1
      ? {
          onTouchStart: (e: TouchEvent) => {
            const t = e.touches[0]
            cancelHold()
            hold.current = { id, x: t.clientX, y: t.clientY, timer: window.setTimeout(() => start(id), HOLD_MS) }
          },
          // No stopPropagation here: React runs capture handlers at its root, so stopping the event would also keep
          // it from the list's scroll blocker. SwipeRow ignores a row being dragged instead (`data-dragging`), and
          // DaySwipe ignores touches that start on a row.
          onTouchMoveCapture: (e: TouchEvent) => {
            const t = e.touches[0]
            if (drag.current) {
              drag.current.lastY = t.clientY
              follow()
            } else if (hold.current && Math.hypot(t.clientX - hold.current.x, t.clientY - hold.current.y) > SLOP) {
              cancelHold()
            }
          },
          onTouchEndCapture: () => {
            cancelHold()
            finish()
          },
          onTouchCancelCapture: () => {
            cancelHold()
            finish()
          },
          onClickCapture: (e) => {
            if (!swallowClick.current) return
            swallowClick.current = false
            e.preventDefault()
            e.stopPropagation()
          },
          // A long press would otherwise bring up the browser's menu.
          onContextMenu: (e) => e.preventDefault(),
        }
      : {}),
  })

  return { listRef, rowProps, dragging }
}
