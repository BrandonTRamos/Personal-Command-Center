import { useRef, useState, type PointerEvent } from 'react'
import { TabGlass } from './TabGlass'
import { MOBILE_TABS, type MobileTab } from './tabs'

export type { Tab } from './tabs'

type Props = {
  onClickCapture: React.MouseEventHandler<HTMLElement>
  active: MobileTab
  onChange: (tab: MobileTab) => void
  /** Tabs with something new, marked with a dot (e.g. unread briefings). */
  dots?: Partial<Record<MobileTab, boolean>>
}

export function TabBar({ onClickCapture, active, onChange, dots }: Props) {
  const gesture = useRef<{ pointer: number; start: number; dragging: boolean } | null>(null)
  const [position, setPosition] = useState<number | null>(null)
  const suppressClick = useRef(false)

  function start(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return
    suppressClick.current = false
    const button = (event.target as Element).closest('button')
    if (!button) return
    // Keep ordinary taps on the button, even when the finger moves a few pixels.
    button.setPointerCapture(event.pointerId)
    gesture.current = { pointer: event.pointerId, start: event.clientX, dragging: false }
  }

  function move(event: PointerEvent<HTMLElement>) {
    const current = gesture.current
    if (!current || current.pointer !== event.pointerId) return
    if (!current.dragging && Math.abs(event.clientX - current.start) < 6) return
    current.dragging = true
    const first = event.currentTarget.querySelector('button')!.getBoundingClientRect()
    const offset = (event.clientX - first.left) / first.width - 0.5
    const next = Math.max(0, Math.min(MOBILE_TABS.length - 1, offset))
    setPosition(next)
    return next
  }

  function cancel(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.pointer !== event.pointerId) return
    // A captured pointer can also click its original button after release.
    if (gesture.current.dragging) suppressClick.current = true
    gesture.current = null
    setPosition(null)
  }

  function release(event: PointerEvent<HTMLElement>) {
    const next = move(event)
    cancel(event)
    if (next === undefined) return
    onChange(MOBILE_TABS[Math.round(next)].id)
  }

  return (
    <nav
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClickCapture={(event) => {
        if (suppressClick.current && event.detail > 0) {
          event.stopPropagation()
          suppressClick.current = false
          return
        }
        onClickCapture(event)
      }}
      className="tabbar"
      aria-label="Main"
    >
      <TabGlass />
      {position !== null && (
        <span
          aria-hidden="true"
          className="tab-lens"
          style={{ width: `calc((100% - 10px) / ${MOBILE_TABS.length})`, transform: `translateX(${position * 100}%)` }}
        />
      )}
      {MOBILE_TABS.map(({ id, label, Icon }, index) => {
        const on = id === active
        return (
          <button
            key={id}
            type="button"
            className="tab"
            data-highlighted={(position === null ? on : Math.round(position) === index) || undefined}
            aria-current={on ? 'page' : undefined}
            onClick={() => onChange(id)}
          >
            <Icon size={22} strokeWidth={on ? 2.2 : 1.75} />
            {dots?.[id] && <span className="tab-dot" aria-hidden="true" />}
            <span className="tab-label">{label}</span>
            {dots?.[id] && <span className="sr-only">, new</span>}
          </button>
        )
      })}
    </nav>
  )
}
