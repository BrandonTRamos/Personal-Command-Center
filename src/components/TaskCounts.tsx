/** "11 open · 2 late · 2 waiting" under the Tasks title. */
export function TaskCounts({ open, late, waiting }: { open: number; late: number; waiting: number }) {
  return (
    <>
      {open} open
      {late > 0 && (
        <>
          {' · '}
          <strong className="late-count">{late} late</strong>
        </>
      )}
      {waiting > 0 && ` · ${waiting} waiting`}
    </>
  )
}

/** The dot on Waiting when someone is due a follow-up, read out with how many. */
export function FollowUpDot({ count }: { count: number }) {
  if (!count) return null
  return (
    <>
      <span className="new-dot" aria-hidden="true" />
      <span className="sr-only">, {count} to follow up</span>
    </>
  )
}
