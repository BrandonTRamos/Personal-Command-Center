import { useCallback, useEffect, useRef, useState } from 'react'
import { dataSession, readCached, writeCached, type CachedPart } from './dataCache'
import { splashLoaded, type Part } from './splash'

// Only what Today shows holds the launch screen.
const SPLASH_PARTS: CachedPart[] = ['tasks', 'brief', 'events']
const splashPart = (part: CachedPart): Part | null => (SPLASH_PARTS.includes(part) ? (part as Part) : null)

/**
 * A live list's saved copy on this device (`dataCache`): `saved` is what to show before the live query answers (null
 * when there's none), `accept` says whether to show a list observeQuery sent, and saves it when it's complete.
 *
 * observeQuery sends a list page by page (`isSynced` false) before the complete one. Those partial lists are shown
 * only until there is a complete list to show (saved, or loaded earlier this session, such as before a resume);
 * after that, showing them would briefly drop rows that are still there.
 *
 * `keep` limits what is saved (tasks save only their live window, not older completed tasks loaded on request).
 */
export function useSavedCopy<T>(part: CachedPart, scope?: string, keep?: (item: T) => boolean) {
  const [session] = useState(dataSession)
  const [saved] = useState(() => readCached<T>(part, scope))
  const complete = useRef(saved !== null)

  useEffect(() => {
    const splash = splashPart(part)
    if (saved && splash) splashLoaded(splash, true)
  }, [part, saved])

  const accept = useCallback(
    (items: () => T[], isSynced: boolean, listScope?: string): T[] | null => {
      if (!isSynced && complete.current) return null
      const list = items()
      if (isSynced) {
        complete.current = true
        writeCached(part, keep ? list.filter(keep) : list, session, listScope)
      }
      return list
    },
    [part, session, keep],
  )

  return { saved, accept }
}
