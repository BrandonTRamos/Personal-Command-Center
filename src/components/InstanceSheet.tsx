import { useState } from 'react'
import {
  ACTION_LABELS,
  actionsFor,
  confirmFor,
  CONTROL_TAG,
  healthInfo,
  instanceConsoleUrl,
  isChanging,
  lastActionLabel,
  stateInfo,
  stoppedSince,
  uptime,
  type Ec2Action,
  type Instance,
} from '../lib/aws'
import { Sheet, CloseAction } from './Sheet'
import { ConfirmDeleteSheet } from './ConfirmDeleteSheet'
import { ArrowUpRightIcon } from './Icons'

type Props = {
  rec: Instance
  now: Date
  /** Resolves to null when AWS accepted the action, else why not. */
  control: (rec: Instance, action: Ec2Action) => Promise<string | null>
  onClose: () => void
}

/**
 * An EC2 instance's details, opened from its card on the AWS page (bottom sheet on the phone, dialog on desktop).
 * Instances tagged for control get Start, or Stop and Reboot (both asked about first); the sheet closes once AWS has
 * the action and the card's state pill shows the rest.
 */
export function InstanceSheet({ rec, now, control, onClose }: Props) {
  const [asking, setAsking] = useState<Ec2Action | null>(null)
  const [sending, setSending] = useState<Ec2Action | null>(null)
  const [error, setError] = useState<string | null>(null)

  const last = lastActionLabel(rec, now)
  const actions = rec.controllable ? actionsFor(rec.state) : []
  const ask = asking ? confirmFor(rec, asking) : null

  const send = async (action: Ec2Action) => {
    setAsking(null)
    setError(null)
    setSending(action)
    const err = await control(rec, action)
    setSending(null)
    if (err) setError(err)
    else onClose()
  }
  const start = (action: Ec2Action) => (confirmFor(rec, action) ? setAsking(action) : void send(action))

  const rows: [string, string | null][] = [
    ['Type', [rec.instanceType, rec.platform].filter(Boolean).join(' · ') || null],
    ['Region', [rec.region, rec.zone].filter(Boolean).join(' · ') || null],
    ['Public IP', rec.publicIp && `${rec.publicIp}${rec.elasticIp ? ' · Elastic IP' : ''}`],
    ['Private IP', rec.privateIp],
    ['Instance ID', rec.id],
    ['Auto Scaling', rec.autoScalingGroup],
  ]

  return (
    <>
      <Sheet label={rec.name ?? rec.id} onClose={onClose} className="aws-sheet">
        <div className="aws-sheet-head">
          <h2>{rec.name ?? rec.id}</h2>
          <InstanceState rec={rec} />
        </div>
        <InstanceHealth rec={rec} now={now} />

        <dl className="aws-facts">
          {rows
            .filter((r): r is [string, string] => !!r[1])
            .map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
        </dl>

        <div className="aws-controls">
          {!rec.controllable ? (
            rec.state !== 'terminated' && (
              <p className="aws-note">
                To start and stop it from here, tag it <code>{CONTROL_TAG}</code> = <code>true</code> in the EC2
                console.
              </p>
            )
          ) : isChanging(rec.state) ? (
            <p className="aws-note">{stateInfo(rec.state).label}… this usually takes under a minute.</p>
          ) : (
            actions.length > 0 && (
              <div className="aws-actions">
                {actions.map((a) => (
                  <button
                    key={a}
                    type="button"
                    className={`btn ${a === 'start' ? 'primary' : 'danger-outline'}`}
                    disabled={!!sending}
                    onClick={() => start(a)}
                  >
                    {sending === a ? ACTION_LABELS[a].busy : ACTION_LABELS[a].label}
                  </button>
                ))}
              </div>
            )
          )}
          {error && (
            <p className="aws-note" data-tone="error" role="alert">
              {error}
            </p>
          )}
          {last && <p className="aws-last">{last}</p>}
        </div>

        <a className="link sheet-link" href={instanceConsoleUrl(rec)} target="_blank" rel="noreferrer">
          Open in EC2 console
          <ArrowUpRightIcon size={14} />
        </a>
        <CloseAction onClose={onClose} />
      </Sheet>
      {ask && asking && (
        <ConfirmDeleteSheet
          title={ask.title}
          message={ask.message}
          confirmLabel={ask.confirmLabel}
          onConfirm={() => void send(asking)}
          onClose={() => setAsking(null)}
        />
      )}
    </>
  )
}

export function InstanceState({ rec }: { rec: Instance }) {
  const state = stateInfo(rec.state)
  return (
    <span className="aws-state" data-tone={state.tone}>
      <span className="aws-dot" aria-hidden="true" />
      {state.label}
    </span>
  )
}

export function InstanceHealth({ rec, now }: { rec: Instance; now: Date }) {
  const health = healthInfo(rec)
  const since = uptime(rec, now) ?? stoppedSince(rec, now)
  if (!health && !since) return null
  return (
    <div className="aws-instance-health">
      {health && (
        <span className="aws-health" data-tone={health.tone}>
          <span className="aws-dot" aria-hidden="true" />
          {health.label}
        </span>
      )}
      {since && <span>{since}</span>}
    </div>
  )
}
