import { useId, useState, type SubmitEvent } from 'react'
import type { HomeFact } from '../data/types'
import { APP_HOME_FACT_NAMES, checkHomeFact, HOME_FACT_AREA_MAX, HOME_FACT_LABEL_MAX, HOME_FACT_VALUE_MAX, type HomeFactFields } from '../lib/homeFacts'
import { useSheet } from '../lib/useSheet'

type Props = {
  /** The fact being edited; none for a new one. */
  fact?: HomeFact
  /** Every fact, for the duplicate check and area spellings. */
  facts: HomeFact[]
  /** Job areas, suggested and matched by case. */
  areas: string[]
  onSave: (fields: HomeFactFields) => void
  onClose: () => void
  onDelete?: () => void
}

/** Adds a Home fact, or edits one: a label, its value and the Job area it's filed under. */
export function HomeFactSheet({ fact, facts, areas, onSave, onClose, onDelete }: Props) {
  const sheetRef = useSheet(onClose)
  const listId = useId()
  const [label, setLabel] = useState(fact?.label ?? '')
  const [value, setValue] = useState(fact?.value ?? '')
  const [area, setArea] = useState(fact?.area ?? '')
  // Missing fields are only pointed out once Save is tried; other problems (a duplicate) show as soon as all are filled.
  const [tried, setTried] = useState(false)
  const check = checkHomeFact({ label, value, area }, { facts, areas, id: fact?.id }, APP_HOME_FACT_NAMES)
  const filled = !!label.trim() && !!value.trim() && !!area.trim()
  const suggestions = [...new Set([...areas, ...facts.map((f) => f.area)])].sort((a, b) => a.localeCompare(b))

  const submit = (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setTried(true)
    if (!check.ok) return
    onSave(check.fields)
    onClose()
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <form
        ref={sheetRef}
        className="sheet home-fact-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={fact ? 'Edit home fact' : 'New home fact'}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        noValidate
      >
        <h2>{fact ? 'Home fact' : 'New home fact'}</h2>
        <label className="field-label" htmlFor={`${listId}-label`}>
          Label
          <input id={`${listId}-label`} className="field" placeholder="e.g. Furnace filter size" autoFocus={!fact} maxLength={HOME_FACT_LABEL_MAX} value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label className="field-label" htmlFor={`${listId}-value`}>
          Value
          <textarea id={`${listId}-value`} className="field" rows={2} placeholder="e.g. 16×25×1" maxLength={HOME_FACT_VALUE_MAX} value={value} onChange={(e) => setValue(e.target.value)} />
        </label>
        <label className="field-label" htmlFor={`${listId}-area`}>
          Area
          <input id={`${listId}-area`} className="field" list={listId} placeholder="e.g. Heating & cooling" maxLength={HOME_FACT_AREA_MAX} value={area} onChange={(e) => setArea(e.target.value)} />
          <datalist id={listId}>
            {suggestions.map((a) => <option key={a} value={a} />)}
          </datalist>
        </label>
        <p className="field-hint">Shown on the jobs in this area. For yes/no facts, use Yes or No.</p>
        {!check.ok && (tried || filled) && (
          <p className="field-hint home-fact-error" role="alert">
            {check.error}
          </p>
        )}
        {fact?.source && <p className="muted-13">Added by {fact.source}</p>}
        <div className="sheet-actions">
          {onDelete && (
            <button type="button" className="btn danger-outline" onClick={onDelete}>
              Remove
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary">
            {fact ? 'Save' : 'Add fact'}
          </button>
        </div>
      </form>
    </div>
  )
}
