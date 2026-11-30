import { useState, type SubmitEvent } from 'react'
import { checkStartDate } from '../lib/netWorthSettings'
import { useSheet } from '../lib/useSheet'

type Props = {
  /** Currently active start date (`YYYY-MM-DD`), or null when starting from the first Balance. */
  startDate: string | null
  /** Today in the app's timezone, `YYYY-MM-DD`. */
  today: string
  onSave: (startDate: string | null) => void
  onClose: () => void
}

/**
 * Sets or clears the Net worth history start date (shared across devices and MCP `get_net_worth`).
 * Balances recorded earlier still carry forward into the start date and later.
 */
export function NetWorthStartDateSheet({ startDate, today, onSave, onClose }: Props) {
  const sheetRef = useSheet(onClose)
  const [value, setValue] = useState(startDate ?? '')
  const [tried, setTried] = useState(false)

  const check = checkStartDate(value, today)
  const changed = check.ok ? check.startDate !== startDate : true
  const shownError = !check.ok && (tried || value.trim().length > 0) ? check.error : undefined

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTried(true)
    if (!check.ok) return
    if (changed) onSave(check.startDate)
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        ref={sheetRef}
        className="sheet nw-start-date-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="History start date"
        noValidate
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
      >
        <h2>History start date</h2>
        <p className="field-hint">
          Ignore earlier days in your Net worth chart, change line and agent history. Balances recorded earlier still carry forward.
        </p>
        <label className="field-label">
          Start date
          <input className="field" type="date" value={value} max={today} onChange={(e) => setValue(e.target.value)} />
        </label>
        {value ? (
          <button type="button" className="link-btn nw-start-date-clear" onClick={() => setValue('')}>
            Use first balance instead
          </button>
        ) : (
          <p className="field-hint">Leave blank to start from your earliest balance.</p>
        )}
        {shownError && (
          <p className="field-hint account-error" role="alert">
            {shownError}
          </p>
        )}
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!changed || !check.ok}>
            Save
          </button>
        </div>
      </form>
    </div>
  )
}
