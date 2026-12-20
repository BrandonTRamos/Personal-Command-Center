import { MOBILE_TABS, type MobileTab } from './tabs'

export type { Tab } from './tabs'

type Props = {
  onClickCapture: React.MouseEventHandler<HTMLElement>
  active: MobileTab
  onChange: (tab: MobileTab) => void
  /** Tabs with something new, marked with a dot (e.g. unread briefings). */
  dots?: Partial<Record<MobileTab, boolean>>
}

// oxlint-disable-next-line react/no-object-type-as-default-prop -- to review: preserve the tab indicator fallback object
export function TabBar({ onClickCapture, active, onChange, dots = {} }: Props) {
  return (
    <nav onClickCapture={onClickCapture} className="tabbar" aria-label="Main">
      {MOBILE_TABS.map(({ id, label, Icon }) => {
        const on = id === active
        return (
          <button
            key={id}
            type="button"
            className="tab"
            aria-current={on ? 'page' : undefined}
            onClick={() => onChange(id)}
          >
            <Icon size={22} strokeWidth={on ? 2.2 : 1.75} />
            {dots[id] && <span className="tab-dot" aria-hidden="true" />}
            <span>{label}</span>
            {dots[id] && <span className="sr-only">, new</span>}
          </button>
        )
      })}
    </nav>
  )
}
