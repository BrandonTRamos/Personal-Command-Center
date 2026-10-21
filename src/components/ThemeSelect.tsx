import { setThemePref, useThemePref, type ThemePref } from '../lib/theme'

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** Light / Dark / System dropdown. The choice is remembered on this device. */
export function ThemeSelect({ className }: { className?: string }) {
  const pref = useThemePref()
  return (
    <label className={`theme-select ${className ?? ''}`}>
      <span className="theme-select-label">Theme</span>
      <select value={pref} onChange={(e) => setThemePref(e.target.value as ThemePref)}>
        {OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
