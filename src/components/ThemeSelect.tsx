import { setThemePref, THEME_OPTIONS, useThemePref, type ThemePref } from '../lib/theme'

/** Light / Dark / System dropdown. The choice is remembered on this device. */
export function ThemeSelect({ className }: { className?: string }) {
  const pref = useThemePref()
  return (
    <label className={`theme-select ${className ?? ''}`}>
      <span className="theme-select-label">Theme</span>
      <select value={pref} onChange={(e) => setThemePref(e.target.value as ThemePref)}>
        {THEME_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
