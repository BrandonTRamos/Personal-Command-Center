import { useEffect, useRef, useState } from 'react'
import type { Briefing } from '../data/types'
import { featuredBriefing } from './briefings'
import { briefingPreview, previewKey, type BriefingPreview } from './briefingPreview'

/**
 * A deck and read time per briefing, keyed by `previewKey`, worked out from the pages `load` returns. Runs inside
 * `useBriefings`, so previews last while the app is open (not just while Briefings is on screen) and go at sign-out.
 *
 * `load` reads the copy saved on the device and shares one request per page with the background prefetch, so this
 * makes no requests of its own. Pages are asked for one at a time, the hero's first, then newest first, like the
 * prefetch's queue rather than all at once. Only pages without a preview are asked for; one that can't be loaded is
 * tried again with the next list. Briefings no longer listed lose theirs when the next preview comes in (nothing
 * looks them up meanwhile).
 */
export function useBriefingPreviews(
  briefings: Briefing[],
  load: (b: Briefing) => Promise<string>,
): ReadonlyMap<string, BriefingPreview> {
  const [previews, setPreviews] = useState<ReadonlyMap<string, BriefingPreview>>(() => new Map())
  const done = useRef(previews)
  useEffect(() => {
    done.current = previews
  }, [previews])

  useEffect(() => {
    let stopped = false
    const listed = new Set(briefings.map(previewKey))
    const hero = featuredBriefing(briefings)
    const order = hero ? [hero, ...briefings.filter((b) => b !== hero)] : briefings
    void (async () => {
      for (const b of order) {
        const key = previewKey(b)
        if (stopped) return
        if (done.current.has(key)) continue
        const html = await load(b).catch(() => null)
        if (stopped) return
        if (html === null) continue
        const preview = briefingPreview(html, b.title)
        setPreviews((prev) => new Map(keepListed(prev, listed)).set(key, preview))
      }
    })()
    return () => {
      stopped = true
    }
  }, [briefings, load])

  return previews
}

const keepListed = (previews: ReadonlyMap<string, BriefingPreview>, listed: Set<string>) =>
  new Map([...previews].filter(([key]) => listed.has(key)))
