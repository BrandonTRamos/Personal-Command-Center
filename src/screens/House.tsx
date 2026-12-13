import { useTabMotion } from '../lib/useTabMotion'
import { useMemo, useState } from 'react'
import type { HomeFact, Task, Vendor } from '../data/types'
import type { TaskApi } from '../lib/useTasks'
import type { HomeFactsApi } from '../lib/useHomeFacts'
import type { VendorsApi } from '../lib/useVendors'
import { emailHref, phoneHref, sortVendors, vendorRemovalMessage } from '../lib/vendors'
import { homeFactGroups, jobAreas } from '../lib/homeFacts'
import { monthLong, toISODate } from '../lib/dates'
import { serviceSummary } from '../lib/serviceDetails'
import { MAINTENANCE_JOB_COUNT, jobsUsingVendor, maintenanceDate, maintenanceGroups, maintenanceHistory, maintenanceOpenTarget, maintenanceOpenTask, sectionsForGroups, missingJobs, type MaintenanceGroup } from '../lib/maintenance'
import { checklistFilterChips, houseHero, houseSetupPrompt, houseSummary, rowCallVendor, rowMetaLine, rowStatusPills, seasonalRhythm, type ChecklistFilter } from '../lib/houseView'
import { useInView } from '../lib/useInView'
import { useUndoWindow } from '../lib/useJustDone'
import { useNow } from '../lib/now'
import { NavTitle } from '../components/NavTitle'
import { CalendarIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, MailIcon, PhoneIcon, PlusIcon, SparkIcon, WrenchIcon } from '../components/Icons'
import { MaintenanceSheet } from '../components/MaintenanceSheet'
import { MaintenanceDetails } from '../components/MaintenanceDetails'
import { TaskDoneUndo } from '../components/TaskDoneUndo'
import { HomeFactSheet } from '../components/HomeFactSheet'
import { VendorSheet } from '../components/VendorSheet'
import { ConfirmDeleteSheet } from '../components/ConfirmDeleteSheet'
import './house-orders.css'
import '../house.css'
import landscape from './house-landscape.svg'
import { SearchButton } from '../components/SearchButton'

type View = 'upcoming' | 'checklist' | 'history' | 'home'
const VIEWS: [View, string][] = [['home', 'Home'], ['upcoming', 'Upcoming'], ['checklist', 'Checklist'], ['history', 'History']]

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
  const history = useMemo(() => maintenanceHistory(api.tasks), [api.tasks])
  const [view, setView] = useState<View>('upcoming')
  const { content: motionRef, onClickCapture } = useTabMotion(view)
  const [filter, setFilter] = useState<ChecklistFilter>('active')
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
  const active = groups.filter(g => !g.archived)
  const openTask = api.tasks.find(t => t.id === openId)
  const selected = openTask ?? (desktop ? (sections.overdue[0] ?? sections.today[0] ?? sections.coming[0] ?? sections.needsScheduling[0])?.current : undefined)
  const selectedGroup = selected && groups.find(g => g.id === selected.maintenanceId)

  const startImport = async () => {
    setBusy(true); setImportError(false)
    const ok = await api.maintenance.import()
    setBusy(false); setImportError(!ok)
  }
  const openGroup = (group: MaintenanceGroup) => setOpenId(maintenanceOpenTask(group).id)
  // A job row: the main button opens its details; a sibling Call link (never nested in the button) rings its vendor.
  const row = (group: MaintenanceGroup) => {
    const task = maintenanceOpenTask(group)
    const meta = rowMetaLine(group, vendors.vendors, homeFacts.facts)
    const callVendor = rowCallVendor(group, vendors.vendors)
    return <div key={group.id} className="house-row house-job" data-selected={selected?.id === task.id}>
      <button type="button" className="house-row-main" onClick={() => openGroup(group)}>
        <span className="house-symbol"><WrenchIcon /></span>
        <span className="house-row-body"><strong>{task.title}</strong>
          <span className="house-row-meta">{meta.base}{meta.fact && <> · <em className="house-row-fact">{meta.fact}</em></>}</span>
          <span className="house-pills">{rowStatusPills(group, today, now).map(p => <span key={p.id} className="house-pill" data-tone={p.tone}>{p.icon === 'check' ? <CheckIcon size={11} /> : p.icon === 'spark' ? <SparkIcon size={11} /> : null}{p.label}</span>)}</span>
        </span>
        {!callVendor && <ChevronRightIcon size={17} />}
      </button>
      {callVendor && <a href={phoneHref(callVendor.phone!)} className="house-call-btn" aria-label={`Call ${callVendor.name}, ${callVendor.phone}`}><PhoneIcon size={16} /></a>}
    </div>
  }
  const list = (id: string, label: string, items: MaintenanceGroup[]) => items.length > 0 && <section className="house-group"><h2 data-overdue={id === 'overdue' || undefined}>{label}<span>{items.length}</span></h2><div className="house-list">{items.map(row)}</div></section>
  const rhythm = seasonalRhythm(groups, today)
  const hero = houseHero(groups, sections, today)
  const setupPrompt = houseSetupPrompt(sections)
  const scheduleNext = () => { setView('checklist'); setFilter(sections.needsScheduling.length ? 'needs' : 'active') }
  const checklist = filter === 'archived' ? groups.filter(g => g.archived) : filter === 'needs' ? sections.needsScheduling : active
  const onComplete = (task: Task) => { setJustDone(task); setOpenId(null) }
  const detailProps = selected && selectedGroup ? { task: selected, group: selectedGroup, api, homeFacts: homeFacts.facts, vendors: vendors.vendors, onComplete, onCurrent: setOpenId } : null

  return <>
    {!desktop && <NavTitle title="House" shown={!titleInView} />}
    <div className={desktop ? 'house house-desktop' : 'screen house'}>
      {!desktop && onBack && <div className="destination-back"><button type="button" className="link-btn more-back" aria-label="Back to More" onClick={onBack}><ChevronLeftIcon size={20} />More</button><SearchButton /></div>}
      <header className="house-header destination-header"><div><h1 ref={titleRef}>House</h1><p className="house-sub">{houseSummary(groups, sections)}</p></div><div className="screen-top-actions">{groups.length > 0 && (view === 'home'
        ? <button type="button" className="icon-btn house-add" aria-label="Add home fact" onClick={() => setEditingFact('new')}><PlusIcon size={22} /></button>
        : <button type="button" className="icon-btn house-add" aria-label="Schedule maintenance" onClick={scheduleNext}><PlusIcon size={22} /></button>)}</div></header>
      <div className="house-layout"><div className="house-feed">
        {!groups.length ? <section className="house-import"><h2>Give your home a rhythm.</h2><p>Your maintenance checklist is ready: {MAINTENANCE_JOB_COUNT} jobs, with instructions and DIY or pro guidance.</p><p>Import once, then manage dates and keep your service history here.</p><button type="button" className="btn" disabled={busy} onClick={startImport}>{busy ? 'Importing…' : `Import ${MAINTENANCE_JOB_COUNT} maintenance items`}</button><small>Spring and fall jobs start on April 1 and October 1. Schedule the rest when you’re ready.</small></section> : <>
          <div onClickCapture={onClickCapture} className="segmented house-tabs destination-tabs" role="group" aria-label="Maintenance view">{VIEWS.map(([id, label]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}</div>
          {missing > 0 && <div className="house-partial" role="status"><span>{MAINTENANCE_JOB_COUNT - missing} of {MAINTENANCE_JOB_COUNT} imported.</span><button type="button" className="btn ghost" disabled={busy} onClick={startImport}>{busy ? 'Importing…' : 'Import remaining items'}</button></div>}
          <section className="house-hero" data-clear={hero.clear}>
            <img src={landscape} alt="" />
            <div className="house-month">{monthLong(now)} upkeep</div>
            <h2>{hero.headline}</h2><p>{hero.detail}</p>
            {rhythm && <div className="house-rhythm">
              <div className="house-rhythm-head"><span>{rhythm.label} · {rhythm.done} of {rhythm.total} done</span><b>{rhythm.percent}%</b></div>
              <div className="house-rhythm-track" role="progressbar" aria-label={rhythm.label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={rhythm.percent} aria-valuetext={`${rhythm.done} of ${rhythm.total} done`}><span style={{ width: `${rhythm.percent}%` }} /></div>
            </div>}
            {view === 'upcoming' && setupPrompt && <button type="button" className="house-setup-pill" onClick={scheduleNext}><CalendarIcon size={14} /><span>{setupPrompt} →</span></button>}
          </section>
          <div ref={motionRef}>
            {view === 'upcoming' && <>
              {list('overdue', 'Overdue', sections.overdue)}{list('today', 'Today', sections.today)}{list('coming', 'Coming up', sections.coming)}
              {sections.pending.length > 0 && <section className="house-group"><h2>Next occurrence</h2><div className="house-list">{sections.pending.map(g => <div key={g.id} className="house-pending"><strong>{(g.history[0] ?? g.root).title}</strong><p>{(g.history[0] ?? g.root).maintenanceError ?? 'Completion recorded. Waiting for its next occurrence.'}</p><button type="button" className="btn" onClick={() => void api.maintenance.retry((g.history[0] ?? g.root).id)}>Retry next occurrence</button></div>)}</div></section>}
            </>}
            {view === 'checklist' && <>
              <div className="house-filters" role="group" aria-label="Checklist filter">{checklistFilterChips(groups, sections).map(chip => <button key={chip.id} type="button" className="house-filter" aria-pressed={filter === chip.id} onClick={() => setFilter(chip.id)}>{chip.label}{chip.count != null && <> <span className="house-filter-count">{chip.count}</span></>}</button>)}</div>
              {list(filter, filter === 'archived' ? 'Archived items' : filter === 'needs' ? 'Needs dates' : 'Your checklist', checklist)}
              {!checklist.length && <p className="house-empty">{filter === 'archived' ? 'No archived items.' : filter === 'needs' ? 'Every active item has a date.' : 'No active items. Restore jobs from Archived.'}</p>}
            </>}
            {view === 'history' && <section className="house-group"><h2>Service history<span>{history.length}</span></h2><p className="maintenance-help">Kept permanently, including archived jobs.</p>{history.length ? <div className="house-list">{history.map(task => <button key={task.id} type="button" className="house-row" onClick={() => setOpenId(task.id)}><span className="house-history-check" aria-hidden="true"><CheckIcon size={18} /></span><span className="house-row-body"><strong>{task.title}</strong><span>{maintenanceDate(task.doneAt)} · {task.maintenanceArea}{task.maintenanceWho && ` · ${task.maintenanceWho}`}</span><span className="house-pills"><span className="house-pill">{serviceSummary(task)}</span></span></span><ChevronRightIcon size={17} /></button>)}</div> : <p className="house-empty">No work recorded yet. Mark a job done to start its service history.</p>}</section>}
            {view === 'home' && <div className="house-home">
              <section className="house-group house-profile"><h2>Home profile<button type="button" className="btn ghost house-home-add" onClick={() => setEditingFact('new')}><PlusIcon size={16} />Add fact</button></h2>
                <p className="maintenance-help">Facts your jobs depend on, filed by area. Each job shows the facts for its area.</p>
                {factGroups.length ? factGroups.map(g => <section key={g.area} className="house-fact-group" aria-label={g.area}><h3>{g.area}<span>{g.facts.length}</span></h3><div className="house-list">{g.facts.map(f => <button key={f.id} type="button" className="house-row house-fact" onClick={() => setEditingFact(f)}><span className="house-row-body"><span className="house-fact-label">{f.label}</span><strong>{f.value}</strong>{f.source && <small>Added by {f.source}</small>}</span><ChevronRightIcon size={17} /></button>)}</div></section>)
                  : <p className="house-empty">{homeFacts.ready ? 'No home facts yet. Add things like the furnace filter size or the water heater’s age.' : 'Loading home facts…'}</p>}
              </section>
              <section className="house-group house-vendors"><h2>Vendors<button type="button" className="btn ghost house-home-add" onClick={() => setEditingVendor('new')}><PlusIcon size={16} />Add vendor</button></h2>
                <p className="maintenance-help">The companies and people you hire. Tap a number to call.</p>
                {vendorList.length ? <div className="house-list" aria-label="Vendors">{vendorList.map(v => <div key={v.id} className="house-vendor">
                  <button type="button" className="house-row" aria-label={v.name} onClick={() => setEditingVendor(v)}><span className="house-row-body"><strong>{v.name}</strong>{v.services && <span>{v.services}</span>}{v.notes && <span className="house-vendor-notes">{v.notes}</span>}{v.source && <small>Added by {v.source}</small>}</span><ChevronRightIcon size={17} /></button>
                  {(v.phone || v.email) && <div className="house-vendor-contact">{v.phone && <a href={phoneHref(v.phone)} aria-label={`Call ${v.name}, ${v.phone}`}><PhoneIcon size={15} />{v.phone}</a>}{v.email && <a href={emailHref(v.email)} aria-label={`Email ${v.name}, ${v.email}`}><MailIcon size={15} /><span>{v.email}</span></a>}</div>}
                  {vendorJobs(v).length > 0 && <div className="house-vendor-jobs" role="group" aria-label={`Jobs that use ${v.name}`}><span>Usual vendor for</span>{vendorJobs(v).map(g => <button key={g.id} type="button" onClick={() => openGroup(g)}>{(g.current ?? g.root).title}{g.archived && ' · Archived'}</button>)}</div>}
                </div>)}</div>
                  : <p className="house-empty">{vendors.ready ? 'No vendors yet. Add the companies you call for lawn care, heating or the chimney.' : 'Loading vendors…'}</p>}
              </section>
            </div>}
          </div>
        </>}
        {importError && <p className="maintenance-validation" role="alert">Some items could not be imported. Retry to add missing items; saved work is kept.</p>}
        <TaskDoneUndo task={justDone} onUndo={() => { if (justDone) void api.maintenance.undo(justDone.id).then(ok => { if (ok) forgetJustDone() }) }} />
      </div>
      {desktop && groups.length > 0 && <aside className="house-side">
        {view !== 'home' && !openTask && <>
          <section className="house-group">
            <h2>Home profile</h2>
            {factGroups.flatMap(group => group.facts).slice(0, 3).map(fact =>
              <div key={fact.id} className="house-summary-fact"><span>{fact.label}</span><b>{fact.value}</b></div>)}
            {!factGroups.length && <p className="maintenance-help">{homeFacts.ready ? 'No home facts yet.' : 'Loading home facts…'}</p>}
          </section>
          <section className="house-group">
            <h2>Vendors</h2>
            {vendorList.slice(0, 2).map(vendor =>
              <div key={vendor.id} className="house-summary-vendor">
                <PhoneIcon size={17} />
                <div className="house-row-body"><strong>{vendor.name}</strong>{vendor.services && <span>{vendor.services}</span>}</div>
              </div>)}
            {!vendorList.length && <p className="maintenance-help">{vendors.ready ? 'No vendors yet.' : 'Loading vendors…'}</p>}
          </section>
        </>}
        {detailProps && <div key={detailProps.task.id} className="house-detail-panel"><MaintenanceDetails {...detailProps} /></div>}
      </aside>}
      </div>
    </div>
    {editingFact && <HomeFactSheet key={editingFact === 'new' ? 'new' : editingFact.id} fact={editingFact === 'new' ? undefined : editingFact} facts={homeFacts.facts} areas={areas}
      onSave={fields => editingFact === 'new' ? homeFacts.add(fields) : homeFacts.update(editingFact.id, fields)} onClose={() => setEditingFact(null)}
      onDelete={editingFact === 'new' ? undefined : () => { setRemovingFact(editingFact); setEditingFact(null) }} />}
    {removingFact && <ConfirmDeleteSheet title="Remove this home fact?" confirmLabel="Remove" message={`“${removingFact.label}” will be removed from ${removingFact.area}.`}
      onConfirm={() => { homeFacts.remove(removingFact.id); setRemovingFact(null) }} onClose={() => setRemovingFact(null)} />}
    {editingVendor && <VendorSheet key={editingVendor === 'new' ? 'new' : editingVendor.id} vendor={editingVendor === 'new' ? undefined : editingVendor} vendors={vendors.vendors}
      onSave={fields => editingVendor === 'new' ? vendors.add(fields) : vendors.update(editingVendor.id, fields)} onClose={() => setEditingVendor(null)}
      onDelete={editingVendor === 'new' ? undefined : () => { setRemovingVendor(editingVendor); setEditingVendor(null) }} />}
    {removingVendor && <ConfirmDeleteSheet title="Remove this vendor?" confirmLabel="Remove" message={vendorRemovalMessage(removingVendor, vendorJobs(removingVendor).length)}
      onConfirm={() => { void api.maintenance.removeVendor(removingVendor.id, vendors.remove); setRemovingVendor(null) }} onClose={() => setRemovingVendor(null)} />}
    {!desktop && openTask && detailProps && <MaintenanceSheet key={openTask.id} {...detailProps} onClose={() => setOpenId(null)} />}
  </>
}
