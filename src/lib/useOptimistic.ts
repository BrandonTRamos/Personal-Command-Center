import { useCallback, useMemo, useState } from 'react'
import { change, failed, nextSeq, received, saved, synced, view } from './optimistic'

/** What an Amplify data call resolves to. */
type Result = { data?: { updatedAt?: string } | null; errors?: readonly { message: string }[] }

/**
 * A live list that shows the user's changes at once. `receive` takes each list from observeQuery; `write` shows `item`
 * (null: gone) straight away, runs `save`, and goes back to the server's version if it fails. Resolves to whether it saved.
 */
export function useOptimisticList<T extends { id: string; updatedAt?: string }>() {
  const [state, setState] = useState(() => synced<T>())
  const items = useMemo(() => view(state), [state])

  const receive = useCallback((server: T[]) => setState((s) => received(s, server)), [])

  const write = useCallback(async (id: string, item: T | null, save: () => Promise<Result>) => {
    const seq = nextSeq()
    setState((s) => change(s, id, item, seq))
    try {
      const { data, errors } = await save()
      if (errors?.length || (item && !data)) throw new Error(errors?.[0]?.message ?? 'Nothing was saved')
      setState((s) => saved(s, id, seq, data?.updatedAt))
      return true
    } catch (err) {
      console.error('Save failed', err)
      setState((s) => failed(s, id, seq))
      return false
    }
  }, [])

  return { items, receive, write }
}
