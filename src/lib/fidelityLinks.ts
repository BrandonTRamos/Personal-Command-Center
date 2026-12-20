// Changing what the review remembered (issue 03): an Account's Fidelity link, shown masked in its sheet and removable,
// and an ignored Fidelity account brought back into the review. Removing either deletes the link record, so the next
// upload asks about that Fidelity account again. No DOM or AWS imports. Spec: .scratch/fidelity-positions-upload/spec.md (Links).
import type { Account, FidelityLink } from '../data/types'
import { maskNumber } from './fidelityFile'
import { accountLabel } from './netWorth'

/** The link that goes to an Account (open or Closed); none for an unlinked one. An ignored number goes to no Account. */
export const accountLink = (account: Pick<Account, 'id'>, links: FidelityLink[]): FidelityLink | undefined =>
  links.find((l) => !l.ignored && l.accountId === account.id)

/** "Fidelity ••0001": the number is never shown in full. */
export const linkLabel = (link: Pick<FidelityLink, 'id'>): string => `Fidelity ${maskNumber(link.id)}`

/** What Remove link asks first: only the link goes; the Account, its Balances and their "Fidelity file" labels stay. */
export const removeLinkMessage = (link: FidelityLink, account: Pick<Account, 'name'>): string =>
  `The next Fidelity file will ask where ${link.name.trim()} (${linkLabel(link)}) goes. ${account.name.trim()} and its balances stay as they are.`

/** The links once one Fidelity account's (a link or an ignore) is removed. */
export const withoutLink = (links: FidelityLink[], number: string): FidelityLink[] =>
  links.filter((l) => l.id !== number)

/** A Fidelity account named in a message: by its Account, else by Fidelity's name for it; never by its number. */
export const fidelityAccountLabel = (
  account: Pick<Account, 'name'> | undefined,
  fidelityName: string | undefined,
): string => accountLabel(account ?? { name: fidelityName ?? 'the account' })

/** What a failed Remove link (or Stop ignoring) couldn't do, for the red message. */
export const removeLinkAction = (link: FidelityLink, account: Pick<Account, 'name'> | undefined): string =>
  link.ignored || !account
    ? `stop ignoring “${fidelityAccountLabel(undefined, link.name)}”`
    : `remove the Fidelity link for “${fidelityAccountLabel(account, link.name)}”`
