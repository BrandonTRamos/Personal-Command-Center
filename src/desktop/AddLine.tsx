import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { AddTaskSheet } from '../components/AddTaskSheet'
import { PlusIcon } from '../components/Icons'
import type { NewTask } from '../data/types'
import { fromISODate, headerDate } from '../lib/dates'
import { useNow } from '../lib/now'
import { keepPlain, parseTaskLine, type Span, type TaskLine } from '../lib/taskLine'
import { timeLabel } from '../lib/taskTime'

type Props = {
  onAdd: (task: NewTask) => void
  categories: string[]
  /** The N shortcut focuses the line through this. */
  inputRef: RefObject<HTMLInputElement | null>
}

const EMPTY: { text: string; plain: Span[] } = { text: '', plain: [] }

function resultLabel({ title, due, dueTime, category }: TaskLine, now: Date) {
  if (!title) return 'Type what needs doing'
  const day = fromISODate(due)
  const date = headerDate(day) + (day.getFullYear() === now.getFullYear() ? '' : `, ${day.getFullYear()}`)
  return [date, dueTime && timeLabel(dueTime), category].filter(Boolean).join(' · ')
}

/** Adds a task from one typed line. It owns what's typed so typing leaves the list alone. */
export function AddLine({ onAdd, categories, inputRef }: Props) {
  const now = useNow()
  const [{ text, plain }, setLine] = useState(EMPTY)
  const [moreOpen, setMoreOpen] = useState(false)
  const wordsRef = useRef<HTMLDivElement>(null)
  const line = useMemo(() => parseTaskLine(text, now, categories, plain), [text, now, categories, plain])
  const { title, due, dueTime, category, parts } = line

  // The highlighted copy is drawn over the input's own text, so it has to scroll with it.
  const followScroll = () => {
    if (wordsRef.current && inputRef.current) wordsRef.current.scrollLeft = inputRef.current.scrollLeft
  }
  useLayoutEffect(followScroll)

  const makePlain = (index: number) =>
    setLine((current) => ({
      ...current,
      plain: [...current.plain, { start: parts[index].start, end: parts[index].end }],
    }))

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const { selectionStart, selectionEnd } = e.currentTarget
    if (e.key !== 'Backspace' || e.metaKey || e.ctrlKey || e.altKey || selectionStart !== selectionEnd) return
    const index = parts.findIndex((part) => part.end === selectionEnd)
    if (index < 0) return
    e.preventDefault()
    makePlain(index)
  }

  const onClick = (e: MouseEvent<HTMLInputElement>) => {
    if (e.currentTarget.selectionStart !== e.currentTarget.selectionEnd) return
    const marks = [...(wordsRef.current?.querySelectorAll('mark') ?? [])]
    const index = marks.findIndex((mark) => {
      const { left, right } = mark.getBoundingClientRect()
      return e.clientX >= left && e.clientX <= right
    })
    if (index >= 0) makePlain(index)
  }

  const clear = () => setLine(EMPTY)

  return (
    <>
      <form
        className="card add-line"
        aria-label="Add a task"
        onSubmit={(e) => {
          e.preventDefault()
          if (!title) return
          onAdd({ title, due, dueTime, category, priority: 'normal' })
          clear()
          inputRef.current?.focus()
        }}
      >
        <PlusIcon size={18} />
        <div className="add-line-field">
          <input
            ref={inputRef}
            type="text"
            aria-label="New task"
            aria-describedby="add-line-help"
            placeholder="Add a task, like “Book dentist tomorrow 3pm #Health”"
            autoComplete="off"
            enterKeyHint="done"
            value={text}
            onChange={(e) => {
              const next = e.target.value
              setLine((current) => ({ text: next, plain: keepPlain(current.plain, current.text, next) }))
            }}
            onKeyDown={onKeyDown}
            onClick={onClick}
            onScroll={followScroll}
          />
          <div ref={wordsRef} className="add-line-words" aria-hidden="true">
            {parts.map((part, i) => (
              <span key={part.kind}>
                {text.slice(parts[i - 1]?.end ?? 0, part.start)}
                <mark>{text.slice(part.start, part.end)}</mark>
              </span>
            ))}
            {text.slice(parts.at(-1)?.end ?? 0)}
          </div>
        </div>
        <span id="add-line-help" className="sr-only">
          Dates, times and #category are recognised. Press Backspace right after one to keep it as words.
        </span>
        <span className="add-line-result" role="status">
          {text.trim() && resultLabel(line, now)}
        </span>
        <button type="button" className="add-line-more" onClick={() => setMoreOpen(true)}>
          More options
        </button>
        <button type="submit" className="pill solid" disabled={!title}>
          Add
        </button>
      </form>
      {moreOpen && (
        <AddTaskSheet
          start={{ title, dueTime, category }}
          due={due}
          categories={categories}
          onAdd={(task) => {
            onAdd(task)
            clear()
          }}
          onClose={() => setMoreOpen(false)}
        />
      )}
    </>
  )
}
