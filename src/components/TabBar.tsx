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
  const gesture = useRef<{
    pointer: number
    x: number
    y: number
    button: HTMLButtonElement
    dragging: boolean
  } | null>(null)
  const [position, setPosition] = useState<number | null>(null)
  const suppressed = useRef<number | null>(null)

  function start(event: PointerEvent<HTMLElement>) {
    if (!event.isPrimary || event.button !== 0 || gesture.current) return
    suppressed.current = null
    const button = event.target instanceof Element && event.target.closest('button')
    if (!button) return
    // Keep ordinary taps on the button, even when the finger moves a few pixels.
    try {
      button.setPointerCapture(event.pointerId)
    } catch {
      // The pointer may already be inactive.
      return
    }
    gesture.current = { pointer: event.pointerId, button, x: event.clientX, y: event.clientY, dragging: false }
  }

  function move(event: PointerEvent<HTMLElement>) {
    const current = gesture.current
    if (!current || current.pointer !== event.pointerId) return
    const dx = Math.abs(event.clientX - current.x)
    if (!current.dragging && (dx < 6 || dx < Math.abs(event.clientY - current.y))) return
    current.dragging = true
    const first = event.currentTarget.querySelector('button')?.getBoundingClientRect()
    if (!first?.width) return
    const offset = (event.clientX - first.left) / first.width - 0.5
    const next = Math.max(0, Math.min(MOBILE_TABS.length - 1, offset))
    setPosition(next)
    return next
  }

  function cancel(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.pointer !== event.pointerId) return
    gesture.current = null
    setPosition(null)
  }

  function release(event: PointerEvent<HTMLElement>) {
    const current = gesture.current
    if (!current || current.pointer !== event.pointerId) return
    const next = current.dragging ? move(event) : undefined
    cancel(event)
    const bounds = current.button.getBoundingClientRect()
    if (
      !current.dragging &&
      event.clientX >= bounds.left &&
      event.clientX <= bounds.right &&
      event.clientY >= bounds.top &&
      event.clientY <= bounds.bottom
    )
      return

    // Capture can retarget a compatibility click to the original button.
    // Some touch gestures emit no click, so suppress only this release's click.
    const stamp = event.timeStamp
    suppressed.current = stamp
    window.setTimeout(() => {
      if (suppressed.current === stamp) suppressed.current = null
    }, 0)
    if (next === undefined) return
    onChange(MOBILE_TABS[Math.round(next)].id)
  }

  const selected = MOBILE_TABS.findIndex(({ id }) => id === active)
  return (
    <nav
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onClickCapture={(event) => {
        if (suppressed.current !== null && event.detail > 0) {
          event.stopPropagation()
          suppressed.current = null
          return
        }
        onClickCapture(event)
      }}
      className="tabbar"
      data-dragging={position !== null || undefined}
      aria-label="Main"
    >
      <TabGlass />
      <span
        aria-hidden="true"
        className="tab-lens"
        style={{ width: `calc((100% - 14px) / ${MOBILE_TABS.length})`, translate: `${(position ?? selected) * 100}%` }}
      />
      {MOBILE_TABS.map(({ id, label, Icon }, index) => {
        const on = id === active
        const highlighted = position === null ? on : Math.round(position) === index
        return (
          <button
            key={id}
            type="button"
            className="tab"
            title={label}
            data-highlighted={highlighted || undefined}
            aria-current={on ? 'page' : undefined}
            onClick={() => onChange(id)}
          >
            <span className="tab-icon">
              <Icon size={27} strokeWidth={1.8} />
              {dots?.[id] && <span className="tab-dot" aria-hidden="true" />}
            </span>
            <span className="sr-only">
              {label}
              {dots?.[id] && ', new'}
            </span>
          </button>
        )
      })}
    </nav>
  )
}
