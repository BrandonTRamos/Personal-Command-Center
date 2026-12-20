import { useEffect, useRef, useState, type HTMLAttributes, type TouchEvent } from 'react'
import { dropIndex, moveItem, shiftFor } from './reorder'

const HOLD_MS = 400
const SLOP = 8
const EDGE = 90
const EDGE_BOTTOM = 150 // clears floating tab bar

type Drag = {
  id: string
  from: number
  to: number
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

export function useReorder(ids: string[], onReorder: (ids: string[]) => void, enabled = true) {
  const rows = useRef(new Map<string, HTMLDivElement>())
  const list = useRef<HTMLElement | null>(null)
  const drag = useRef<Drag | null>(null)
  const hold = useRef<{ id: string; x: number; y: number; timer: number } | null>(null)
  const swallowClick = useRef(false)
  const scrolling = useRef<number | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)

  // Non-passive listener must be registered before the gesture starts to prevent scroll during drag.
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

  const autoScroll = () => {
    const d = drag.current,
      el = list.current?.closest('.screen') ?? document.scrollingElement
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
    const at = ids.indexOf(id),
      els = ids.map((x) => rows.current.get(x))
    if (at < 0 || !list.current || els.some((el) => !el) || !hold.current) return
    const listTop = list.current.getBoundingClientRect().top
    const rects = (els as HTMLElement[]).map((el) => el.getBoundingClientRect())
    const mids = rects.map((r) => r.top - listTop + r.height / 2)
    drag.current = {
      id,
      from: at,
      to: at,
      startY: hold.current.y,
      listTop,
      lastY: hold.current.y,
      mids,
      height: rects[at].height,
      min: rects[0].top - listTop - (rects[at].top - listTop),
      max: rects[rects.length - 1].bottom - listTop - (rects[at].bottom - listTop),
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
    swallowClick.current = true
    window.setTimeout(() => (swallowClick.current = false), 400)
    if (d.to !== d.from) onReorder(moveItem(ids, d.from, d.to))
  }

  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- to review: keep hold cancellation tied to unmount
  useEffect(() => () => cancelHold(), [])

  const endTouch = () => {
    cancelHold()
    finish()
  }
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
          // Avoid stopPropagation so the list's non-passive touchmove listener still blocks scroll.
          onTouchMoveCapture: (e: TouchEvent) => {
            const t = e.touches[0]
            if (drag.current) {
              drag.current.lastY = t.clientY
              follow()
            } else if (hold.current && Math.hypot(t.clientX - hold.current.x, t.clientY - hold.current.y) > SLOP)
              cancelHold()
          },
          onTouchEndCapture: endTouch,
          onTouchCancelCapture: endTouch,
          onClickCapture: (e) => {
            if (!swallowClick.current) return
            swallowClick.current = false
            e.preventDefault()
            e.stopPropagation()
          },
          onContextMenu: (e) => e.preventDefault(),
        }
      : {}),
  })

  return { listRef, rowProps, dragging }
}
