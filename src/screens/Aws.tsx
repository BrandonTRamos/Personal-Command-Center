import { useState, type CSSProperties, type ReactNode } from 'react'
import '../aws.css'
import { ArrowUpRightIcon, ChevronLeftIcon, ChevronRightIcon, RefreshIcon } from '../components/Icons'
import { AppSheet } from '../components/AppSheet'
import { InstanceSheet, InstanceState, InstanceHealth } from '../components/InstanceSheet'
import {
  appSummary,
  appUrl,
  buildLabel,
  commitLine,
  deployInfo,
  deployTiming,
  latestJob,
  sortApps,
  type AmplifyApp,
} from '../lib/amplifyApps'
import {
  barLabel,
  chartBars,
  COST_EXPLORER_URL,
  COST_PERIODS,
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
  sumDays,
  type Bar,
  type CostPeriod,
  type CostSnapshot,
  type Instance,
  type ProjectOption,
} from '../lib/aws'
import { awsProblems, problemText, type AwsProblem } from '../lib/awsProblems'
import { fromISODate, monthDay, weekdayShort } from '../lib/dates'
import { ago } from '../lib/events'
import { useNow } from '../lib/now'
import { useAws, type AwsApi } from '../lib/useAws'
import { useEscape } from '../lib/useEscape'

type Opened = { kind: AwsProblem['kind']; id: string }

export function AwsScreen({ desktop = false, onClose }: { desktop?: boolean; onClose?: () => void }) {
  const api = useAws()
  const [opened, setOpened] = useState<Opened | null>(null)
  const openApp = (id: string) => setOpened({ kind: 'deploy', id })
  const openInstance = (id: string) => setOpened({ kind: 'instance', id })
  const problems = <Problems api={api} onOpenApp={openApp} onOpenInstance={openInstance} />
  // Here rather than in the card or section that opened it, so it stays open when a problem clears.
  const details = opened && <Details api={api} opened={opened} onClose={() => setOpened(null)} />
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
        {problems}
        <div className="aws-columns">
          <div className="aws-column">
            <Apps api={api} onOpen={openApp} />
            <Instances api={api} onOpen={openInstance} />
          </div>
          <Costs api={api} />
        </div>
        {details}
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
        {problems}
        <Costs api={api} asRow />
        <Apps api={api} onOpen={openApp} />
        <Instances api={api} onOpen={openInstance} />
      </div>
      {details}
    </div>
  )
}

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

function Details({ api, opened, onClose }: { api: AwsApi; opened: Opened; onClose: () => void }) {
  const now = useNow()
  if (opened.kind === 'deploy') {
    const app = api.apps?.find((a) => a.id === opened.id)
    return app ? <AppSheet app={app} now={now} onClose={onClose} /> : null
  }
  const rec = api.instances?.find((r) => r.id === opened.id)
  return rec ? <InstanceSheet rec={rec} now={now} control={api.control} onClose={onClose} /> : null
}

function Problems({
  api,
  onOpenApp,
  onOpenInstance,
}: {
  api: AwsApi
  onOpenApp: (id: string) => void
  onOpenInstance: (id: string) => void
}) {
  const now = useNow()
  const { instances, apps, check } = api
  const problems = awsProblems(instances, apps)
  if (!problems.length) return null
  // After a check that missed a region, an instance's own time is the only sure one.
  const checkedAt = check.error ? null : check.checkedAt
  return (
    <section className="card aws-problems" aria-labelledby="aws-problems-title">
      <h2 id="aws-problems-title">
        {problems.length === 1 ? '1 thing needs a look' : `${problems.length} things need a look`}
      </h2>
      <ul>
        {problems.map((p) => {
          const { title, detail, next } = problemText(p, now, checkedAt)
          const deploy = p.kind === 'deploy'
          const id = deploy ? p.app.id : p.instance.id
          const url = deploy ? appUrl(p.app) : null
          const see = deploy ? 'See deploy' : 'See instance'
          const name = deploy ? p.app.name : (p.instance.name ?? id)
          return (
            <li key={`${p.kind}:${id}`}>
              <div className="aws-problem-text">
                <h3>{title}</h3>
                <p>{detail}</p>
                {next && (
                  <p className="aws-problem-next" data-tone="busy">
                    <span className="aws-dot" aria-hidden="true" />
                    {next}
                  </p>
                )}
              </div>
              <div className="aws-problem-actions">
                <button
                  type="button"
                  className="btn primary"
                  aria-label={`${see}: ${name}`}
                  onClick={() => (deploy ? onOpenApp(id) : onOpenInstance(id))}
                >
                  {see}
                </button>
                {url && (
                  <a className="btn" href={url} target="_blank" rel="noreferrer" aria-label={`Open app: ${name}`}>
                    Open app
                  </a>
                )}
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function AwsSection({
  title,
  summary,
  amount,
  startOpen = true,
  children,
}: {
  title: string
  summary?: ReactNode
  /** Shown large on the right, with the summary under the title. */
  amount?: string
  startOpen?: boolean
  children: ReactNode
}) {
  // `open` never changes after the first render, so React leaves the tapped state alone.
  return (
    <details className="card aws-section" open={startOpen}>
      <summary className="aws-section-head" data-row={amount !== undefined || undefined}>
        <h2>{title}</h2>
        {summary && <span>{summary}</span>}
        {amount !== undefined && <strong>{amount}</strong>}
        <ChevronRightIcon size={20} className="aws-section-chevron" />
      </summary>
      <div className="aws-section-content">{children}</div>
    </details>
  )
}

function LiveStatus({ error, checkedAt, now }: { error: string | null; checkedAt: Date | null; now: Date }) {
  const live = error
    ? { tone: 'error', text: error }
    : checkedAt
      ? { tone: 'ok', text: `Live · checked ${ago(checkedAt, now)}` }
      : { tone: 'idle', text: 'Checking…' }
  return (
    <div className="sync" role="status">
      <span className="sync-dot" data-tone={live.tone} aria-hidden="true" />
      <span>{live.text}</span>
    </div>
  )
}

function Instances({ api, onOpen }: { api: AwsApi; onOpen: (id: string) => void }) {
  const now = useNow()
  const { instances, check } = api
  return (
    <AwsSection title="EC2 instances" summary={instances && instanceSummary(instances)}>
      <LiveStatus error={check.error} checkedAt={check.checkedAt} now={now} />
      {instances === null ? (
        <div className="empty">Loading instances…</div>
      ) : !instances.length ? (
        <div className="empty">No EC2 instances in any region.</div>
      ) : (
        <ul className="aws-instances">
          {sortInstances(instances).map((r) => (
            <li key={r.id}>
              <InstanceCard rec={r} now={now} onOpen={() => onOpen(r.id)} />
            </li>
          ))}
        </ul>
      )}
    </AwsSection>
  )
}

function InstanceCard({ rec, now, onOpen }: { rec: Instance; now: Date; onOpen: () => void }) {
  return (
    <button type="button" className="aws-instance" onClick={onOpen}>
      <div className="aws-instance-top">
        <span className="aws-instance-name">{rec.name ?? rec.id}</span>
        <InstanceState rec={rec} />
      </div>
      <div className="aws-instance-meta">
        {[rec.instanceType, rec.region, rec.platform].filter(Boolean).join(' · ')}
      </div>
      <InstanceHealth rec={rec} now={now} />
      <div className="aws-instance-ids">
        {rec.publicIp && <span>{rec.publicIp}</span>}
        {rec.name && <span>{rec.id}</span>}
        <ChevronRightIcon size={16} className="aws-instance-open" />
      </div>
    </button>
  )
}

function Apps({ api, onOpen }: { api: AwsApi; onOpen: (id: string) => void }) {
  const now = useNow()
  const { apps, check } = api
  return (
    <AwsSection title="Apps" summary={apps && apps.length > 0 ? appSummary(apps) : undefined}>
      <LiveStatus error={check.appsError} checkedAt={check.checkedAt} now={now} />
      <h3 className="aws-subhead">Amplify</h3>
      {apps === null ? (
        <div className="empty">Loading apps…</div>
      ) : !apps.length ? (
        <div className="empty">No Amplify apps in any region.</div>
      ) : (
        <ul className="aws-instances">
          {sortApps(apps).map((a) => (
            <li key={a.id}>
              <AppCard app={a} now={now} onOpen={() => onOpen(a.id)} />
            </li>
          ))}
        </ul>
      )}
    </AwsSection>
  )
}

function AppCard({ app, now, onOpen }: { app: AmplifyApp; now: Date; onOpen: () => void }) {
  const job = latestJob(app),
    state = deployInfo(job),
    commit = commitLine(app)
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

/** `asRow` (phone): starts as one row with the month so far. */
function Costs({ api, asRow = false }: { api: AwsApi; asRow?: boolean }) {
  const now = useNow()
  const [period, setPeriod] = useState<CostPeriod>('month')
  const [picked, setPicked] = useState<string | null>(null)
  const { cost } = api
  const options = cost ? projectOptions(cost) : []
  const project = picked !== null && options.some((o) => o.project === picked) ? picked : null
  const view = cost && projectView(cost, project)
  const label = project === null ? null : options.find((o) => o.project === project)!.label

  const month = asRow && view?.asOf ? view : null
  const summary = month
    ? [label, periodTitle(month.asOf!, 'month')].filter(Boolean).join(' · ')
    : (label ?? 'Whole account')

  return (
    <AwsSection
      title="Costs"
      summary={summary}
      amount={month ? money(sumDays(periodDays(month, 'month')), month.currency) : undefined}
      startOpen={!asRow}
    >
      {cost?.asOf &&
        (cost.projects ? (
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
        <div className="empty">
          {cost?.error ?? 'Costs show here after the first update (once a day, or tap Refresh).'}
        </div>
      ) : (
        <CostCards cost={view} period={period} slots={serviceSlots(cost.days)} project={label} />
      )}
      <div className="aws-foot">
        {api.refreshNote && <p className="aws-note">{api.refreshNote}</p>}
        {cost?.error && cost.asOf && (
          <p className="aws-note" data-tone="error">
            Last update failed: {cost.error}
          </p>
        )}
        <p>
          {cost?.syncedAt ? `Costs updated ${ago(new Date(cost.syncedAt), now)}. ` : ''}
          From Cost Explorer, which runs up to a day behind. Days are in UTC.
          {project === '' &&
            ' Unallocated is everything without a project tag, such as resources tagged before it or shared charges.'}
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

function ProjectPicker({
  options,
  project,
  onPick,
}: {
  options: ProjectOption[]
  project: string | null
  onPick: (p: string | null) => void
}) {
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

function CostCards({
  cost,
  period,
  slots,
  project,
}: {
  cost: CostSnapshot
  period: CostPeriod
  slots: Map<string, number>
  project: string | null
}) {
  const days = periodDays(cost, period),
    total = sumDays(days),
    note = periodNote(cost, period, project === null),
    services = serviceBreakdown(days, 6, slots)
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
        {!services.length ? (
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

function DailyBars({ bars, currency }: { bars: Bar[]; currency: string }) {
  const [picked, setPicked] = useState<string | null>(null)
  const max = Math.max(...bars.map((b) => b.total ?? 0), 0.01)
  const pick = bars.find((b) => b.date === picked)
  const dayLabel = (b: Bar) =>
    b.total === null
      ? `${dayName(b.date)}: still to come`
      : `${dayName(b.date)}: ${money(b.total, currency)}${b.partial ? ' so far' : ''}`
  return (
    <div className="aws-chart" data-dense={bars.length > 7 || undefined} onPointerLeave={() => setPicked(null)}>
      <div className="aws-chart-readout" aria-live="polite">
        {pick && pick.total !== null
          ? `${dayName(pick.date)} · ${money(pick.total, currency)}${pick.partial ? ' so far' : ''}`
          : ' '}
      </div>
      <div className="aws-bars" role="list" aria-label="Cost per day">
        {bars.map((b, i) => (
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
              {b.total !== null && (
                <span
                  className="aws-bar-fill"
                  style={{ height: `${Math.max(2, (Math.max(b.total, 0) / max) * 100)}%` }}
                />
              )}
            </span>
            <span className="aws-bar-label">{barLabel(bars, i) ?? ''}</span>
          </button>
        ))}
      </div>
      <div className="aws-days" role="group" aria-label="Select a cost day">
        {bars.map(
          (b) =>
            b.total !== null && (
              <button
                key={b.date}
                type="button"
                aria-label={dayLabel(b)}
                aria-pressed={b.date === picked}
                onClick={() => setPicked(b.date)}
              >
                {Number(b.date.slice(8))}
              </button>
            ),
        )}
      </div>
    </div>
  )
}
