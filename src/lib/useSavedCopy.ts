import { useCallback, useEffect, useRef, useState } from 'react'
import { dataSession, readCached, writeCached, type CachedPart } from './dataCache'
import { splashLoaded, type Part } from './splash'

// Only what Today shows holds the launch screen.
const SPLASH_PARTS: CachedPart[] = ['tasks', 'brief', 'events']
const splashPart = (part: CachedPart): Part | null => (SPLASH_PARTS.includes(part) ? (part as Part) : null)

const clearable = <T>(list: T[] | null) => ({
  get list() {
    return list
  },
  clear() {
    list = null
  },
})

/**
 * A live list's saved copy on this device (`dataCache`): `saved.list` is what to show before the live query answers
 * (null when there's none), `accept` says whether to show a list observeQuery sent, and saves it when it's complete.
 *
 * observeQuery sends a list page by page (`isSynced` false) before the complete one. Those partial lists are shown
 * only until there is a complete list to show (saved, or loaded earlier this session, such as before a resume);
 * after that, showing them would briefly drop rows that are still there.
 *
 * `saved` is emptied once a complete list arrives, so a second copy of every list isn't kept while the app is open. Read
 * `saved.list` on the first render only, and pass `saved` itself to closures: one that holds the list keeps it all.
 *
 * `keep` limits what is saved (tasks save only their live window, not older completed tasks loaded on request).
 */
export function useSavedCopy<T>(part: CachedPart, scope?: string, keep?: (list: T[]) => T[]) {
  const [session] = useState(dataSession)
  const [saved] = useState(() => clearable(readCached<T>(part, scope)))
  const complete = useRef(saved.list !== null)

  useEffect(() => {
    const splash = splashPart(part)
    if (saved.list && splash) splashLoaded(splash, true)
  }, [part, saved])

  const accept = useCallback(
    (items: () => T[], isSynced: boolean, listScope?: string): T[] | null => {
      if (!isSynced && complete.current) return null
      const list = items()
      if (isSynced) {
        complete.current = true
        saved.clear()
        writeCached(part, keep ? keep(list) : list, session, listScope)
      }
      return list
    },
    [part, session, keep, saved],
  )

  return { saved, accept }
}
