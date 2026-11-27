import { useState } from 'react'
import type { Account, FidelityLink } from '../data/types'
import { linkLabel, removeLinkMessage } from '../lib/fidelityLinks'

type Props = {
  account: Account
  link: FidelityLink
  /** Removes only the link, at once (not with the sheet's Save). */
  onRemove: (link: FidelityLink) => void
}

/**
 * An Account's Fidelity link in its sheet (open or Closed): Fidelity's name and the masked number, and Remove link,
 * which asks first. The Account, its Balances and their "Fidelity file" labels stay; the next upload asks again.
 */
export function FidelityLinkSection({ account, link, onRemove }: Props) {
  const [asking, setAsking] = useState(false)
  return (
    <section className="account-fidelity-link stack-10" aria-label="Fidelity link">
      <h3 className="field-label">Fidelity link</h3>
      <div className="account-fidelity-line">
        <span className="account-fidelity-name">{link.name}</span>
        <span className="muted-13">{linkLabel(link)}</span>
      </div>
      {asking ? (
        <div className="stack-10" role="group" aria-label="Remove the Fidelity link?">
          <p className="field-hint">{removeLinkMessage(link, account)}</p>
          <div className="account-lifecycle-actions">
            <button type="button" className="link-btn" autoFocus onClick={() => setAsking(false)}>
              Keep it
            </button>
            <button type="button" className="btn danger-outline" onClick={() => onRemove(link)}>
              Remove link
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn" onClick={() => setAsking(true)}>
          Remove link…
        </button>
      )}
    </section>
  )
}
