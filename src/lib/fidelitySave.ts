// Saving a Fidelity review's writes (`uploadWrites`): what goes first for each row and what a failure skips. The writes
// themselves are passed in (useNetWorth's, or the demo's), so this has no React or AWS imports and is tested on its
// own. Spec: .scratch/fidelity-positions-upload/spec.md (The review, Holdings).
import type { Account } from '../data/types'
import { fidelityAccountLabel } from './fidelityLinks'
import type { UploadWrite } from './fidelityUpload'

/** One write each; each resolves to whether it saved (a failure has shown its own red message, named by `label`). */
export type UploadSaves = {
  addAccount: (account: Account, label: string) => Promise<boolean>
  saveLink: (link: NonNullable<UploadWrite['link']>, label: string) => Promise<boolean>
  saveHoldings: (holdings: NonNullable<UploadWrite['holdings']>, label: string) => Promise<boolean>
  saveBalance: (account: Account, balance: NonNullable<UploadWrite['balance']>) => Promise<boolean>
}

/** How saving went: the Balances there were to record, how many saved, and the rows (by Fidelity account number) where something failed. */
export type UploadOutcome = { planned: number; recorded: number; failed: string[] }

/** A row named for the red message: by its Account, else (Ignore) by Fidelity's name for it; never by its number. */
export const uploadLabel = (write: UploadWrite) => fidelityAccountLabel(write.account, write.link?.link.name)

/**
 * Saves each row in this order: its new Account (when it's new), then its link, then its Holdings, then its Balance,
 * each once the one before has saved. So a failed Account leaves no link, Holdings or Balance behind, a Balance never
 * lands without the choice that put it there, and never without what it's made of. Rows are independent: every row's
 * first write goes out at once, in the review's order, and one row failing doesn't stop the others.
 */
export async function saveUpload(writes: UploadWrite[], saves: UploadSaves): Promise<UploadOutcome> {
  const saveRow = async (write: UploadWrite): Promise<boolean> => {
    const label = uploadLabel(write)
    const { account, link, holdings, balance } = write
    if (write.createAccount && account && !(await saves.addAccount(account, label))) return false
    if (link && !(await saves.saveLink(link, label))) return false
    if (!account || !balance) return true
    if (holdings && !(await saves.saveHoldings(holdings, label))) return false
    return saves.saveBalance(account, balance)
  }
  const results = await Promise.all(writes.map(saveRow))
  const balances = writes.map((w) => !!(w.account && w.balance))
  return {
    planned: balances.filter(Boolean).length,
    recorded: results.filter((ok, i) => ok && balances[i]).length,
    failed: writes.flatMap((w, i) => (results[i] ? [] : [w.number])),
  }
}
