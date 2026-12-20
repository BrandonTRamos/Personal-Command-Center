import { HIDDEN_AMOUNT } from '../lib/hideAmounts'
import type { HoldingLine } from '../lib/holdings'

/** A figure from `holdingLines`: as written, or the dots read out as "Amount hidden". */
function Figure({ text }: { text: string }) {
  if (text !== HIDDEN_AMOUNT) return <>{text}</>
  return (
    <>
      <span aria-hidden="true">{HIDDEN_AMOUNT}</span>
      <span className="sr-only">Amount hidden</span>
    </>
  )
}

type Props = {
  /** "Holdings · Nov 26". */
  heading: string
  /** "Balance updated since", when the Account's latest Balance is newer than these Holdings. */
  note?: string | null
  lines: HoldingLine[]
}

/**
 * A day's Holdings, largest first: name and symbol, value and share of the Account, then quantity and total gain or
 * loss (only with a known cost basis). Used in the Account sheet and in an opened Balance history entry.
 */
export function HoldingsList({ heading, note, lines }: Props) {
  return (
    <section className="holdings" aria-label={heading}>
      <h3 className="field-label">{heading}</h3>
      {note && <p className="field-hint holdings-note">{note}</p>}
      <ul className="holdings-list">
        {lines.map((h, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- Snapshot lines have no unique ID and render only text, with no row state.
          <li key={i} className="holding">
            <span className="holding-text">
              <span className="holding-name">{h.name}</span>
              {(h.symbol || h.quantity || h.gain) && (
                <span className="holding-meta">
                  {h.symbol && <span className="holding-symbol">{h.symbol}</span>}
                  {h.quantity && (
                    <span>
                      <Figure text={h.quantity} /> shares
                    </span>
                  )}
                  {h.gain && (
                    <span className="holding-gain" data-loss={h.gain.loss || undefined}>
                      <Figure text={h.gain.text} />{' '}
                      {h.gain.text === HIDDEN_AMOUNT ? 'gain or loss' : h.gain.loss ? 'loss' : 'gain'}
                    </span>
                  )}
                </span>
              )}
            </span>
            <span className="holding-figures">
              <span className="holding-value">
                <Figure text={h.value} />
              </span>
              {h.share && <span className="holding-share">{h.share}</span>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
