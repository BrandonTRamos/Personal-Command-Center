import { useId, useState, type SubmitEvent } from 'react'
import type { Vendor } from '../data/types'
import { APP_VENDOR_NAMES, checkVendor, VENDOR_EMAIL_MAX, VENDOR_NAME_MAX, VENDOR_NOTES_MAX, VENDOR_PHONE_MAX, VENDOR_SERVICES_MAX, type VendorFields } from '../lib/vendors'
import { useSheet } from '../lib/useSheet'

type Props = {
  /** The Vendor being edited; none for a new one. */
  vendor?: Vendor
  /** Every Vendor, for the duplicate-name check. */
  vendors: Vendor[]
  onSave: (fields: VendorFields) => void
  onClose: () => void
  onDelete?: () => void
}

/** Adds a Vendor, or edits one: name, phone, email, what they do and notes. */
export function VendorSheet({ vendor, vendors, onSave, onClose, onDelete }: Props) {
  const sheetRef = useSheet(onClose)
  const id = useId()
  const [name, setName] = useState(vendor?.name ?? '')
  const [phone, setPhone] = useState(vendor?.phone ?? '')
  const [email, setEmail] = useState(vendor?.email ?? '')
  const [services, setServices] = useState(vendor?.services ?? '')
  const [notes, setNotes] = useState(vendor?.notes ?? '')
  // A missing name is only pointed out once Save is tried; other problems (a duplicate, a bad email) show while typing.
  const [tried, setTried] = useState(false)
  const check = checkVendor({ name, phone, email, services, notes }, { vendors, id: vendor?.id }, APP_VENDOR_NAMES)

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
        className="sheet vendor-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={vendor ? 'Edit vendor' : 'New vendor'}
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        noValidate
      >
        <h2>{vendor ? 'Vendor' : 'New vendor'}</h2>
        <label className="field-label" htmlFor={`${id}-name`}>
          Name
          <input id={`${id}-name`} className="field" placeholder="e.g. Lawn Doctor" autoFocus={!vendor} maxLength={VENDOR_NAME_MAX} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field-label" htmlFor={`${id}-phone`}>
          Phone
          <input id={`${id}-phone`} className="field" type="tel" inputMode="tel" autoComplete="off" placeholder="(555) 123-4567" maxLength={VENDOR_PHONE_MAX} value={phone} onChange={(e) => setPhone(e.target.value)} />
        </label>
        <label className="field-label" htmlFor={`${id}-email`}>
          Email
          <input id={`${id}-email`} className="field" type="email" inputMode="email" autoComplete="off" autoCapitalize="none" placeholder="office@example.com" maxLength={VENDOR_EMAIL_MAX} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field-label" htmlFor={`${id}-services`}>
          What they do
          <input id={`${id}-services`} className="field" placeholder="e.g. Lawn care, aeration" maxLength={VENDOR_SERVICES_MAX} value={services} onChange={(e) => setServices(e.target.value)} />
        </label>
        <label className="field-label" htmlFor={`${id}-notes`}>
          Notes
          <textarea id={`${id}-notes`} className="field" rows={3} placeholder="Who to ask for, how they bill…" maxLength={VENDOR_NOTES_MAX} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {!check.ok && (tried || !!name.trim()) && (
          <p className="field-hint home-fact-error" role="alert">
            {check.error}
          </p>
        )}
        {vendor?.source && <p className="muted-13">Added by {vendor.source}</p>}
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
            {vendor ? 'Save' : 'Add vendor'}
          </button>
        </div>
      </form>
    </div>
  )
}
