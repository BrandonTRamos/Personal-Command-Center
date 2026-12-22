import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { BriefLink, Decision, Summary } from '../data/types'
import type { Brief } from '../lib/useSummaries'
import { clockTime, monthDay } from '../lib/dates'
import { linkAttrs } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { useNow } from '../lib/now'
import { briefCount, foldBrief, foldedNote, updateCount, type BriefFold } from '../lib/briefFold'
import { decisionKey } from '../lib/decisionFeedback'
import { type Cleared, snoozedLabel, snoozeOptions } from '../lib/briefActions'
import {
  CalendarIcon,
  CheckIcon,
  CheckSquareIcon,
  ChevronRightIcon,
  CloseIcon,
  MailIcon,
  SparkIcon,
  TrendIcon,
} from './Icons'
import { TodayDial } from './TodayDial'
import { Linkify } from './Linkify'

const itemKey = (item: Summary | Decision) => ('choices' in item ? decisionKey(item) : item.id)

/** With `oneOpen` (the phone) every item that needs Brandon but one is a single row. */
export function TodayBrief({
  brief,
  updates,
  doneCount,
  cleared,
  complete,
  makeTask,
  snooze,
  undo,
  responses,
  oneOpen = false,
}: Brief & { oneOpen?: boolean }) {
  const [snoozeId, setSnoozeId] = useState<string | null>(null)
  const [showUpdates, setShowUpdates] = useState(false)
  const [last, setFold] = useState<BriefFold>({ keys: [] })
  const fold = foldBrief(last, brief.map(itemKey))
  if (fold !== last) setFold(fold)
  const now = useNow()
  const summary = (b: Summary, top: ReactNode, open = true) => (
    <li key={b.id} data-folded={!open || undefined}>
      <div className="brief-body">
        {top}
        {open && (
          <>
            <p className="brief-text">
              <Linkify text={b.text} />
            </p>
            <BriefInlineActions
              item={b}
              snoozing={snoozeId === b.id}
              onSnoozing={(choosing) => setSnoozeId(choosing ? b.id : null)}
              onTask={() => {
                setSnoozeId(null)
                makeTask(b.id)
              }}
              onSnooze={(until) => {
                setSnoozeId(null)
                snooze(b.id, until)
              }}
              onDone={() => complete(b.id)}
            />
          </>
        )}
      </div>
    </li>
  )
  return (
    <section className="brief" data-clear={brief.length === 0 || undefined} aria-label="Your brief">
      <BriefHead count={brief.length} doneCount={doneCount} notices={responses.notices} />
      {brief.length > 0 && (
        <ul className="brief-list">
          {brief.map((b) => {
            const key = itemKey(b)
            const open = !oneOpen || fold.open === key
            const top = oneOpen ? (
              <BriefRow
                item={b}
                open={open}
                note={foldedNote(b, now)}
                onOpen={() => {
                  setSnoozeId(null)
                  setFold({ ...fold, open: key })
                }}
              />
            ) : (
              <BriefSource item={b} />
            )
            return 'choices' in b ? (
              <BriefQuestion key={key} question={b} responses={responses} top={top} open={open} />
            ) : (
              summary(b, top, open)
            )
          })}
        </ul>
      )}
      {updates.length > 0 && (
        <>
          <button
            type="button"
            className="brief-updates"
            aria-expanded={showUpdates}
            onClick={() => {
              setSnoozeId(null)
              setShowUpdates(!showUpdates)
            }}
          >
            {updateCount(updates.length)}, nothing to do
            <span aria-hidden="true">{showUpdates ? 'Hide' : 'Show'}</span>
          </button>
          {showUpdates && <ul className="brief-list">{updates.map((u) => summary(u, <BriefSource item={u} />))}</ul>}
        </>
      )}
      <BriefUndo cleared={cleared} onUndo={undo} />
    </section>
  )
}

/** One button for both states, so it keeps keyboard focus as its item opens. */
function BriefRow({
  item,
  open,
  note,
  onOpen,
}: {
  item: Summary | Decision
  open: boolean
  note: string
  onOpen: () => void
}) {
  return (
    <button
      type="button"
      className="brief-row"
      aria-expanded={open}
      // One item is always open, so the open row can't be closed by itself.
      aria-disabled={open || undefined}
      aria-label={[`${item.source}: ${item.text}`, note].filter(Boolean).join(', ')}
      onClick={(e) => {
        if (open) return
        const row = e.currentTarget.closest('li')!
        flushSync(onOpen)
        // Closing a taller item above can pull this one off the screen.
        row.scrollIntoView({ block: 'nearest' })
      }}
    >
      {open ? (
        <BriefSource item={item} />
      ) : (
        <>
          <SourceIcon source={item.source} size={18} />
          <span className="brief-row-text">{item.text}</span>
          {note && <span className="brief-row-note">{note}</span>}
          <ChevronRightIcon size={16} />
        </>
      )}
    </button>
  )
}

function BriefHead({
  count,
  doneCount,
  notices,
}: {
  count: number
  doneCount: number
  notices: Brief['responses']['notices']
}) {
  const feedback = useRef<HTMLDivElement>(null)
  const newest = notices[0]
  useLayoutEffect(() => {
    feedback.current!.scrollTop = 0
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- newest resets the feedback list to the top when a notice arrives without interrupting scroll on unrelated renders
  }, [newest])
  useLayoutEffect(() => {
    const panel = feedback.current!,
      screen = panel.closest<HTMLElement>('.screen, .dt-main')!
    const observer = new ResizeObserver(() => {
      screen.style.setProperty('--feedback-height', panel.offsetHeight + 'px')
    })
    observer.observe(panel)
    return () => {
      observer.disconnect()
      screen.style.removeProperty('--feedback-height')
    }
  }, [])
  return (
    <>
      <div className="brief-head">
        <div className="brief-heading">
          <div className="brief-label">Your brief</div>
          <div className="brief-count" aria-live="polite">
            <h2>{briefCount(count)}</h2>
            {count === 0 && <CheckIcon size={24} />}
            {doneCount > 0 && <span className="sr-only">· {doneCount} done</span>}
          </div>
        </div>
        {/* The room the heading leaves. The radar takes its size from it, so it never reaches the words. */}
        <div className="brief-radar">
          <TodayDial open={count} done={doneCount} />
        </div>
      </div>
      <div ref={feedback} className="brief-feedback" data-error-first={newest?.error}>
        <div role="status" aria-atomic="false">
          {notices
            .filter((n) => !n.error)
            .map((n) => (
              <div className="brief-notice" key={n.key}>
                {n.message}
              </div>
            ))}
        </div>
        <div role="alert" aria-atomic="false">
          {notices
            .filter((n) => n.error)
            .map((n) => (
              <div className="brief-notice" key={n.key}>
                {n.message}
              </div>
            ))}
        </div>
      </div>
    </>
  )
}

function SourceIcon({ source, size }: { source: string; size: number }) {
  const Icon = /^calendar/i.test(source)
    ? CalendarIcon
    : /^inbox/i.test(source)
      ? MailIcon
      : /^spending/i.test(source)
        ? TrendIcon
        : /^tasks/i.test(source)
          ? CheckSquareIcon
          : SparkIcon
  return <Icon size={size} />
}

/** Who sent an open item, and when a question's answer is due. */
function BriefSource({ item }: { item: Summary | Decision }) {
  const deadline = 'choices' in item ? new Date(item.expiresAt) : null
  return (
    <span className="brief-source">
      {item.source}
      {deadline && (
        <time dateTime={deadline.toISOString()}>
          , answer by {monthDay(deadline)} at {clockTime(deadline)}
        </time>
      )}
    </span>
  )
}

function BriefQuestion({
  question,
  responses,
  top,
  open,
}: {
  question: Decision
  responses: Brief['responses']
  top: ReactNode
  open: boolean
}) {
  const { respond, pendingFor, readOnly } = responses
  const pending = pendingFor(question),
    disabled = !!pending || readOnly,
    deadline = new Date(question.expiresAt)
  return (
    <li data-folded={!open || undefined}>
      <article className="brief-body brief-question" aria-label={question.text}>
        {top}
        {open && (
          <>
            <p className="brief-text">{question.text}</p>
            <div className="brief-answers" role="group" aria-label="Choices">
              {question.choices.map((choice) => (
                <button
                  key={choice.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => respond(question, { action: 'answer', choiceId: choice.id })}
                >
                  {choice.label}
                </button>
              ))}
            </div>
            <div className="brief-quiet">
              <BriefLinks links={question.links} />
              <button type="button" disabled={disabled} onClick={() => respond(question, { action: 'dismiss' })}>
                Dismiss
              </button>
              <QuestionSnooze
                deadline={deadline}
                disabled={disabled}
                onSnooze={(snoozedUntil) => respond(question, { action: 'snooze', snoozedUntil })}
              />
            </div>
            {readOnly && (
              <span className="brief-status" role="status">
                Saved copy · Read-only until connected
              </span>
            )}
            {pending?.saving && (
              <span className="brief-status" role="status">
                {{ answer: 'Saving answer…', dismiss: 'Dismissing…', snooze: 'Snoozing…' }[pending.action]}
              </span>
            )}
          </>
        )}
      </article>
    </li>
  )
}

function QuestionSnooze({
  deadline,
  disabled,
  onSnooze,
}: {
  deadline: Date
  disabled: boolean
  onSnooze: (until: string) => void
}) {
  const options = snoozeOptions(useNow(), deadline)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  if (!options.length) return null
  const close = () => {
    setOpen(false)
    trigger.current?.focus()
  }

  return (
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Only catches Escape from the buttons inside, which are the controls.
    <div
      className="question-snooze"
      onKeyDown={(e) => {
        if (open && e.key === 'Escape') {
          e.stopPropagation()
          close()
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label="Snooze question"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Snooze
      </button>
      {open && (
        <div className="brief-choices" role="group" aria-label="Snooze until">
          {options.map((o) => (
            <button
              key={o.label}
              type="button"
              className="brief-pill"
              data-choice="snooze"
              disabled={disabled}
              aria-label={o.label}
              onClick={() => onSnooze(o.until.toISOString())}
            >
              {o.shortLabel}
            </button>
          ))}
          <button
            type="button"
            className="brief-pill brief-pill-close"
            aria-label="Cancel snooze"
            disabled={disabled}
            onClick={close}
          >
            <CloseIcon size={16} />
          </button>
        </div>
      )}
    </div>
  )
}

function BriefCheck({ text, onDone }: { text: string; onDone: () => void }) {
  return (
    <label className="brief-check">
      <CheckIcon size={20} />
      {/* Only desktop has room for the word. */}
      <span aria-hidden="true">Done</span>
      <input type="checkbox" checked={false} aria-label={`Mark done: ${text}`} onChange={onDone} />
    </label>
  )
}

function BriefLinks({ links }: { links?: BriefLink[] }) {
  if (!links?.length) return null
  return (
    <>
      {links.map((l) => (
        <a key={`${l.label} ${l.url}`} className="brief-pill" {...linkAttrs(l.url, isAppleMobile())}>
          {l.label}
        </a>
      ))}
    </>
  )
}

/** The first button is the filled one: the agent's own link when there is one, else Make task. */
function BriefInlineActions({
  item,
  snoozing,
  onTask,
  onSnoozing,
  onSnooze,
  onDone,
}: {
  item: Summary
  snoozing: boolean
  onTask: () => void
  onSnoozing: (open: boolean) => void
  onSnooze: (until: string) => void
  onDone: () => void
}) {
  const now = useNow()
  return (
    <div className="brief-actions">
      {snoozing ? (
        <div className="brief-choices" role="group" aria-label={`Snooze: ${item.text}`}>
          {snoozeOptions(now).map((o) => (
            <button
              key={o.label}
              type="button"
              className="brief-pill"
              aria-label={o.label}
              onClick={() => onSnooze(o.until.toISOString())}
            >
              {o.shortLabel}
            </button>
          ))}
          <button
            type="button"
            className="brief-pill brief-pill-close"
            aria-label="Cancel snooze"
            onClick={() => onSnoozing(false)}
          >
            <CloseIcon size={16} />
          </button>
        </div>
      ) : (
        <>
          <BriefLinks links={item.links} />
          <button type="button" className="brief-pill" onClick={onTask}>
            Make task
          </button>
          <button type="button" className="brief-pill" onClick={() => onSnoozing(true)}>
            Snooze
          </button>
        </>
      )}
      <BriefCheck text={item.text} onDone={onDone} />
    </div>
  )
}

function BriefUndo({ cleared, onUndo }: { cleared: Cleared | null; onUndo: () => void }) {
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
