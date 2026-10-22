import { TABS, type Tab } from './tabs'

export type { Tab }

type Props = {
  active: Tab
  onChange: (tab: Tab) => void
  /** Tabs with something new, marked with a dot (e.g. unread briefings). */
  dots?: Partial<Record<Tab, boolean>>
}

export function TabBar({ active, onChange, dots = {} }: Props) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(({ id, label, Icon }) => {
        const on = id === active
        return (
          <button
            key={id}
            type="button"
            className="tab"
            aria-current={on ? 'page' : undefined}
            onClick={() => onChange(id)}
          >
            <span className="tab-icon">
              <Icon size={22} strokeWidth={on ? 2 : 1.8} />
              {dots[id] && <span className="tab-dot" aria-hidden="true" />}
            </span>
            <span>{label}</span>
            {dots[id] && <span className="sr-only">, new</span>}
          </button>
        )
      })}
    </nav>
  )
}
