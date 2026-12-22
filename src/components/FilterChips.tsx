import type { ReactNode } from 'react'

type Chip<T> = {
  id: T
  label: ReactNode
  on: boolean
  /** High keeps its amber word until it's chosen. */
  tone?: 'high'
}

/** The one strip of filter chips. It scrolls sideways when the chips don't fit. */
export function FilterChips<T extends string>({
  label,
  chips,
  onPick,
  className,
}: {
  label: string
  chips: Chip<T>[]
  /** Also called for the chip that's already on. */
  onPick: (id: T) => void
  className?: string
}) {
  return (
    <div className={className ? `chips ${className}` : 'chips'} role="group" aria-label={label}>
      {chips.map((c) => (
        <button
          key={c.id}
          type="button"
          className="chip"
          data-tone={c.tone}
          aria-pressed={c.on}
          onClick={() => onPick(c.id)}
        >
          {c.label}
        </button>
      ))}
    </div>
  )
}
