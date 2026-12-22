import { useTabMotion } from '../lib/useTabMotion'
import { useMemo, useState } from 'react'
import type { HomeFact, Task, Vendor } from '../data/types'
import type { TaskApi } from '../lib/useTasks'
import type { HomeFactsApi } from '../lib/useHomeFacts'
import type { VendorsApi } from '../lib/useVendors'
import { emailHref, phoneHref, sortVendors, vendorRemovalMessage } from '../lib/vendors'
import { homeFactGroups, jobAreas } from '../lib/homeFacts'
import { fromISODate, isISODate, monthDay, toISODate } from '../lib/dates'
import { serviceSummary } from '../lib/serviceDetails'
import {
  DUE_SOON_DAYS,
  MAINTENANCE_JOB_COUNT,
  jobsUsingVendor,
  maintenanceGroups,
  maintenanceHistory,
  maintenanceOpenTarget,
  maintenanceOpenTask,
  sectionsForGroups,
  type MaintenanceGroup,
} from '../lib/maintenance'
import { missingJobs } from '../lib/maintenanceSeed'
import { futureAgenda, maintenanceFilterChips, historyMonths, type MaintenanceFilter } from '../lib/houseView'
import { useInView } from '../lib/useInView'
import { useUndoWindow } from '../lib/useJustDone'
import { useNow } from '../lib/now'
import { NavTitle } from '../components/NavTitle'
import { ChevronLeftIcon, ChevronRightIcon, MailIcon, PhoneIcon, PlusIcon } from '../components/Icons'
import { MaintenanceAgenda } from '../components/MaintenanceAgenda'
import { MaintenanceSheet } from '../components/MaintenanceSheet'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { HomeFactSheet } from '../components/HomeFactSheet'
import { VendorSheet } from '../components/VendorSheet'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import './house-orders.css'
import '../house.css'
import { SearchButton } from '../components/SearchButton'

type View = 'maintenance' | 'history' | 'home'
const VIEWS: [View, string][] = [
  ['home', 'Home'],
  ['maintenance', 'Maintenance'],
  ['history', 'History'],
]

type Props = {
  api: TaskApi
  homeFacts: HomeFactsApi
  vendors: VendorsApi
  desktop?: boolean
  /** A Job to open (from a booked push: its id or an occurrence's); `onOpened` is called once it's open. */
  openJobId?: string | null
  onOpened?: () => void
  /** Phone: back to More, where House is reached from. */
  onBack?: () => void
}

export function House({ api, homeFacts, vendors, desktop = false, openJobId, onOpened, onBack }: Props) {
  const now = useNow()
  const today = toISODate(now)
  const groups = useMemo(() => maintenanceGroups(api.tasks), [api.tasks])
  const sections = useMemo(() => sectionsForGroups(groups, today), [groups, today])
  const { soon, later } = useMemo(() => futureAgenda(sections.coming, today), [sections, today])
  const history = useMemo(() => historyMonths(maintenanceHistory(api.tasks)), [api.tasks])
  const [view, setView] = useState<View>('maintenance')
  const { content: motionRef, onClickCapture } = useTabMotion(view)
  const [filter, setFilter] = useState<MaintenanceFilter>('active')
  const [showLater, setShowLater] = useState(false)
  const [showUndated, setShowUndated] = useState(false)
  const [chosenId, setChosenId] = useState<string | null>(null)
  // Opened from a booked push: that Job's details, once it's in the list (it may still be loading), until the next pick.
  const notified = openJobId ? maintenanceOpenTarget(groups, openJobId) : null
  const openId = notified ?? chosenId
  const setOpenId = (id: string | null) => {
    setChosenId(id)
    if (notified) onOpened?.()
  }
  const [busy, setBusy] = useState(false)
  const [importError, setImportError] = useState(false)
  const { value: justDone, remember: setJustDone, forget: forgetJustDone } = useUndoWindow<Task>()
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  // The Home view's fact sheet: 'new' to add one, else the fact being edited; and the fact waiting on Remove's confirmation.
  const [editingFact, setEditingFact] = useState<HomeFact | 'new' | null>(null)
  const [removingFact, setRemovingFact] = useState<HomeFact | null>(null)
  const areas = useMemo(() => jobAreas(api.tasks), [api.tasks])
  const factGroups = useMemo(() => homeFactGroups(homeFacts.facts), [homeFacts.facts])
  // The Vendor sheet ('new' or the Vendor being edited) and the Vendor waiting on Remove's confirmation.
  const [editingVendor, setEditingVendor] = useState<Vendor | 'new' | null>(null)
  const [removingVendor, setRemovingVendor] = useState<Vendor | null>(null)
  const vendorList = useMemo(() => sortVendors(vendors.vendors), [vendors.vendors])
  const vendorJobs = (vendor: Vendor) => jobsUsingVendor(groups, vendor.id)
  const missing = useMemo(() => missingJobs(groups), [groups])
  const archived = groups.filter((g) => g.archived)
  const openTask = api.tasks.find((t) => t.id === openId)
  const selectedGroup = openTask && groups.find((g) => g.id === openTask.maintenanceId)

  const startImport = async () => {
    setBusy(true)
    setImportError(false)
    const ok = await api.maintenance.import()
    setBusy(false)
    setImportError(!ok)
  }
  const openGroup = (group: MaintenanceGroup) => setOpenId(maintenanceOpenTask(group).id)
  const agenda = (label: string, jobs: MaintenanceGroup[]) => (
    <MaintenanceAgenda label={label} jobs={jobs} today={today} now={now} vendors={vendors.vendors} onOpen={openGroup} />
  )
  const list = (label: string, items: MaintenanceGroup[]) =>
    items.length > 0 && (
      <section className="house-group">
        <h2>{label}</h2>
        {agenda(label, items)}
      </section>
    )
  const sectionToggle = (label: string, count: number, expanded: boolean, setExpanded: (value: boolean) => void) => (
    <h2>
      <button type="button" className="house-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {label} <span>{count}</span>
        <ChevronRightIcon size={18} />
      </button>
    </h2>
  )
  const onComplete = (task: Task) => {
    setJustDone(task)
    setOpenId(null)
  }
  const detailProps =
    openTask && selectedGroup
      ? {
          task: openTask,
          group: selectedGroup,
          api,
          homeFacts: homeFacts.facts,
          vendors: vendors.vendors,
          onComplete,
          onCurrent: setOpenId,
        }
      : null

  return (
    <>
      {!desktop && <NavTitle title="House" shown={!titleInView} />}
      <div className={desktop ? 'house house-desktop' : 'screen house'}>
        {!desktop && onBack && (
          <div className="destination-back">
            <button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}>
              <ChevronLeftIcon size={20} />
              More
            </button>
            <SearchButton />
          </div>
        )}
        <header className="house-header destination-header">
          <h1 ref={titleRef}>House</h1>
        </header>
        <div className="house-feed">
          {!groups.length ? (
            <section className="house-import">
              <h2>Give your home a rhythm.</h2>
              <p>
                Your maintenance checklist is ready: {MAINTENANCE_JOB_COUNT} jobs, with instructions and DIY or pro
                guidance.
              </p>
              <p>Import once, then manage dates and keep your service history here.</p>
              <button type="button" className="btn" disabled={busy} onClick={startImport}>
                {busy ? 'Importing…' : `Import ${MAINTENANCE_JOB_COUNT} maintenance items`}
              </button>
              <small>Spring and fall jobs start on April 1 and October 1. Schedule the rest when you’re ready.</small>
            </section>
          ) : (
            <>
              <div
                onClickCapture={onClickCapture}
                className="segmented three house-tabs destination-tabs"
                role="group"
                aria-label="Maintenance view"
              >
                {VIEWS.map(([id, label]) => (
                  <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>
                    {label}
                  </button>
                ))}
              </div>
              {missing > 0 && (
                <div className="house-partial" role="status">
                  <span>
                    {MAINTENANCE_JOB_COUNT - missing} of {MAINTENANCE_JOB_COUNT} imported.
                  </span>
                  <button type="button" className="btn ghost" disabled={busy} onClick={startImport}>
                    {busy ? 'Importing…' : 'Import remaining items'}
                  </button>
                </div>
              )}
              <div ref={motionRef}>
                {view === 'maintenance' && (
                  <>
                    <div className="house-filters" role="group" aria-label="Maintenance filter">
                      {maintenanceFilterChips(groups, sections).map((chip) => (
                        <button
                          key={chip.id}
                          type="button"
                          className="house-filter"
                          aria-pressed={filter === chip.id}
                          onClick={() => setFilter(chip.id)}
                        >
                          {chip.label}
                          {chip.count != null && (
                            <>
                              {' '}
                              <span className="house-filter-count">{chip.count}</span>
                            </>
                          )}
                        </button>
                      ))}
                    </div>
                    {filter === 'active' && (
                      <>
                        {list('Needs attention', [...sections.overdue, ...sections.today])}
                        {list(`Next ${DUE_SOON_DAYS} days`, soon)}
                        {sections.pending.length > 0 && (
                          <section className="house-group">
                            <h2>Next occurrence</h2>
                            {sections.pending.map((group) => {
                              const task = maintenanceOpenTask(group)
                              return (
                                <div key={group.id} className="house-pending">
                                  {agenda('Next occurrence', [group])}
                                  <p>
                                    {task.maintenanceError ?? 'Completion recorded. Waiting for its next occurrence.'}
                                  </p>
                                  <button
                                    type="button"
                                    className="btn"
                                    onClick={() => void api.maintenance.retry(task.id)}
                                  >
                                    Retry next occurrence
                                  </button>
                                </div>
                              )
                            })}
                          </section>
                        )}
                        {later.length > 0 && (
                          <section className="house-group house-fold">
                            {sectionToggle('Later', sections.coming.length - soon.length, showLater, setShowLater)}
                            {showLater &&
                              later.map(([month, jobs]) => (
                                <section className="house-month" key={month}>
                                  <h3>{month}</h3>
                                  {agenda(month, jobs)}
                                </section>
                              ))}
                          </section>
                        )}
                        {sections.needsScheduling.length > 0 && (
                          <section className="house-group house-fold">
                            {sectionToggle('Needs dates', sections.needsScheduling.length, showUndated, setShowUndated)}
                            {showUndated && agenda('Needs dates', sections.needsScheduling)}
                          </section>
                        )}
                        {archived.length === groups.length && (
                          <p className="house-empty">No active jobs. Restore jobs from Archived.</p>
                        )}
                      </>
                    )}
                    {filter === 'needs' &&
                      (list('Needs dates', sections.needsScheduling) || (
                        <p className="house-empty">Every active job has a date.</p>
                      ))}
                    {filter === 'archived' &&
                      (list('Archived jobs', archived) || <p className="house-empty">No archived jobs.</p>)}
                  </>
                )}
                {view === 'history' &&
                  (history.length ? (
                    history.map(([month, entries]) => (
                      <section key={month} className="house-group">
                        <h2>{month}</h2>
                        <div className="house-list">
                          {entries.map((task) => (
                            <button
                              key={task.id}
                              type="button"
                              className="house-row"
                              onClick={() => setOpenId(task.id)}
                            >
                              <span className="house-row-body">
                                <strong>{task.title}</strong>
                                <span>
                                  {[task.maintenanceArea, task.maintenanceWho, serviceSummary(task)]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </span>
                              </span>
                              {task.doneAt && isISODate(task.doneAt) && (
                                <span className="house-date">{monthDay(fromISODate(task.doneAt))}</span>
                              )}
                              <ChevronRightIcon size={16} />
                            </button>
                          ))}
                        </div>
                      </section>
                    ))
                  ) : (
                    <p className="house-empty">No work recorded yet. Mark a job done to start its service history.</p>
                  ))}
                {view === 'home' && (
                  <div className="house-home">
                    <section className="house-group house-profile">
                      <h2>
                        Home profile
                        <button type="button" className="link-btn house-home-add" onClick={() => setEditingFact('new')}>
                          <PlusIcon size={16} />
                          Add fact
                        </button>
                      </h2>
                      {factGroups.length ? (
                        <div className="house-list">
                          {factGroups.map((g) => (
                            <div key={g.area} role="region" aria-label={g.area} className="house-fact-group">
                              {g.facts.map((f) => (
                                <button
                                  key={f.id}
                                  type="button"
                                  className="house-row house-fact"
                                  onClick={() => setEditingFact(f)}
                                >
                                  <span className="house-row-body">
                                    <strong className="house-fact-label">{f.label}</strong>
                                    <span>
                                      {g.area}
                                      {f.source && ` · Added by ${f.source}`}
                                    </span>
                                  </span>
                                  <span className="house-value">{f.value}</span>
                                </button>
                              ))}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="house-empty">
                          {homeFacts.ready
                            ? 'No home facts yet. Add things like the furnace filter size or the water heater’s age.'
                            : 'Loading home facts…'}
                        </p>
                      )}
                    </section>
                    <section className="house-group house-vendors">
                      <h2>
                        Vendors
                        <button
                          type="button"
                          className="link-btn house-home-add"
                          onClick={() => setEditingVendor('new')}
                        >
                          <PlusIcon size={16} />
                          Add vendor
                        </button>
                      </h2>
                      {vendorList.length ? (
                        <div className="house-list" aria-label="Vendors">
                          {vendorList.map((v) => (
                            <div key={v.id} className="house-vendor">
                              <button
                                type="button"
                                className="house-row"
                                aria-label={v.name}
                                onClick={() => setEditingVendor(v)}
                              >
                                <span className="house-row-body">
                                  <strong>{v.name}</strong>
                                  {v.services && <span>{v.services}</span>}
                                  {v.notes && <span className="house-vendor-notes">{v.notes}</span>}
                                  {v.source && <small>Added by {v.source}</small>}
                                </span>
                              </button>
                              {(v.phone || v.email) && (
                                <div className="house-vendor-contact">
                                  {v.phone && (
                                    <a href={phoneHref(v.phone)} aria-label={`Call ${v.name}, ${v.phone}`}>
                                      <PhoneIcon size={18} />
                                    </a>
                                  )}
                                  {v.email && (
                                    <a href={emailHref(v.email)} aria-label={`Email ${v.name}, ${v.email}`}>
                                      <MailIcon size={18} />
                                    </a>
                                  )}
                                </div>
                              )}
                              {vendorJobs(v).length > 0 && (
                                <div className="house-vendor-jobs" role="group" aria-label={`Jobs that use ${v.name}`}>
                                  <span>Usual vendor for</span>
                                  {vendorJobs(v).map((g) => (
                                    <button key={g.id} type="button" onClick={() => openGroup(g)}>
                                      {(g.current ?? g.root).title}
                                      {g.archived && ' · Archived'}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="house-empty">
                          {vendors.ready
                            ? 'No vendors yet. Add the companies you call for lawn care, heating or the chimney.'
                            : 'Loading vendors…'}
                        </p>
                      )}
                    </section>
                  </div>
                )}
              </div>
            </>
          )}
          {importError && (
            <p className="maintenance-validation" role="alert">
              Some items could not be imported. Retry to add missing items; saved work is kept.
            </p>
          )}
          <TaskDoneUndo
            task={justDone}
            onUndo={() => {
              if (justDone)
                void api.maintenance.undo(justDone.id).then((ok) => {
                  if (ok) forgetJustDone()
                })
            }}
          />
        </div>
      </div>
      {editingFact && (
        <HomeFactSheet
          key={editingFact === 'new' ? 'new' : editingFact.id}
          fact={editingFact === 'new' ? undefined : editingFact}
          facts={homeFacts.facts}
          areas={areas}
          onSave={(fields) =>
            editingFact === 'new' ? homeFacts.add(fields) : homeFacts.update(editingFact.id, fields)
          }
          onClose={() => setEditingFact(null)}
          onDelete={
            editingFact === 'new'
              ? undefined
              : () => {
                  setRemovingFact(editingFact)
                  setEditingFact(null)
                }
          }
        />
      )}
      {removingFact && (
        <ConfirmDeleteSheet
          title="Remove this home fact?"
          confirmLabel="Remove"
          message={`“${removingFact.label}” will be removed from ${removingFact.area}.`}
          onConfirm={() => {
            homeFacts.remove(removingFact.id)
            setRemovingFact(null)
          }}
          onClose={() => setRemovingFact(null)}
        />
      )}
      {editingVendor && (
        <VendorSheet
          key={editingVendor === 'new' ? 'new' : editingVendor.id}
          vendor={editingVendor === 'new' ? undefined : editingVendor}
          vendors={vendors.vendors}
          onSave={(fields) =>
            editingVendor === 'new' ? vendors.add(fields) : vendors.update(editingVendor.id, fields)
          }
          onClose={() => setEditingVendor(null)}
          onDelete={
            editingVendor === 'new'
              ? undefined
              : () => {
                  setRemovingVendor(editingVendor)
                  setEditingVendor(null)
                }
          }
        />
      )}
      {removingVendor && (
        <ConfirmDeleteSheet
          title="Remove this vendor?"
          confirmLabel="Remove"
          message={vendorRemovalMessage(removingVendor, vendorJobs(removingVendor).length)}
          onConfirm={() => {
            void api.maintenance.removeVendor(removingVendor.id, vendors.remove)
            setRemovingVendor(null)
          }}
          onClose={() => setRemovingVendor(null)}
        />
      )}
      {detailProps && (
        <MaintenanceSheet agenda key={detailProps.task.id} {...detailProps} onClose={() => setOpenId(null)} />
      )}
    </>
  )
}
