import { useMemo, useState, type SubmitEvent } from 'react'
import type { Task, TaskPatch } from '../data/types'
import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import { findLinks, linkAttrs } from '../lib/links'
import { isAppleMobile } from '../lib/platform'
import { checkRepeat } from '../lib/repeat'
import { draftOf, editForm, followForm, openForm, savedForm, savingForm, type TaskDraft } from '../lib/taskDraft'
import { addedByLabel, skipNext } from '../lib/tasks'
import { Sheet, SaveActions } from './Sheet'
import { CategoryField } from './CategoryField'
import { DueTimeFields } from './DueTimeFields'
import { CloseIcon } from './Icons'
import { PriorityPicker } from './PriorityPicker'
import { RepeatField } from './RepeatField'
import { WaitingFields } from './WaitingSheet'

type Props = {
  task: Task
  /** Resolves to whether it saved. */
  onSave: (id: string, patch: TaskPatch) => Promise<boolean>
  onClose: () => void
  onDelete: () => void
  onSkip: (id: string) => void
  onToggle: (id: string) => void
  categories: string[]
  /** Beside the list rather than over the page. */
  panel?: boolean
}

export function TaskDetailSheet({ task, onSave, onClose, onDelete, onSkip, onToggle, categories, panel }: Props) {
  const now = useNow()
  const today = toISODate(now)
  const latest = useMemo(() => draftOf(task, today), [task, today])
  const [form, setForm] = useState(() => openForm(latest))
  // The list beside the panel can change the task while it's open.
  const followed = followForm(form, latest)
  if (followed !== form) setForm(followed)
  const edit = (change: Partial<TaskDraft>) => setForm((current) => editForm(current, change))
  const { title, notes, due, time, reminder, priority, category, waiting, waitingOn, followUp, repeat } = form.draft
  const anchor = due || today
  const repeatCheck = useMemo(() => checkRepeat(repeat, anchor), [repeat, anchor])
  const skipTo = useMemo(() => !task.done && skipNext(task, today), [task, today])
  const links = findLinks(title, notes, task.note)
  // The panel stays on its task, so what just happened shows in place. A sheet is done with.
  const finish = () => {
    if (!panel) onClose()
  }

  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    const trimmed = title.trim()
    if (!trimmed || !repeatCheck.ok || form.sent) return
    setForm(savingForm)
    const saving = onSave(task.id, {
      title: trimmed,
      due: due || null,
      dueTime: time || null,
      remindBefore: reminder.kind === 'before' ? reminder.minutes : null,
      remindAt: reminder.kind === 'at' ? reminder.time : null,
      description: notes.trim(),
      priority,
      category: category.trim(),
      repeat: repeatCheck.value?.rule ?? null,
      repeatFrom: repeatCheck.value?.from ?? 'due',
      waiting: waiting ? { on: waitingOn, followUp: followUp || null } : null,
    })
    finish()
    const ok = await saving
    setForm((current) => savedForm(current, ok))
  }

  return (
    <Sheet
      label="Task details"
      onClose={onClose}
      className="wide task-sheet"
      onSubmit={(e) => void submit(e)}
      panel={panel}
    >
      <div className="sheet-head">
        <h2>Task</h2>
        <button
          type="button"
          className="btn task-done-btn"
          aria-pressed={task.done}
          onClick={() => {
            onToggle(task.id)
            finish()
          }}
        >
          {task.done ? 'Mark not done' : 'Mark done'}
        </button>
        {panel && (
          <button type="button" className="icon-ghost panel-close" aria-label="Close task details" onClick={onClose}>
            <CloseIcon size={18} />
          </button>
        )}
      </div>
      <div className="muted-13">{addedByLabel(task, now)}</div>
      <label className="field-label">
        Title
        <input className="field" type="text" value={title} onChange={(e) => edit({ title: e.target.value })} />
      </label>
      {!task.done && (
        <div className="field-label">
          Status
          <div className="segmented" role="group" aria-label="Status">
            <button type="button" aria-pressed={!waiting} onClick={() => edit({ waiting: false })}>
              Open
            </button>
            <button type="button" aria-pressed={waiting} onClick={() => edit({ waiting: true })}>
              Waiting on someone
            </button>
          </div>
        </div>
      )}
      {!task.done && waiting && (
        <WaitingFields
          id="task"
          task={task}
          now={now}
          on={waitingOn}
          onOn={(value) => edit({ waitingOn: value })}
          followUp={followUp}
          onFollowUp={(value) => edit({ followUp: value })}
        />
      )}
      <label className="field-label">
        Notes
        <textarea
          className="field"
          rows={4}
          placeholder="Details, links, anything worth remembering"
          value={notes}
          onChange={(e) => edit({ notes: e.target.value })}
        />
      </label>
      <DueTimeFields
        id="task"
        due={due}
        onDue={(value) => edit({ due: value })}
        time={time}
        onTime={(value) => edit({ time: value })}
        reminder={reminder}
        onReminder={(value) => edit({ reminder: value })}
      />
      <RepeatField
        id="task"
        state={repeat}
        onChange={(value) => edit({ repeat: value })}
        anchor={anchor}
        check={repeatCheck}
      />
      {skipTo && (
        <button
          type="button"
          className="link-btn repeat-skip"
          onClick={() => {
            onSkip(task.id)
            finish()
          }}
        >
          Skip this one · next is {weekdayShort(fromISODate(skipTo.due))}, {monthDay(fromISODate(skipTo.due))}
        </button>
      )}
      <div className="field-label">
        Priority
        <PriorityPicker value={priority} onChange={(value) => edit({ priority: value })} />
      </div>
      <CategoryField
        id="task"
        value={category}
        onChange={(value) => edit({ category: value })}
        suggestions={categories}
      />
      {links.length > 0 && (
        <div className="field-label">
          Links
          <div className="link-list">
            {links.map((l) => (
              <a key={l.href} className="inline-link" {...linkAttrs(l.href, isAppleMobile())}>
                {l.text}
              </a>
            ))}
          </div>
        </div>
      )}
      <SaveActions onClose={onClose} onDelete={onDelete} disabled={!title.trim() || !repeatCheck.ok}>
        {{ editing: 'Save', saving: 'Saving…', saved: 'Saved' }[form.status]}
      </SaveActions>
    </Sheet>
  )
}
