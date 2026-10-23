import { beforeLabel, REMIND_BEFORE_OPTIONS, type Reminder } from '../lib/taskTime'

type Props = {
  /** Prefix for input ids, unique on the page. */
  id: string
  /** `YYYY-MM-DD`, or '' for no date: the time only shows with a date. */
  due: string
  /** "HH:MM", or '' for no time: the reminder only shows with a time. */
  time: string
  onTime: (time: string) => void
  reminder: Reminder
  onReminder: (reminder: Reminder) => void
  labelClassName?: string
}

const encode = (r: Reminder) => (r.kind === 'before' ? `before:${r.minutes}` : r.kind)

/**
 * Optional due time under the due date, and once there's a time, a push reminder: some minutes or hours before, or at
 * a set time that day. The notify function sends it (amplify/functions/notify/plan.ts).
 */
export function DueTimeFields({ id, due, time, onTime, reminder, onReminder, labelClassName = 'field-label' }: Props) {
  if (!due) return null
  // A lead time set elsewhere (e.g. 45 minutes by an agent) is kept as a choice.
  const leads =
    reminder.kind === 'before' && !REMIND_BEFORE_OPTIONS.includes(reminder.minutes)
      ? [...REMIND_BEFORE_OPTIONS, reminder.minutes].sort((a, b) => a - b)
      : REMIND_BEFORE_OPTIONS

  const pick = (value: string) => {
    if (value === 'none') onReminder({ kind: 'none' })
    else if (value === 'at') onReminder({ kind: 'at', time: reminder.kind === 'at' ? reminder.time : '08:00' })
    else onReminder({ kind: 'before', minutes: Number(value.slice('before:'.length)) })
  }

  return (
    <>
      <div className={labelClassName}>
        <label htmlFor={`${id}-time`}>Time</label>
        <div className="qa-due">
          <input
            id={`${id}-time`}
            className="field"
            type="time"
            value={time}
            onChange={(e) => onTime(e.target.value)}
            onClick={(e) => e.currentTarget.showPicker?.()}
          />
          <button type="button" className="btn qa-nodate" aria-pressed={time === ''} onClick={() => onTime('')}>
            No time
          </button>
        </div>
      </div>
      {time && (
        <div className={labelClassName}>
          <label htmlFor={`${id}-remind`}>Reminder</label>
          <div className="qa-due">
            <select
              id={`${id}-remind`}
              className="field"
              value={encode(reminder)}
              onChange={(e) => pick(e.target.value)}
            >
              <option value="none">None</option>
              {leads.map((m) => (
                <option key={m} value={`before:${m}`}>
                  {beforeLabel(m)}
                </option>
              ))}
              <option value="at">At a set time…</option>
            </select>
            {reminder.kind === 'at' && (
              <input
                className="field remind-at"
                type="time"
                aria-label="Reminder time"
                value={reminder.time}
                onChange={(e) => e.target.value && onReminder({ kind: 'at', time: e.target.value })}
                onClick={(e) => e.currentTarget.showPicker?.()}
              />
            )}
          </div>
          {reminder.kind !== 'none' && (
            <span className="field-hint">Sent as a notification to devices with notifications on (Settings).</span>
          )}
        </div>
      )}
    </>
  )
}
