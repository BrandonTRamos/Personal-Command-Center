import { TABS, type Tab } from './tabs'

export type { Tab }

export function TabBar({ active, onChange }: { active: Tab; onChange: (tab: Tab) => void }) {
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
            <Icon size={22} strokeWidth={on ? 2 : 1.8} />
            <span>{label}</span>
          </button>
        )
      })}
    </nav>
  )
}
