import { useEffect, useState } from 'react'
import type { Briefing } from '../data/types'
import { briefingPreview, previewKey, type BriefingPreview } from './briefings'

/**
 * A deck and read time per briefing, keyed by `previewKey`, worked out from the pages `load` returns. `load` is the
 * Briefings API's: it reads the copy saved on the device and shares one request per page with the background
 * prefetch, so this makes no requests of its own. A page that hasn't loaded yet, or can't be, has no preview, and is
 * asked for again with the next list.
 */
export function useBriefingPreviews(
  briefings: Briefing[],
  load: (b: Briefing) => Promise<string>,
): ReadonlyMap<string, BriefingPreview> {
  const [previews, setPreviews] = useState<ReadonlyMap<string, BriefingPreview>>(() => new Map())

  useEffect(() => {
    let stopped = false
    for (const b of briefings) {
      const key = previewKey(b)
      load(b).then(
        (html) => {
          if (stopped) return
          setPreviews((prev) => (prev.has(key) ? prev : new Map(prev).set(key, briefingPreview(html, b.title))))
        },
        () => undefined,
      )
    }
    return () => {
      stopped = true
    }
  }, [briefings, load])

  return previews
}
