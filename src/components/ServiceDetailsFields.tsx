import { useId } from 'react'
import type { Vendor } from '../data/types'
import type { ServiceForm } from '../lib/serviceDetails'
import { sortVendors } from '../lib/vendors'

/**
 * Who did it, what it cost and notes on the visit: the job sheet's completion form and a History entry share these.
 * Who did it is You, a Vendor from the list, or a typed name for a one-off hire (not added to the list).
 */
export function ServiceDetailsFields({
  value,
  onChange,
  vendors,
}: {
  value: ServiceForm
  onChange: (form: ServiceForm) => void
  vendors: Vendor[]
}) {
  const id = useId()
  const set = (patch: Partial<ServiceForm>) => onChange({ ...value, ...patch })
  const listed = sortVendors(vendors)
  // A Vendor picked before it was removed stays selectable until another choice is made.
  const missing = value.who.startsWith('vendor:') && !vendors.some((v) => `vendor:${v.id}` === value.who)
  return (
    <div className="maintenance-service">
      <label className="field-label" htmlFor={`${id}-who`}>
        Who did it
        <select id={`${id}-who`} className="field" value={value.who} onChange={(e) => set({ who: e.target.value })}>
          <option value="">You</option>
          {listed.map((v) => (
            <option key={v.id} value={`vendor:${v.id}`}>
              {v.name}
            </option>
          ))}
          {missing && <option value={value.who}>Removed vendor</option>}
          <option value="other">Someone else…</option>
        </select>
      </label>
      {value.who === 'other' && (
        <label className="field-label" htmlFor={`${id}-name`}>
          Name
          <input
            id={`${id}-name`}
            className="field"
            value={value.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder="Who did the work"
            autoComplete="off"
          />
        </label>
      )}
      <label className="field-label" htmlFor={`${id}-cost`}>
        Cost
        <input
          id={`${id}-cost`}
          className="field"
          inputMode="decimal"
          value={value.cost}
          onChange={(e) => set({ cost: e.target.value })}
          placeholder="$0.00"
          autoComplete="off"
        />
      </label>
      <label className="field-label" htmlFor={`${id}-notes`}>
        Visit notes
        <textarea
          id={`${id}-notes`}
          className="field"
          rows={3}
          value={value.notes}
          onChange={(e) => set({ notes: e.target.value })}
          placeholder="What was done, parts, the next visit…"
        />
      </label>
    </div>
  )
}
