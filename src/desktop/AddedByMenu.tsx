import { useEffect, useRef, useState } from 'react'
import { ChevronDownIcon } from '../components/Icons'

type Props = {
  sources: { name: string; open: number }[]
  hidden: ReadonlySet<string>
  onToggle: (source: string) => void
  onShowAll: () => void
}

/** Filters the desktop task list by who added each task. The button says when some are left out. */
export function AddedByMenu({ sources, hidden, onToggle, onShowAll }: Props) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const shown = sources.filter((source) => !hidden.has(source.name)).length
  const filtered = shown < sources.length

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Only catches Escape and focus leaving the button and checkboxes inside, which are the controls.
    <div
      ref={root}
      className="added-by"
      onKeyDown={(e) => {
        if (e.key !== 'Escape' || !open) return
        e.stopPropagation()
        setOpen(false)
        button.current?.focus()
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false)
      }}
    >
      <button
        ref={button}
        type="button"
        className="pill added-by-button"
        data-filtered={filtered}
        aria-expanded={open}
        aria-controls="added-by-list"
        onClick={() => setOpen(!open)}
      >
        Added by{filtered && `: ${shown} of ${sources.length}`}
        <ChevronDownIcon size={16} />
      </button>
      {open && (
        <div id="added-by-list" className="card added-by-list" role="group" aria-label="Added by">
          {sources.map(({ name, open: count }) => (
            <label key={name} className="check-row">
              <input type="checkbox" checked={!hidden.has(name)} onChange={() => onToggle(name)} />
              {name}
              <span className="count">{count} open</span>
            </label>
          ))}
          {filtered && (
            <button type="button" className="added-by-all" onClick={onShowAll}>
              Show all
            </button>
          )}
        </div>
      )}
    </div>
  )
}
