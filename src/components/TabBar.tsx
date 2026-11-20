import { SearchIcon } from './Icons'
import { MOBILE_TABS, type MobileTab } from './tabs'

export type { Tab } from './tabs'

type Props = {
  active: MobileTab
  onChange: (tab: MobileTab) => void
  /** Tabs with something new, marked with a dot (e.g. unread briefings). */
  dots?: Partial<Record<MobileTab, boolean>>
  /** Opens global search from the round button beside the bar (like the search tab in iOS 26). */
  onSearch: () => void
}

export function TabBar({ active, onChange, dots = {}, onSearch }: Props) {
  return (
    <>
      <nav className="tabbar" aria-label="Main">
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
      <button type="button" className="tabbar-search" aria-label="Search" onClick={onSearch}>
        <SearchIcon size={22} />
      </button>
    </>
  )
}
