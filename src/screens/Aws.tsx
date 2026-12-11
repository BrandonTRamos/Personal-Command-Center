import { useState, type CSSProperties, type ReactNode } from 'react'
import '../aws.css'
import { ArrowUpRightIcon, ChevronLeftIcon, ChevronRightIcon, RefreshIcon } from '../components/Icons'
import { AppSheet } from '../components/AppSheet'
import { InstanceSheet } from '../components/InstanceSheet'
import { appSummary, buildLabel, commitLine, deployInfo, deployTiming, latestJob, sortApps, type AmplifyApp } from '../lib/amplifyApps'
import {
  barLabel,
  chartBars,
  COST_EXPLORER_URL,
  COST_PERIODS,
  healthInfo,
  instanceSummary,
  money,
  periodDays,
  periodNote,
  periodTitle,
  projectOptions,
  projectView,
  serviceBreakdown,
  serviceSlots,
  sortInstances,
  stateInfo,
  stoppedSince,
  sumDays,
  uptime,
  type Bar,
  type CostPeriod,
  type CostSnapshot,
  type Instance,
  type ProjectOption,
} from '../lib/aws'
import { fromISODate, monthDay, weekdayShort } from '../lib/dates'
import { ago } from '../lib/events'
import { useNow } from '../lib/now'
import { useAws, type AwsApi } from '../lib/useAws'
import { useEscape } from '../lib/useEscape'

type Props = {
  /** Desktop: a page in the main area. Phone: full screen over the app, with Back. */
  desktop?: boolean
  onClose?: () => void
}

/** The AWS page: EC2 instances, live (with start, stop and reboot for tagged ones), Amplify apps and their deploys, and the account's costs. */
export function AwsScreen({ desktop = false, onClose }: Props) {
  const api = useAws()

  if (desktop)
    return (
      <div className="dt-content aws">
        <header className="dt-head">
          <div className="stack-6">
            <h1 className="title">AWS</h1>
            <div className="muted-13">This account, every region</div>
          </div>
          <RefreshButton api={api} />
        </header>
        <div className="aws-columns">
          <div className="aws-column">
            <Instances api={api} />
            <Apps api={api} />
          </div>
          <Costs api={api} />
        </div>
      </div>
    )

  return (
    <div className="reader aws" role="dialog" aria-modal="true" aria-label="AWS">
      {onClose && <EscapeCloses onClose={onClose} />}
      <header className="aws-toolbar">
        <button type="button" className="link-btn" aria-label="Back" onClick={onClose}>
          <ChevronLeftIcon size={18} /> Back
        </button>
        <RefreshButton api={api} />
      </header>
      <div className="aws-scroll">
        <div className="stack-6">
          <h1 className="title">AWS</h1>
          <div className="muted-13">Every region</div>
        </div>
        <Instances api={api} />
        <Apps api={api} />
        <Costs api={api} />
      </div>
    </div>
  )
}

/** Escape closes the phone's full-screen page, unless a sheet is open over it (that closes first). */
function EscapeCloses({ onClose }: { onClose: () => void }) {
  useEscape(onClose)
  return null
}

function RefreshButton({ api }: { api: AwsApi }) {
  return (
    <button
      type="button"
      className="sync-now"
      data-syncing={api.refreshing || undefined}
      disabled={api.refreshing}
      onClick={api.refresh}
      title="Check instances and update costs"
    >
      <span className="sync-now-pill">
        <RefreshIcon size={14} strokeWidth={2.2} />
        <span>{api.refreshing ? 'Refreshing' : 'Refresh'}</span>
      </span>
    </button>
  )
}

/** Independent native disclosures start closed each time the dashboard opens. */
function AwsSection({ title, summary, children }: { title: string; summary?: ReactNode; children: ReactNode }) {
  return (
    <details className="card aws-section">
      <summary className="aws-section-head">
        <h2>{title}</h2>
        {summary && <span>{summary}</span>}
        <ChevronRightIcon size={20} className="aws-section-chevron" />
      </summary>
      <div className="aws-section-content">{children}</div>
    </details>
  )
}

function Instances({ api }: { api: AwsApi }) {
  const now = useNow()
  const { instances, check } = api
  const [openId, setOpenId] = useState<string | null>(null)
  const open = instances?.find((r) => r.id === openId)
  const live = check.error
    ? { tone: 'error', text: check.error }
    : check.checkedAt
      ? { tone: 'ok', text: `Live · checked ${ago(check.checkedAt, now)}` }
      : { tone: 'idle', text: 'Checking…' }
  return (
    <AwsSection title="EC2 instances" summary={instances && instanceSummary(instances)}>
      <div className="sync" role="status">
        <span className="sync-dot" data-tone={live.tone} aria-hidden="true" />
        <span>{live.text}</span>
      </div>
      {instances === null ? (
        <div className="empty">Loading instances…</div>
      ) : instances.length === 0 ? (
        <div className="empty">No EC2 instances in any region.</div>
      ) : (
        <ul className="aws-instances">
          {sortInstances(instances).map((r) => (
            <li key={r.id}>
              <InstanceCard rec={r} now={now} onOpen={() => setOpenId(r.id)} />
            </li>
          ))}
        </ul>
      )}
      {open && <InstanceSheet rec={open} now={now} control={api.control} onClose={() => setOpenId(null)} />}
    </AwsSection>
  )
}

function InstanceCard({ rec, now, onOpen }: { rec: Instance; now: Date; onOpen: () => void }) {
  const state = stateInfo(rec.state)
  const health = healthInfo(rec)
  const up = uptime(rec, now) ?? stoppedSince(rec, now)
  return (
    <button type="button" className="aws-instance" onClick={onOpen}>
      <div className="aws-instance-top">
        <span className="aws-instance-name">{rec.name ?? rec.id}</span>
        <span className="aws-state" data-tone={state.tone}>
          <span className="aws-dot" aria-hidden="true" />
          {state.label}
        </span>
      </div>
      <div className="aws-instance-meta">
        {[rec.instanceType, rec.region, rec.platform].filter(Boolean).join(' · ')}
      </div>
      {(health || up) && (
        <div className="aws-instance-health">
          {health && (
            <span className="aws-health" data-tone={health.tone}>
              <span className="aws-dot" aria-hidden="true" />
              {health.label}
            </span>
          )}
          {up && <span>{up}</span>}
        </div>
      )}
      <div className="aws-instance-ids">
        {rec.publicIp && <span>{rec.publicIp}</span>}
        {rec.name && <span>{rec.id}</span>}
        <ChevronRightIcon size={16} className="aws-instance-open" />
      </div>
    </button>
  )
}

/** Apps: for now Amplify Hosting apps, each with its production branch's latest deploy. Read-only. */
function Apps({ api }: { api: AwsApi }) {
  const now = useNow()
  const { apps, check } = api
  const [openId, setOpenId] = useState<string | null>(null)
  const open = apps?.find((a) => a.id === openId)
  const live = check.appsError
    ? { tone: 'error', text: check.appsError }
    : check.checkedAt
      ? { tone: 'ok', text: `Live · checked ${ago(check.checkedAt, now)}` }
      : { tone: 'idle', text: 'Checking…' }
  return (
    <AwsSection title="Apps" summary={apps && apps.length > 0 ? appSummary(apps) : undefined}>
      <div className="sync" role="status">
        <span className="sync-dot" data-tone={live.tone} aria-hidden="true" />
        <span>{live.text}</span>
      </div>
      <h3 className="aws-subhead">Amplify</h3>
      {apps === null ? (
        <div className="empty">Loading apps…</div>
      ) : apps.length === 0 ? (
        <div className="empty">No Amplify apps in any region.</div>
      ) : (
        <ul className="aws-instances">
          {sortApps(apps).map((a) => (
            <li key={a.id}>
              <AppCard app={a} now={now} onOpen={() => setOpenId(a.id)} />
            </li>
          ))}
        </ul>
      )}
      {open && <AppSheet app={open} now={now} onClose={() => setOpenId(null)} />}
    </AwsSection>
  )
}

function AppCard({ app, now, onOpen }: { app: AmplifyApp; now: Date; onOpen: () => void }) {
  const job = latestJob(app)
  const state = deployInfo(job)
  const commit = commitLine(app)
  const timing = [deployTiming(job, now), job && buildLabel(job)].filter(Boolean).join(' · ')
  return (
    <button type="button" className="aws-instance" onClick={onOpen}>
      <div className="aws-instance-top">
        <span className="aws-instance-name">{app.name}</span>
        <span className="aws-state" data-tone={state.tone}>
          <span className="aws-dot" aria-hidden="true" />
          {state.label}
        </span>
      </div>
      {commit && <div className="aws-instance-meta aws-app-commit">{commit}</div>}
      <div className="aws-instance-ids">
        {timing && <span>{timing}</span>}
        <ChevronRightIcon size={16} className="aws-instance-open" />
      </div>
    </button>
  )
}

function Costs({ api }: { api: AwsApi }) {
  const now = useNow()
  const [period, setPeriod] = useState<CostPeriod>('month')
  // Null: All projects. A project that's no longer in the data (after a refresh) falls back to All projects.
  const [picked, setPicked] = useState<string | null>(null)
  const { cost } = api
  const options = cost ? projectOptions(cost) : []
  const project = picked !== null && options.some((o) => o.project === picked) ? picked : null
  const view = cost && projectView(cost, project)
  const label = project === null ? null : options.find((o) => o.project === project)!.label

  return (
    <AwsSection title="Costs" summary={label ?? 'Whole account'}>
      {cost?.asOf && (cost.projects ? (
        <ProjectPicker options={options} project={project} onPick={setPicked} />
      ) : (
        <p className="aws-project-note">Costs by project show after the next update.</p>
      ))}
      <div className="segmented three" role="group" aria-label="Period">
        {COST_PERIODS.map((p) => (
          <button key={p.id} type="button" aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      {!cost || !cost.asOf || !view ? (
        <div className="empty">{cost?.error ?? 'Costs show here after the first update (once a day, or tap Refresh).'}</div>
      ) : (
        <CostCards
          cost={view}
          period={period}
          slots={serviceSlots(cost.days)}
          project={label}
        />
      )}
      <div className="aws-foot">
        {api.refreshNote && <p className="aws-note">{api.refreshNote}</p>}
        {cost?.error && cost.asOf && <p className="aws-note" data-tone="error">Last update failed: {cost.error}</p>}
        <p>
          {cost?.syncedAt ? `Costs updated ${ago(new Date(cost.syncedAt), now)}. ` : ''}
          From Cost Explorer, which runs up to a day behind. Days are in UTC.
          {project === '' && ' Unallocated is everything without a project tag, such as resources tagged before it or shared charges.'}
        </p>
        <a className="link" href={COST_EXPLORER_URL} target="_blank" rel="noreferrer">
          Open Cost Explorer
          <ArrowUpRightIcon size={14} />
        </a>
      </div>
    </AwsSection>
  )
}

const ALL_PROJECTS = 'all'

/** All projects, or one of the projects found in the costs (by the `project` tag), as a native menu. */
function ProjectPicker({ options, project, onPick }: { options: ProjectOption[]; project: string | null; onPick: (p: string | null) => void }) {
  return (
    <label className="aws-project">
      <span className="aws-project-label">Project</span>
      <span className="aws-project-select">
        <select
          value={project === null ? ALL_PROJECTS : `p:${project}`}
          onChange={(e) => onPick(e.target.value === ALL_PROJECTS ? null : e.target.value.slice(2))}
        >
          <option value={ALL_PROJECTS}>All projects</option>
          {options.map((o) => (
            <option key={o.project} value={`p:${o.project}`}>
              {o.label}
            </option>
          ))}
        </select>
        <ChevronRightIcon size={16} className="aws-project-chevron" />
      </span>
    </label>
  )
}

function CostCards({ cost, period, slots, project }: { cost: CostSnapshot; period: CostPeriod; slots: Map<string, number>; project: string | null }) {
  const days = periodDays(cost, period)
  const total = sumDays(days)
  // The forecast is the whole account's, so a project shows its daily average instead.
  const note = periodNote(cost, period, project === null)
  const services = serviceBreakdown(days, 6, slots)
  return (
    <>
      <div className="aws-total">
        <div className="aws-total-period">
          {periodTitle(cost.asOf!, period)}
          {project !== null && ` · ${project}`}
        </div>
        <div className="aws-total-amount">{money(total, cost.currency)}</div>
        {note && <div className="aws-total-note">{note}</div>}
        <DailyBars bars={chartBars(cost, period)} currency={cost.currency} />
      </div>
      <div className="aws-services">
        <h3>By service</h3>
        {services.length === 0 ? (
          <p className="aws-services-empty">Nothing charged.</p>
        ) : (
          <ul>
            {services.map((s) => (
              <li
                key={s.name}
                title={s.name}
                style={{ '--service': s.slot ? `var(--series-${s.slot})` : 'var(--series-other)' } as CSSProperties}
              >
                <div className="aws-service-line">
                  <span className="aws-service-swatch" aria-hidden="true" />
                  <span className="aws-service-name">{s.label}</span>
                  <span className="aws-service-amount">{money(s.amount, cost.currency)}</span>
                </div>
                <div className="aws-service-bar" aria-hidden="true">
                  <span style={{ width: `${Math.round(s.share * 100)}%` }} />
                </div>
                <span className="sr-only">{Math.round(s.share * 100)}% of the total</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

const dayName = (date: string) => `${weekdayShort(fromISODate(date))}, ${monthDay(fromISODate(date))}`

/** One bar per day; hovering or tapping a bar shows that day's cost above the chart. */
function DailyBars({ bars, currency }: { bars: Bar[]; currency: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const max = Math.max(...bars.map((b) => b.total ?? 0), 0.01)
  const pick = bars.find((b) => b.date === picked)
  const dayLabel = (b: Bar) => b.total === null ? `${dayName(b.date)}: still to come` : `${dayName(b.date)}: ${money(b.total, currency)}${b.partial ? ' so far' : ''}`
  return (
    <div className="aws-chart" data-dense={bars.length > 7 || undefined} onPointerLeave={() => setPicked(null)}>
      <div className="aws-chart-readout" aria-live="polite">
        {pick && pick.total !== null
          ? `${dayName(pick.date)} · ${money(pick.total, currency)}${pick.partial ? ' so far' : ''}`
          : ' '}
      </div>
      <div className="aws-bars" role="list" aria-label="Cost per day">
        {bars.map((b, i) => {
          const label = barLabel(bars, i)
          return (
            <button
              key={b.date}
              type="button"
              role="listitem"
              className="aws-bar"
              data-on={b.highlight || undefined}
              data-partial={b.partial || undefined}
              data-picked={b.date === picked || undefined}
              disabled={b.total === null}
              aria-label={dayLabel(b)}
              onPointerEnter={() => setPicked(b.total === null ? null : b.date)}
              onClick={() => setPicked(b.date)}
            >
              <span className="aws-bar-track">
                {b.total !== null && <span className="aws-bar-fill" style={{ height: `${Math.max(2, (Math.max(b.total, 0) / max) * 100)}%` }} />}
              </span>
              <span className="aws-bar-label">{label ?? ''}</span>
            </button>
          )
        })}
      </div>
      <div className="aws-days" role="group" aria-label="Select a cost day">
        {bars.map(b => b.total !== null && (
          <button
            key={b.date}
            type="button"
            aria-label={dayLabel(b)}
            aria-pressed={b.date === picked}
            onClick={() => setPicked(b.date)}
          >
            {Number(b.date.slice(8))}
          </button>
        ))}
      </div>
    </div>
  )
}
