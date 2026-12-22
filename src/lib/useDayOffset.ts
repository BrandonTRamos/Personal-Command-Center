import { useState } from 'react'
import { dayDiff, fromISODate } from './dates'
import { useResumeCount } from './resume'

/**
 * How many days from today the Today screen is showing (negative for past days). Starts at
 * `initialDay` (`YYYY-MM-DD`) or today, and goes back to today whenever the app is reopened or returns from the background.
 */
export function useDayOffset(initialDay?: string): [number, (offset: number) => void] {
  const resume = useResumeCount()
  const [state, setState] = useState(() => ({
    offset: initialDay ? dayDiff(new Date(), fromISODate(initialDay)) : 0,
    resume,
  }))
  const offset = state.resume === resume ? state.offset : 0
  return [offset, (next) => setState({ offset: next, resume })]
}
