import {
  appConsoleUrl,
  appUrl,
  buildLabel,
  commitTitle,
  deployInfo,
  deployTiming,
  jobWhen,
  latestJob,
  repoLink,
  type AmplifyApp,
} from '../lib/amplifyApps'
import { useSheet } from '../lib/useSheet'
import { ArrowUpRightIcon } from './Icons'

type Props = {
  app: AmplifyApp
  now: Date
  onClose: () => void
}

/**
 * An Amplify app's details, opened from its card on the AWS page (bottom sheet on the phone, dialog on desktop): web
 * address, repository, the production branch's recent deploys and any other branches. Read-only.
 */
export function AppSheet({ app, now, onClose }: Props) {
  const sheetRef = useSheet(onClose)
  const job = latestJob(app)
  const state = deployInfo(job)
  const timing = deployTiming(job, now)
  const url = appUrl(app)
  const repo = repoLink(app)

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet aws-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={app.name}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="aws-sheet-head">
          <h2>{app.name}</h2>
          <span className="aws-state" data-tone={state.tone}>
            <span className="aws-dot" aria-hidden="true" />
            {state.label}
          </span>
        </div>
        {timing && <div className="aws-instance-health">{timing}</div>}

        <dl className="aws-facts">
          {url && (
            <div>
              <dt>Web address</dt>
              <dd>
                <a className="link" href={url} target="_blank" rel="noreferrer">
                  {url.replace(/^https:\/\//, '')}
                </a>
              </dd>
            </div>
          )}
          {repo && (
            <div>
              <dt>Repository</dt>
              <dd>
                <a className="link" href={repo.href} target="_blank" rel="noreferrer">
                  {repo.label}
                </a>
              </dd>
            </div>
          )}
          <div>
            <dt>Region</dt>
            <dd>{app.region}</dd>
          </div>
          {app.productionBranch && (
            <div>
              <dt>Branch</dt>
              <dd>{app.productionBranch}</dd>
            </div>
          )}
        </dl>

        <div className="aws-app-group">
          <h3>Recent deploys</h3>
          {app.jobs.length === 0 ? (
            <p className="aws-app-none">No deploys yet.</p>
          ) : (
            <ul className="aws-deploys">
              {app.jobs.map((j) => {
                const info = deployInfo(j)
                return (
                  <li key={j.id}>
                    <span className="aws-health" data-tone={info.tone} title={info.label}>
                      <span className="aws-dot" aria-hidden="true" />
                      <span className="sr-only">{info.label}</span>
                    </span>
                    <div className="aws-deploy-text">
                      <div className="aws-deploy-title">{commitTitle(j) ?? buildLabel(j)}</div>
                      <div className="aws-deploy-meta">
                        {info.tone === 'bad' || info.label === 'Cancelled' ? `${info.label} · ` : ''}
                        {jobWhen(j, now)}
                      </div>
                    </div>
                    <span className="aws-deploy-build">#{j.id}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </div>

        {app.branches.length > 0 && (
          <div className="aws-app-group">
            <h3>Other branches</h3>
            <ul className="aws-deploys">
              {app.branches.map((b) => {
                const info = deployInfo(b.latest)
                return (
                  <li key={b.name}>
                    <span className="aws-health" data-tone={info.tone} title={info.label}>
                      <span className="aws-dot" aria-hidden="true" />
                    </span>
                    <div className="aws-deploy-text">
                      <div className="aws-deploy-title">{b.name}</div>
                      <div className="aws-deploy-meta">{deployTiming(b.latest, now) ?? info.label}</div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        )}

        <a className="link sheet-link" href={appConsoleUrl(app)} target="_blank" rel="noreferrer">
          Open in Amplify console
          <ArrowUpRightIcon size={14} />
        </a>
        <div className="sheet-actions">
          <button type="button" className="btn" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  )
}
