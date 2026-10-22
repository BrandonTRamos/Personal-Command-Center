import { fromISODate, monthDay, toISODate, weekdayShort } from '../lib/dates'
import { useNow } from '../lib/now'
import {
  checkRepeat,
  customDefaults,
  PRESET_IDS,
  presetRule,
  ruleLabel,
  ruleToCustom,
  upcoming,
  type CustomRule,
  type Freq,
  type RepeatState,
} from '../lib/repeat'

type Props = {
  /** Prefix for element ids, unique per form. */
  id: string
  state: RepeatState
  onChange: (state: RepeatState) => void
  /** The task's due date, `YYYY-MM-DD` or '' for none (today is used then). */
  due: string
  /** Style of the "Repeat" label, to match the form's other labels. */
  labelClassName?: string
}

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const CODES = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'] as const
const UNIT: Record<Freq, string> = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' }
const POSITIONS: [number, string][] = [
  [1, 'first'],
  [2, 'second'],
  [3, 'third'],
  [4, 'fourth'],
  [5, 'fifth'],
  [-1, 'last'],
  [-2, 'second-to-last'],
]

const shortDate = (iso: string) => {
  const d = fromISODate(iso)
  return `${weekdayShort(d)}, ${monthDay(d)}`
}

const toggled = (list: number[], value: number) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value]

/** Repeat picker for the task sheets: common choices, a custom editor, or a typed rule; with a preview of dates. */
export function RepeatField({ id, state, onChange, due, labelClassName = 'field-label' }: Props) {
  const today = toISODate(useNow())
  const anchor = due || today
  const set = (patch: Partial<RepeatState>) => onChange({ ...state, ...patch })
  // Using the controls again replaces a typed rule.
  const setCustom = (patch: Partial<CustomRule>) => onChange({ ...state, custom: { ...state.custom, ...patch }, typed: '' })
  const c = state.custom
  const check = checkRepeat(state, anchor)

  return (
    <div className="repeat-field">
      <div className={labelClassName}>
        <label htmlFor={`${id}-repeat`}>Repeat</label>
        <select
          id={`${id}-repeat`}
          className="field"
          value={state.choice}
          onChange={(e) => {
            const choice = e.target.value as RepeatState['choice']
            if (choice !== 'custom' || state.choice === 'custom') return set({ choice })
            // Custom starts from whatever was chosen, so "Every week on Thu" can become "…on Thu and Mon".
            const start = state.choice === 'never' ? null : ruleToCustom(presetRule(state.choice, anchor), anchor)
            onChange({ ...state, choice, custom: start ?? customDefaults(anchor), typed: '' })
          }}
        >
          <option value="never">Never</option>
          {PRESET_IDS.map((p) => (
            <option key={p} value={p}>
              {ruleLabel(presetRule(p, anchor))}
            </option>
          ))}
          <option value="custom">Custom…</option>
        </select>
      </div>

      {state.choice === 'custom' && (
        <div className="repeat-custom" data-typed={Boolean(state.typed.trim())}>
          <div className="repeat-row">
            <span>Every</span>
            <input
              className="field repeat-num"
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              aria-label="Interval"
              value={c.interval}
              onChange={(e) => setCustom({ interval: Number(e.target.value) })}
            />
            <select
              className="field repeat-unit"
              aria-label="Unit"
              value={c.freq}
              onChange={(e) => setCustom({ freq: e.target.value as Freq })}
            >
              {(Object.keys(UNIT) as Freq[]).map((f) => (
                <option key={f} value={f}>
                  {UNIT[f]}
                  {c.interval === 1 ? '' : 's'}
                </option>
              ))}
            </select>
          </div>

          {c.freq === 'WEEKLY' && (
            <div className="repeat-chips days" role="group" aria-label="On these days">
              {DAY_LETTERS.map((letter, i) => (
                <button
                  key={DAY_NAMES[i]}
                  type="button"
                  aria-label={DAY_NAMES[i]}
                  aria-pressed={c.weekdays.includes(i)}
                  onClick={() => setCustom({ weekdays: toggled(c.weekdays, i) })}
                >
                  {letter}
                </button>
              ))}
            </div>
          )}

          {c.freq === 'YEARLY' && (
            <div className="repeat-chips months" role="group" aria-label="In these months">
              {MONTHS.map((m, i) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={c.months.includes(i + 1)}
                  onClick={() => setCustom({ months: toggled(c.months, i + 1) })}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          {(c.freq === 'MONTHLY' || c.freq === 'YEARLY') && (
            <div className="stack-6">
              <div className="repeat-row">
                <input
                  type="radio"
                  name={`${id}-month-mode`}
                  aria-label="On days of the month"
                  checked={c.monthMode === 'days'}
                  onChange={() => setCustom({ monthMode: 'days' })}
                />
                <span>On day</span>
                <input
                  className="field repeat-grow"
                  type="text"
                  aria-label="Days of the month"
                  placeholder="1, 15, last"
                  value={c.monthDays}
                  onFocus={() => c.monthMode !== 'days' && setCustom({ monthMode: 'days' })}
                  onChange={(e) => setCustom({ monthDays: e.target.value, monthMode: 'days' })}
                />
              </div>
              <div className="repeat-row">
                <input
                  type="radio"
                  name={`${id}-month-mode`}
                  aria-label="On a weekday position"
                  checked={c.monthMode === 'nth'}
                  onChange={() => setCustom({ monthMode: 'nth' })}
                />
                <span>On the</span>
                <select
                  className="field"
                  aria-label="Which one"
                  value={c.nth}
                  onChange={(e) => setCustom({ nth: Number(e.target.value), monthMode: 'nth' })}
                >
                  {POSITIONS.map(([n, word]) => (
                    <option key={n} value={n}>
                      {word}
                    </option>
                  ))}
                </select>
                <select
                  className="field repeat-grow"
                  aria-label="Day"
                  value={c.nthKind}
                  onChange={(e) => setCustom({ nthKind: e.target.value as CustomRule['nthKind'], monthMode: 'nth' })}
                >
                  {CODES.map((code, i) => (
                    <option key={code} value={code}>
                      {DAY_NAMES[i]}
                    </option>
                  ))}
                  <option value="day">day</option>
                  <option value="weekday">weekday</option>
                  <option value="weekend">weekend day</option>
                </select>
              </div>
            </div>
          )}

          <div className="repeat-row">
            <span>Ends</span>
            <select
              className="field"
              aria-label="Ends"
              value={c.end}
              onChange={(e) => setCustom({ end: e.target.value as CustomRule['end'] })}
            >
              <option value="never">never</option>
              <option value="until">on a date</option>
              <option value="count">after</option>
            </select>
            {c.end === 'until' && (
              <input
                className="field repeat-grow"
                type="date"
                aria-label="End date"
                value={c.until}
                onChange={(e) => setCustom({ until: e.target.value })}
                onClick={(e) => e.currentTarget.showPicker?.()}
              />
            )}
            {c.end === 'count' && (
              <>
                <input
                  className="field repeat-num"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  aria-label="Number of times"
                  value={c.count}
                  onChange={(e) => setCustom({ count: Number(e.target.value) })}
                />
                <span>times</span>
              </>
            )}
          </div>

          <div className="repeat-typed stack-6">
            <label className="field-label">
              Or type it
              <input
                className="field"
                type="text"
                placeholder="every 2 weeks on Monday and Friday"
                autoCapitalize="none"
                value={state.typed}
                onChange={(e) => set({ typed: e.target.value })}
              />
            </label>
            <span className="repeat-hint">Plain English, or a calendar rule like FREQ=MONTHLY;BYDAY=-1FR.</span>
          </div>
        </div>
      )}

      {state.choice !== 'never' && (
        <>
          <div className="segmented" role="group" aria-label="Count from">
            <button type="button" aria-pressed={state.from === 'due'} onClick={() => set({ from: 'due' })}>
              On a schedule
            </button>
            <button type="button" aria-pressed={state.from === 'done'} onClick={() => set({ from: 'done' })}>
              After completing
            </button>
          </div>
          {!check.ok ? (
            <p className="repeat-preview" data-error="true" role="alert">
              {check.error}
            </p>
          ) : check.value ? (
            <p className="repeat-preview">
              <strong>{ruleLabel(check.value.rule, check.value.from)}.</strong>{' '}
              {check.value.from === 'due'
                ? `Upcoming: ${upcoming(check.value.rule, anchor, 3).map(shortDate).join(' · ')}`
                : 'The next one is scheduled when you complete this one.'}
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
