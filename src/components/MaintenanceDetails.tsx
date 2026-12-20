import { useId, useRef, useState, type ReactNode, type SubmitEvent } from 'react'
import { createPortal } from 'react-dom'
import type { HomeFact, Task, Vendor, Waiting } from '../data/types'
import { factsForArea } from '../lib/homeFacts'
import { toISODate } from '../lib/dates'
import { firstOnOrAfter } from '../lib/repeat'
import { emailHref, phoneHref, sortVendors } from '../lib/vendors'
import {
  MAINTENANCE_WHO,
  maintenanceDate,
  maintenanceHistoryOnly,
  maintenanceInterval,
  maintenanceSchedule,
  maintenanceStatus,
  maintenanceStatusLabel,
  maintenanceSuccessor,
  maintenanceWhoChoice,
  usualVendorOf,
  type MaintenanceGroup,
  type PostponeBy,
} from '../lib/maintenance'
import { useNow } from '../lib/now'
import type { TaskApi } from '../lib/useTasks'
import { CheckIcon, CloseIcon, MailIcon, PhoneIcon } from './Icons'
import { MaintenancePostpone } from './MaintenancePostpone'
import { MaintenanceBooking } from './MaintenanceBooking'
import { MaintenanceTags, type TagDraft } from './MaintenanceTags'
import { MaintenanceWaiting } from './MaintenanceWaiting'
import { isWaiting, waitingLabel } from '../lib/waiting'
import { ConfirmDeleteSheet } from './ConfirmDeleteSheet'
import { appointmentLabel, bookingSavedMessage, isBooked, rebookWarning, type BookingChange } from '../lib/booking'
import { ServiceDetailsFields } from './ServiceDetailsFields'
import {
  defaultServiceWho,
  serviceByLabel,
  serviceCostLabel,
  serviceForm,
  serviceFormDetails,
  serviceSummary,
  type ServiceForm,
} from '../lib/serviceDetails'

export type MaintenanceDetailsProps = {
  task: Task
  group: MaintenanceGroup
  api: TaskApi
  /** Every Home fact; the ones filed under this Job's area are listed. */
  homeFacts?: HomeFact[]
  /** Every Vendor: the usual Vendor picker lists them, and the Job's usual one is shown with its number. */
  vendors?: Vendor[]
  agenda?: boolean
  onClose?: () => void
  onComplete?: (task: Task) => void
  onCurrent?: (id: string) => void
}

export function MaintenanceDetails({
  task,
  group,
  api,
  // oxlint-disable-next-line react/no-object-type-as-default-prop -- to review: preserve the maintenance fallback facts array
  homeFacts = [],
  // oxlint-disable-next-line react/no-object-type-as-default-prop -- to review: preserve the maintenance fallback vendors array
  vendors = [],
  agenda = false,
  onClose,
  onComplete,
  onCurrent,
}: MaintenanceDetailsProps) {
  const fieldId = useId()
  const schedulePanel = useRef<HTMLDetailsElement>(null)
  const showSchedule = () => {
    const panel = schedulePanel.current
    if (!panel) return
    panel.open = true
    panel.querySelector('summary')?.focus()
    panel.scrollIntoView({ block: 'start' })
  }
  const now = useNow()
  const today = toISODate(now)
  const [title, setTitle] = useState(task.title)
  const [description, setDescription] = useState(task.description ?? '')
  const [notes, setNotes] = useState(task.notes ?? '')
  const [due, setDue] = useState(task.due ?? '')
  const [lastDone, setLastDone] = useState('')
  const [interval, setInterval] = useState(() => String(maintenanceInterval(task) ?? ''))
  const [anchor, setAnchor] = useState(() =>
    task.repeat && ['Spring', 'Fall'].includes(task.maintenanceFrequency ?? '')
      ? (firstOnOrAfter(task.repeat, today) ?? '')
      : '',
  )
  const [completedOn, setCompletedOn] = useState(today)
  // Null while a mixed imported label ("DIY or Pro") is unpicked: saving then leaves it as it is.
  const [who, setWho] = useState(() => maintenanceWhoChoice(task.maintenanceWho))
  // Leave tags out of unrelated saves, including while newer data is arriving.
  const [tagDraft, setTagDraft] = useState<TagDraft>()
  // The usual Vendor picked in the form; undefined until changed, so a list still loading never clears the link.
  const [vendorChoice, setVendorChoice] = useState<string>()
  const usualVendor = usualVendorOf(group, vendors)
  // Service details: on an open occurrence, what Mark done records (who did it follows the DIY / Pro and usual Vendor
  // picked above until it's changed, and waits for a Vendor list still loading); on a completed entry, its saved ones.
  const [serviceDraft, setServiceDraft] = useState<ServiceForm | null>(null)
  const savedService = task.done
    ? serviceForm(task, vendors)
    : serviceForm(
        task,
        vendors,
        defaultServiceWho(
          { ...task, maintenanceWho: who ?? task.maintenanceWho, usualVendorId: vendorChoice ?? task.usualVendorId },
          vendors,
        ),
      )
  const service = serviceDraft ?? savedService
  let serviceDetails: ReturnType<typeof serviceFormDetails> | undefined
  let serviceProblem = ''
  try {
    serviceDetails = serviceFormDetails(service, task.done ? savedService : undefined)
  } catch (error) {
    serviceProblem = (error as Error).message
  }
  const [busy, setBusy] = useState(false)
  const areaFacts = factsForArea(homeFacts, task.maintenanceArea)
  const [message, setMessage] = useState('')
  const seasonal = ['Spring', 'Fall'].includes(task.maintenanceFrequency ?? '')
  const input = {
    title,
    description,
    notes,
    due: due || null,
    lastDone: lastDone || null,
    interval: interval ? Number(interval) : seasonal ? undefined : null,
    anchor: anchor || null,
    ...(who ? { who } : {}),
    ...(tagDraft ? { tags: [...tagDraft.tags, tagDraft.text] } : {}),
    ...(vendorChoice !== undefined && vendorChoice !== (task.usualVendorId ?? '')
      ? { usualVendorId: vendorChoice || null }
      : {}),
  }
  let schedule: ReturnType<typeof maintenanceSchedule> | undefined
  let validation = ''
  try {
    schedule = maintenanceSchedule(task, input, today)
  } catch (error) {
    validation = (error as Error).message
  }
  const nextAfterDone = schedule ? maintenanceSuccessor({ ...task, ...schedule }, completedOn).due : null
  const initialLastDone = group.history[0]?.doneAt
  const successor = api.tasks.find((t) => t.repeatOf === task.id && !t.done)
  const canUndo = !successor || successor.updatedAt === successor.createdAt
  const historyOnly = maintenanceHistoryOnly(task)
  const status = maintenanceStatus(group, today)
  const isCurrent = !task.done && !group.archived && group.current?.id === task.id
  const statusLabel = isCurrent ? maintenanceStatusLabel(status) : ''
  // A Booked occurrence's date is the appointment: moving it any other way clears the booking, so ask first.
  const [confirming, setConfirming] = useState<{ action: string; run: () => void; cancel?: () => void } | null>(null)
  const booked = isBooked(task)
  const movesBooking = booked && !!schedule && schedule.due !== task.due
  const unlessBooked = (moves: boolean, action: string, run: () => void) =>
    moves ? setConfirming({ action, run }) : run()

  const save = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (validation || !title.trim()) return
    unlessBooked(movesBooking, 'Save', () => void saveNow())
  }
  const saveNow = async () => {
    setBusy(true)
    setMessage('')
    const ok = await api.maintenance.save(task.id, input)
    setBusy(false)
    if (ok) {
      setDue(schedule?.due ?? '')
      setLastDone('')
      setMessage('Saved.')
      onClose?.()
    } else setMessage('Could not save. Check the error message and try again.')
  }

  const complete = () => {
    if (validation || serviceProblem || !title.trim()) return
    unlessBooked(movesBooking, 'Mark done', () => void completeNow())
  }
  const completeNow = async () => {
    setBusy(true)
    setMessage('')
    const saved = await api.maintenance.save(task.id, input)
    const ok = saved && (await api.maintenance.complete(task.id, completedOn, serviceDetails))
    setBusy(false)
    if (ok) {
      onComplete?.(task)
      onClose?.()
    } else setMessage('Could not finish recording this work. Check the error message and retry.')
  }

  // Resolves once it's postponed (true), or failed or the booking question was cancelled (false), so the date picker
  // stays open until then.
  const postpone = (by: PostponeBy, newDue: string) =>
    new Promise<boolean>((resolve) => {
      const run = () => void postponeNow(by, newDue).then(resolve)
      if (booked) setConfirming({ action: 'Postpone', run, cancel: () => resolve(false) })
      else run()
    })
  const postponeNow = async (by: PostponeBy, newDue: string) => {
    setBusy(true)
    setMessage('')
    const ok = await api.maintenance.postpone(task.id, by)
    setBusy(false)
    if (ok) {
      setDue(newDue)
      setMessage(`Postponed to ${maintenanceDate(newDue)}.`)
    } else setMessage('Could not postpone. Check the error message and try again.')
    return ok
  }

  const book = async (change: BookingChange) => {
    setBusy(true)
    setMessage('')
    const ok = await api.maintenance.book(task.id, change)
    setBusy(false)
    if (!ok) {
      setMessage('Could not save the booking. Check the error message and try again.')
      return
    }
    if (change.state === 'booked') setDue(change.date)
    setMessage(bookingSavedMessage(change, today))
  }

  const wait = async (waiting: Waiting | null) => {
    setBusy(true)
    setMessage('')
    const ok = await api.maintenance.wait(task.id, waiting)
    setBusy(false)
    setMessage(
      !ok
        ? 'Could not save the waiting. Check the error message and try again.'
        : waiting
          ? 'Moved to Waiting.'
          : 'Back to open.',
    )
  }

  const saveService = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!serviceDetails) return
    setBusy(true)
    setMessage('')
    const ok = await api.maintenance.recordService(task.id, serviceDetails)
    setBusy(false)
    if (ok) {
      setServiceDraft(null)
      setMessage('Service details saved.')
    } else setMessage('Could not save the service details. Check the error message and try again.')
  }

  const archive = async () => {
    setBusy(true)
    const ok = await api.maintenance.archive(task.id, !group.archived)
    setBusy(false)
    if (ok) onClose?.()
    else setMessage('Could not change archive state. Try again.')
  }

  const scheduleFields = !task.done && (
    <>
      <div className="field-label">
        Who usually does it
        <div className="segmented maintenance-who" role="group" aria-label="DIY or Pro">
          {MAINTENANCE_WHO.map((choice) => (
            <button key={choice} type="button" aria-pressed={who === choice} onClick={() => setWho(choice)}>
              {choice}
            </button>
          ))}
        </div>
      </div>
      {!who && task.maintenanceWho && (
        <p className="maintenance-help">Imported as “{task.maintenanceWho}”. Pick DIY or Pro to change it.</p>
      )}
      <MaintenanceTags
        tasks={api.tasks}
        draft={tagDraft ?? { tags: task.maintenanceTags ?? [], text: '' }}
        onChange={setTagDraft}
      />
      <label className="field-label" htmlFor={`${fieldId}-vendor`}>
        Usual vendor
        <select
          id={`${fieldId}-vendor`}
          className="field"
          value={vendorChoice ?? usualVendor?.id ?? ''}
          onChange={(e) => setVendorChoice(e.target.value)}
        >
          <option value="">None</option>
          {sortVendors(vendors).map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}
            </option>
          ))}
        </select>
        {!vendors.length && (
          <span className="maintenance-help">Add the companies you hire under Home, then pick one here.</span>
        )}
      </label>
      <label className="field-label" htmlFor={`${fieldId}-due`}>
        Next due
        <input
          id={`${fieldId}-due`}
          className="field"
          type="date"
          value={due}
          onChange={(e) => setDue(e.target.value)}
        />
        {movesBooking && (
          <span className="maintenance-validation" role="alert">
            Booked for {appointmentLabel(task, today)}. A new date clears the booking and its time.
          </span>
        )}
      </label>
      {!group.history.length && (
        <label className="field-label">
          Last done (optional)
          <input
            className="field"
            type="date"
            max={today}
            value={lastDone}
            onChange={(e) => setLastDone(e.target.value)}
          />
          <span className="maintenance-help">
            Use a real date. Leave Next due blank to calculate it from this completion.
          </span>
        </label>
      )}
      {seasonal ? (
        <label className="field-label">
          Annual {task.maintenanceFrequency?.toLowerCase()} anchor
          <input className="field" type="date" value={anchor} onChange={(e) => setAnchor(e.target.value)} />
          <span className="maintenance-help">
            {task.maintenanceFrequency === 'Spring' ? 'March–May' : 'September–November'}. Deferring this job keeps its
            annual month and day.
          </span>
        </label>
      ) : (
        <label className="field-label">
          Repeat every
          <div className="maintenance-interval">
            <input
              className="field"
              type="number"
              min="1"
              max="999"
              step="1"
              value={interval}
              onChange={(e) => setInterval(e.target.value)}
              aria-label="Repeat interval"
            />
            <span>
              {['Monthly', 'Every 3 months'].includes(task.maintenanceFrequency ?? '')
                ? 'months after completion'
                : 'years after completion'}
            </span>
          </div>
          {!interval && (
            <span className="maintenance-help">Choose an exact interval to enable automatic scheduling.</span>
          )}
        </label>
      )}
      <details className="maintenance-edit">
        <summary>Edit title, instructions & notes</summary>
        <label className="field-label">
          Title
          <input className="field" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label className="field-label">
          Instructions
          <textarea className="field" rows={5} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="field-label">
          Notes
          <textarea className="field" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
      </details>
      {validation && (
        <p className="maintenance-validation" role="alert">
          {validation}
        </p>
      )}
      {schedule?.due && <p className="maintenance-help">Next due: {maintenanceDate(schedule.due)}</p>}
      <button type="submit" className="btn maintenance-save" disabled={busy || !!validation || !title.trim()}>
        {busy ? 'Saving…' : 'Save schedule'}
      </button>
      {task.due && !group.archived && <MaintenancePostpone task={task} disabled={busy} onPostpone={postpone} />}
    </>
  )
  const instructions = (
    <>
      {!agenda && <h3>What to do</h3>}
      <p className="maintenance-instructions">{task.description || 'No instructions recorded.'}</p>
      {task.notes && (
        <>
          <h3>Notes</h3>
          <p className="maintenance-instructions">{task.notes}</p>
        </>
      )}
    </>
  )
  const history = (
    <>
      <h3>Service history</h3>
      {group.history.length ? (
        <ol className="maintenance-history-small">
          {group.history.map((t) => (
            <li key={t.id} data-current={t.id === task.id || undefined}>
              <button type="button" onClick={() => onCurrent?.(t.id)} disabled={!onCurrent || t.id === task.id}>
                <strong>{maintenanceDate(t.doneAt)}</strong>
                <span>
                  {t.title}
                  {t.maintenanceWho && ` · ${t.maintenanceWho}`}
                </span>
                <small>{serviceSummary(t)}</small>
              </button>
            </li>
          ))}
        </ol>
      ) : (
        <p className="maintenance-help">No completions recorded yet.</p>
      )}
      <button type="button" className="btn ghost maintenance-archive" disabled={busy} onClick={archive}>
        {group.archived ? 'Restore item' : 'Archive item'}
      </button>
      <p className="maintenance-help">Archiving stops tracking this job and keeps its history.</p>
    </>
  )
  // Only House folds secondary controls away. Keep the forms mounted so drafts survive toggles.
  const section = (label: string, children: ReactNode) =>
    agenda ? (
      <details className="maintenance-section">
        <summary>{label}</summary>
        {children}
      </details>
    ) : (
      children
    )
  return (
    <section className="maintenance-details">
      <div className="maintenance-detail-kicker">
        <span>{task.maintenanceArea}</span>
        {onClose && (
          <button
            type="button"
            className="icon-btn"
            autoFocus={agenda}
            onClick={onClose}
            aria-label="Close maintenance details"
          >
            <CloseIcon />
          </button>
        )}
      </div>
      <h2>{task.title}</h2>
      <div className="maintenance-tags">
        {task.maintenanceFrequency && <span className="tag">{task.maintenanceFrequency}</span>}
        {task.maintenanceWho && <span className="tag">{task.maintenanceWho}</span>}
        {group.archived && <span className="tag">Archived</span>}
        {statusLabel && (
          <span className="tag maintenance-status" data-status={status.status}>
            {statusLabel}
          </span>
        )}
        {isCurrent && task.bookingState && (
          <span className="tag maintenance-booking-tag" data-booking={task.bookingState}>
            {booked ? `Booked · ${appointmentLabel(task, today)}` : 'To book'}
          </span>
        )}
        {isCurrent && isWaiting(task) && <span className="tag maintenance-waiting-tag">{waitingLabel(task, now)}</span>}
      </div>
      {!!task.maintenanceTags?.length && (
        <div className="job-tags" role="group" aria-label="Saved tags">
          {task.maintenanceTags.map((tag) => (
            <span className="tag" key={tag}>
              {tag}
            </span>
          ))}
        </div>
      )}
      <dl className="maintenance-facts">
        <div>
          <dt>{task.done ? 'Completed' : 'Next due'}</dt>
          <dd>{maintenanceDate(task.done ? task.doneAt : task.due)}</dd>
        </div>
        {task.done ? (
          <>
            <div>
              <dt>Done by</dt>
              <dd>{serviceByLabel(task)}</dd>
            </div>
            <div>
              <dt>Cost</dt>
              <dd>{serviceCostLabel(task)}</dd>
            </div>
          </>
        ) : (
          <div>
            <dt>Last done</dt>
            <dd>{maintenanceDate(initialLastDone)}</dd>
          </div>
        )}
      </dl>
      {task.done && task.serviceNotes && (
        <>
          <h3>Visit notes</h3>
          <p className="maintenance-instructions">{task.serviceNotes}</p>
        </>
      )}
      {!agenda && instructions}
      {usualVendor && (
        <>
          <h3>Usual vendor</h3>
          <div className="maintenance-vendor">
            <strong>{usualVendor.name}</strong>
            {usualVendor.services && <span>{usualVendor.services}</span>}
            {(usualVendor.phone || usualVendor.email) && (
              <div className="house-vendor-contact">
                {usualVendor.phone && (
                  <a href={phoneHref(usualVendor.phone)} aria-label={`Call ${usualVendor.name}, ${usualVendor.phone}`}>
                    <PhoneIcon size={15} />
                    {usualVendor.phone}
                  </a>
                )}
                {usualVendor.email && (
                  <a href={emailHref(usualVendor.email)} aria-label={`Email ${usualVendor.name}, ${usualVendor.email}`}>
                    <MailIcon size={15} />
                    <span>{usualVendor.email}</span>
                  </a>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {areaFacts.length > 0 && (
        <>
          {!agenda && <h3>Home facts</h3>}
          <dl className="maintenance-facts maintenance-home-facts" aria-label="Home facts">
            {areaFacts.map((f) => (
              <div key={f.id}>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
      {agenda && section('What to do', instructions)}
      {task.maintenanceError && (
        <div className="maintenance-notice" role="alert">
          {task.maintenanceError}
          <button
            type="button"
            className="btn"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              await api.maintenance.retry(task.id)
              setBusy(false)
            }}
          >
            Retry next occurrence
          </button>
        </div>
      )}
      {isCurrent &&
        section(
          'Booking & waiting',
          <>
            <MaintenanceBooking
              key={`${task.bookingState}-${task.bookingAt}`}
              task={task}
              vendors={vendors}
              today={today}
              disabled={busy}
              onBook={book}
            />
            <MaintenanceWaiting
              key={`${task.waitingSince}-${task.waitingOn}-${task.followUp}`}
              task={task}
              disabled={busy}
              onWait={wait}
            />
          </>,
        )}
      {agenda && section('History & archive', history)}
      {task.done ? (
        <>
          <p className="maintenance-help">This completion is kept in your service history.</p>
          <div className="maintenance-actions">
            {group.current && (
              <button type="button" className="btn" onClick={() => onCurrent?.(group.current!.id)}>
                Current item
              </button>
            )}
            {!historyOnly && (
              <button
                type="button"
                className="btn ghost"
                disabled={busy || !canUndo}
                onClick={async () => {
                  setBusy(true)
                  const ok = await api.maintenance.undo(task.id)
                  setBusy(false)
                  if (ok) onClose?.()
                }}
              >
                Undo completion
              </button>
            )}
          </div>
          {historyOnly ? (
            <p className="maintenance-help">
              This recorded last-done date is retained history. Use Current item to change the schedule.
            </p>
          ) : (
            !canUndo && (
              <p className="maintenance-help">The next occurrence has changed, so this completion cannot be undone.</p>
            )
          )}
          {group.pending && (
            <button type="button" className="btn" disabled={busy} onClick={() => void api.maintenance.retry(task.id)}>
              Retry next occurrence
            </button>
          )}
          <form className="maintenance-service-edit" onSubmit={saveService} aria-label="Service details">
            <h3>Service details</h3>
            <p className="maintenance-help">
              Who did it, what it cost and notes on the visit. Add or change them any time; the date and the job stay as
              recorded.
            </p>
            <fieldset disabled={busy}>
              <ServiceDetailsFields value={service} onChange={setServiceDraft} vendors={vendors} />
              {serviceProblem && (
                <p className="maintenance-validation" role="alert">
                  {serviceProblem}
                </p>
              )}
              <button
                type="submit"
                className="btn maintenance-save"
                disabled={busy || !serviceDraft || !!serviceProblem}
              >
                {busy ? 'Saving…' : 'Save service details'}
              </button>
            </fieldset>
          </form>
        </>
      ) : (
        <form onSubmit={save}>
          <fieldset disabled={busy || group.archived}>
            {agenda ? (
              <details className="maintenance-section" ref={schedulePanel} open={!task.due}>
                <summary>Schedule & job settings</summary>
                {scheduleFields}
              </details>
            ) : (
              scheduleFields
            )}
            <div className="maintenance-complete">
              {section(
                'Service details',
                <>
                  <label className="field-label">
                    Completed on
                    <input
                      className="field"
                      type="date"
                      max={today}
                      value={completedOn}
                      onChange={(e) => setCompletedOn(e.target.value)}
                    />
                  </label>
                  <ServiceDetailsFields value={service} onChange={setServiceDraft} vendors={vendors} />
                  <p className="maintenance-help">
                    Next after completion: {nextAfterDone ? maintenanceDate(nextAfterDone) : 'Needs scheduling'}
                  </p>
                </>,
              )}
              {serviceProblem && (
                <p className="maintenance-validation" role="alert">
                  {serviceProblem}
                </p>
              )}
              {agenda && validation && (
                <p className="maintenance-validation">Check Schedule & job settings before completing this job.</p>
              )}
              <div className="maintenance-complete-actions">
                {agenda && (
                  <button type="button" className="btn" onClick={showSchedule}>
                    {task.due ? 'Reschedule' : 'Set date'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn maintenance-done"
                  disabled={
                    busy || !!validation || !!serviceProblem || !completedOn || completedOn > today || !title.trim()
                  }
                  onClick={complete}
                >
                  {agenda && <CheckIcon />}Mark done
                </button>
              </div>
            </div>
          </fieldset>
        </form>
      )}
      <p className="maintenance-message" role="status">
        {message}
      </p>
      {!agenda && history}
      {confirming &&
        createPortal(
          <ConfirmDeleteSheet
            title="Clear the booking?"
            confirmLabel={confirming.action}
            message={rebookWarning(task, vendors, today)}
            onConfirm={() => {
              const { run } = confirming
              setConfirming(null)
              run()
            }}
            onClose={() => {
              confirming.cancel?.()
              setConfirming(null)
            }}
          />,
          document.body,
        )}
    </section>
  )
}
