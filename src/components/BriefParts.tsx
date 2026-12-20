import { useLayoutEffect, useRef, useState } from 'react'
import type { BriefLink, Decision, Summary } from '../data/types'
import type { Brief } from '../lib/useSummaries'
import { clockTime, monthDay } from '../lib/dates'
import { linkAttrs } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { useNow } from '../lib/now'
import { type Cleared, snoozedLabel, snoozeOptions } from '../lib/briefActions'
import {
  ArrowUpRightIcon,
  CalendarIcon,
  CheckIcon,
  CheckSquareIcon,
  ClockIcon,
  CloseIcon,
  MailIcon,
  PlusIcon,
  SparkIcon,
  TrendIcon,
} from './Icons'
import { TodayDial } from './TodayDial'
import { Linkify } from './Linkify'

export function TodayBrief({ brief, doneCount, cleared, complete, makeTask, snooze, undo, responses }: Brief) {
  const [snoozeId, setSnoozeId] = useState<string | null>(null)
  return (
    <section className="brief" data-clear={brief.length === 0 || undefined} aria-label="Your brief">
      <BriefHead count={brief.length} doneCount={doneCount} notices={responses.notices} />
      {brief.length > 0 && (
        <ul className="brief-list">
          {brief.map((b) =>
            'choices' in b ? (
              <BriefQuestion key={b.id + ':' + b.createdAt} question={b} responses={responses} />
            ) : (
              <li key={b.id}>
                <div className="brief-body">
                  <BriefSource source={b.source} />
                  <span>
                    <Linkify text={b.text} />
                  </span>
                  <BriefInlineActions
                    item={b}
                    snoozing={snoozeId === b.id}
                    onSnoozing={(open) => setSnoozeId(open ? b.id : null)}
                    onTask={() => {
                      setSnoozeId(null)
                      makeTask(b.id)
                    }}
                    onSnooze={(until) => {
                      setSnoozeId(null)
                      snooze(b.id, until)
                    }}
                  />
                </div>
                <BriefCheck text={b.text} onDone={() => complete(b.id)} />
              </li>
            ),
          )}
        </ul>
      )}
      <BriefUndo cleared={cleared} onUndo={undo} />
    </section>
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
          <h2>Your brief</h2>
          <div className="brief-count" aria-live="polite">
            {count === 0 ? (
              <>
                <CheckIcon size={16} /> All clear
              </>
            ) : (
              <>
                <i />
                {count} {count === 1 ? 'thing needs' : 'things need'} you
              </>
            )}
            {doneCount > 0 && <span>· {doneCount} done</span>}
          </div>
        </div>
        <TodayDial open={count} done={doneCount} />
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

function BriefSource({ source }: { source: string }) {
  const Icon = /^calendar/i.test(source)
    ? CalendarIcon
    : /^inbox/i.test(source)
      ? MailIcon
      : /^spending/i.test(source)
        ? TrendIcon
        : /^tasks/i.test(source)
          ? CheckSquareIcon
          : SparkIcon
  return (
    <span className="brief-source">
      <Icon size={14} />
      {source}
    </span>
  )
}

function BriefQuestion({ question, responses }: { question: Decision; responses: Brief['responses'] }) {
  const { respond, pendingFor, readOnly } = responses
  const pending = pendingFor(question),
    disabled = !!pending || readOnly,
    deadline = new Date(question.expiresAt)
  return (
    <li>
      <article className="brief-body brief-question" aria-label={question.text}>
        <BriefSource source={question.source} />
        <span>{question.text}</span>
        <time dateTime={question.expiresAt}>
          <ClockIcon size={14} /> By {monthDay(deadline)} at {clockTime(deadline)}
        </time>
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
        <BriefLinks links={question.links} />
        <div className="brief-actions">
          <button
            type="button"
            className="brief-pill"
            disabled={disabled}
            onClick={() => respond(question, { action: 'dismiss' })}
          >
            <CloseIcon size={14} /> Dismiss
          </button>
          <QuestionSnooze
            deadline={deadline}
            disabled={disabled}
            onSnooze={(snoozedUntil) => respond(question, { action: 'snooze', snoozedUntil })}
          />
        </div>
        {readOnly && <span role="status">Saved copy · Read-only until connected</span>}
        {pending?.saving && (
          <span role="status">
            {{ answer: 'Saving answer…', dismiss: 'Dismissing…', snooze: 'Snoozing…' }[pending.action]}
          </span>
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
        className="brief-pill"
        aria-label="Snooze question"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ClockIcon size={14} /> Snooze
      </button>
      {open && (
        <div className="brief-actions" role="group" aria-label="Snooze until">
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
          <button type="button" className="brief-pill" aria-label="Cancel snooze" disabled={disabled} onClick={close}>
            <CloseIcon size={14} />
          </button>
        </div>
      )}
    </div>
  )
}

function BriefCheck({ text, onDone }: { text: string; onDone: () => void }) {
  return (
    <label className="brief-check">
      <CheckIcon size={16} />
      <input type="checkbox" checked={false} aria-label={`Mark done: ${text}`} onChange={onDone} />
    </label>
  )
}

function BriefLinks({ links }: { links?: BriefLink[] }) {
  if (!links?.length) return null
  return (
    <span className="brief-links">
      {links.map((l) => (
        <a key={`${l.label} ${l.url}`} className="brief-link" {...linkAttrs(l.url, isAppleMobile())}>
          {l.label}
          <ArrowUpRightIcon size={12} />
        </a>
      ))}
    </span>
  )
}

function BriefInlineActions({
  item,
  snoozing,
  onTask,
  onSnoozing,
  onSnooze,
}: {
  item: Summary
  snoozing: boolean
  onTask: () => void
  onSnoozing: (open: boolean) => void
  onSnooze: (until: string) => void
}) {
  const now = useNow()
  if (snoozing) {
    return (
      <div className="brief-actions" role="group" aria-label={`Snooze: ${item.text}`}>
        {snoozeOptions(now).map((o) => (
          <button
            key={o.label}
            type="button"
            className="brief-pill"
            data-choice="snooze"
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
          <CloseIcon size={12} strokeWidth={2.5} />
        </button>
      </div>
    )
  }
  return (
    <div className="brief-actions">
      <BriefLinks links={item.links} />
      <button type="button" className="brief-pill make-task" onClick={onTask}>
        <PlusIcon size={15} /> Make task
      </button>
      <button type="button" className="brief-pill" onClick={() => onSnoozing(true)}>
        <ClockIcon size={14} /> Snooze
      </button>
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
