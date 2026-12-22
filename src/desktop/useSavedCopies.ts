// What the rail counts for Orders and AWS.
import { useEffect, useState } from 'react'
import { onDataSaved, type CachedPart } from '../lib/dataCache'
import { toISODate } from '../lib/dates'
import type { SavedCopies } from '../lib/railCounts'
import { readSavedCopies, useDemoCopies, type PickDemo } from '../lib/savedCopies'

const PARTS: CachedPart[] = ['orders', 'ec2', 'amplifyApps']

const pickDemo: PickDemo<SavedCopies> = (data, now) => data.mockSavedCopies(now)

/** Read again whenever the open Orders or AWS page saves a newer copy, so the rail keeps up with it. */
export function useSavedCopies(now: Date): SavedCopies {
  const [saved, setSaved] = useState(readSavedCopies)
  useEffect(
    () =>
      onDataSaved((part) => {
        if (PARTS.includes(part)) setSaved(readSavedCopies())
      }),
    [],
  )
  return useDemoCopies(toISODate(now), pickDemo) ?? saved
}
