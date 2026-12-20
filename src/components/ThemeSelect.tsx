import { setThemePref, THEME_OPTIONS, useThemePref, type ThemePref } from '../lib/theme'

/** Light / Dark / System dropdown. The choice is remembered on this device. */
export function ThemeSelect() {
  const pref = useThemePref()
  return (
    <label className="rail-theme">
      <svg
        width="21"
        height="21"
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      >
        {pref === 'system' && (
          <>
            <circle cx="12" cy="12" r="9" />
            <path fill="currentColor" d="M12 3a9 9 0 0 0 0 18Z" />
          </>
        )}
        {pref === 'light' && (
          <>
            <circle cx="12" cy="12" r="4.6" />
            <path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </>
        )}
        {pref === 'dark' && <path d="M20.7 13.6A9 9 0 0 1 10.4 3.3a9 9 0 1 0 10.3 10.3Z" />}
      </svg>
      <span className="rail-label">Theme · {THEME_OPTIONS.find((o) => o.value === pref)?.label}</span>
      <select aria-label="Theme" value={pref} onChange={(e) => setThemePref(e.target.value as ThemePref)}>
        {THEME_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
