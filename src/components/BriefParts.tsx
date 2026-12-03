import type { BriefLink, Summary } from '../data/types'
import { linkAttrs } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { useNow } from '../lib/now'
import { type Cleared, snoozedLabel, snoozeOptions } from '../lib/briefActions'
import { ArrowUpRightIcon, CheckIcon, CheckSquareIcon, ClockIcon, MoreIcon } from './Icons'
import { Logo } from './Logo'
import { useSheet } from '../lib/useSheet'

/** Header row of the brief card: radar icon, title, and (when all clear) how many items were cleared today. */
export function BriefHead({ count, doneCount }: { count: number; doneCount: number }) {
  const clear = count === 0
  return (
    <div className="brief-head">
      <Logo size={clear ? 26 : 32} className="brief-logo" />
      <h2>
        Your brief ·{' '}
        {clear ? 'all clear' : `${count} ${count === 1 ? 'thing needs' : 'things need'} you`}
      </h2>
      {clear && doneCount > 0 && (
        <span className="brief-done">
          <CheckIcon size={14} strokeWidth={2.5} />
          {doneCount} done
        </span>
      )}
    </div>
  )
}

/** Checkbox that clears a brief item. The item leaves the brief right away; Undo covers misclicks. */
export function BriefCheck({ text, onDone }: { text: string; onDone: () => void }) {
  return (
    <label className="brief-check">
      <input type="checkbox" checked={false} aria-label={`Mark done: ${text}`} onChange={onDone} />
    </label>
  )
}

/** Buttons an agent attached to an item; they open in the browser, or in the app that handles the link. */
export function BriefLinks({ links }: { links?: BriefLink[] }) {
  if (!links?.length) return null
  return (
    <span className="brief-links">
      {links.map((l) => (
        <a
          key={`${l.label} ${l.url}`}
          className="brief-link"
          {...linkAttrs(l.url, isAppleMobile())}
        >
          {l.label}
          <ArrowUpRightIcon size={12} />
        </a>
      ))}
    </span>
  )
}

/** Opens the item's actions (make it a task, snooze). */
export function BriefMore({ text, onOpen }: { text: string; onOpen: () => void }) {
  return (
    <button type="button" className="brief-more" aria-label={`More for: ${text}`} onClick={onOpen}>
      <MoreIcon size={18} />
    </button>
  )
}

type SheetProps = {
  item: Summary
  onTask: () => void
  /** `until` is an ISO time. */
  onSnooze: (until: string) => void
  onClose: () => void
}

/** What can be done with a brief item besides checking it off. */
export function BriefActionSheet({ item, onTask, onSnooze, onClose }: SheetProps) {
  const sheetRef = useSheet(onClose)
  const now = useNow()
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet brief-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Brief item"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="brief-sheet-text">{item.text}</p>
        <button type="button" className="btn brief-choice" onClick={onTask}>
          <CheckSquareIcon size={18} />
          Make it a task
          <span className="brief-choice-hint">due today</span>
        </button>
        <div className="field-label">Snooze</div>
        {snoozeOptions(now).map((o) => (
          <button
            key={o.label}
            type="button"
            className="btn brief-choice"
            onClick={() => onSnooze(o.until.toISOString())}
          >
            <ClockIcon size={18} />
            {o.label}
          </button>
        ))}
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  )
}

/** Shown for a few seconds after an item is taken off the brief. */
export function BriefUndo({ cleared, onUndo }: { cleared: Cleared | null; onUndo: () => void }) {
  const now = useNow()
  if (!cleared) return null
  const text =
    cleared.kind === 'task'
      ? `Moved to Tasks: “${cleared.item.text}”`
      : cleared.kind === 'snooze'
        ? `Snoozed until ${snoozedLabel(cleared.until, now)}: “${cleared.item.text}”`
        : `Cleared “${cleared.item.text}”`
  return (
    <div className="brief-undo" role="status">
      <span>{text}</span>
      <button type="button" onClick={onUndo}>
        Undo
      </button>
    </div>
  )
}
