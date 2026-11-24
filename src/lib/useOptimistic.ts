import { useMemo, useState } from 'react'
import { optimisticWriter, received, synced, view } from './optimistic'
import { reportSaveError } from './saveErrors'

/**
 * A live list that shows the user's changes at once. `receive` takes each list from observeQuery; `write` shows `item`
 * (null: gone) straight away, runs `save`, and if it fails goes back to the server's version and shows a red message
 * "Couldn't {what}". Resolves to whether it saved. Logic: `optimisticWriter` in optimistic.ts.
 */
export function useOptimisticList<T extends { id: string; updatedAt?: string }>(initial: () => T[] = () => []) {
  const [state, setState] = useState(() => synced<T>(initial()))
  const items = useMemo(() => view(state), [state])

  // Both are made once, so they keep the same identity across renders (as useCallback did).
  const [{ receive, write }] = useState(() => ({
    receive: (server: T[]) => setState((s) => received(s, server)),
    write: optimisticWriter<T>(setState, (what, err) => {
      console.error('Save failed', err)
      reportSaveError(what, err)
    }),
  }))

  return { items, receive, write }
}
