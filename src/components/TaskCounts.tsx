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
