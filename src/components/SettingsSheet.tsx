import { useState } from 'react'
import { REMINDER_OPTIONS, type NotifySettings } from '../../amplify/functions/notify/plan'
import { monthDay } from '../lib/dates'
import { ago } from '../lib/events'
import { useNow } from '../lib/now'
import { useAgentKeys } from '../lib/useAgentKeys'
import { useNotificationSettings } from '../lib/useNotificationSettings'
import { useEscape } from '../lib/useEscape'
import { NotifyToggle } from './NotifyToggle'

/** Settings: notifications (this device, plus what's sent and when) and MCP agent keys. */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  useEscape(onClose)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet wide settings-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>Settings</h2>
        <NotificationSection />
        <AgentKeySection />
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

function NotificationSection() {
  const { settings, save } = useNotificationSettings()
  const [draft, setDraft] = useState<NotifySettings | null>(null)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const current = draft ?? settings

  const change = (patch: Partial<NotifySettings>) => {
    if (!current) return
    setDraft({ ...current, ...patch })
    setStatus('idle')
  }
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(settings)

  const onSave = async () => {
    if (!draft) return
    setStatus('saving')
    try {
      await save(draft)
      setDraft(null)
      setStatus('saved')
    } catch (err) {
      console.error('Could not save notification settings', err)
      setStatus('error')
    }
  }

  return (
    <section className="settings-section" aria-label="Notifications">
      <h3>Notifications</h3>
      <div className="settings-row">
        <div>
          <div className="settings-label">This device</div>
          <div className="settings-hint">Turn on for each phone or computer separately.</div>
        </div>
        <NotifyToggle labelled explainUnavailable />
      </div>

      {current === null ? (
        <p className="settings-hint">Loading…</p>
      ) : (
        <>
          <div className="settings-row">
            <label className="switch-label">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={current.briefEnabled}
                onChange={(e) => change({ briefEnabled: e.target.checked })}
              />
              Morning brief
            </label>
            <input
              className="field settings-field"
              type="time"
              aria-label="Morning brief time"
              value={current.briefTime}
              disabled={!current.briefEnabled}
              onChange={(e) => e.target.value && change({ briefTime: e.target.value })}
            />
          </div>
          <div className="settings-row">
            <label className="switch-label">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={current.remindersEnabled}
                onChange={(e) => change({ remindersEnabled: e.target.checked })}
              />
              Event reminders
            </label>
            <select
              className="field settings-field"
              aria-label="Reminder lead time"
              value={current.reminderMinutes}
              disabled={!current.remindersEnabled}
              onChange={(e) => change({ reminderMinutes: Number(e.target.value) })}
            >
              {REMINDER_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m === 60 ? '1 hour' : `${m} min`} before
                </option>
              ))}
            </select>
          </div>
          <div className="settings-row">
            <label className="switch-label">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={current.briefingsEnabled}
                onChange={(e) => change({ briefingsEnabled: e.target.checked })}
              />
              New briefings
            </label>
          </div>
          <div className="settings-save">
            <span className="settings-hint">
              {status === 'saved'
                ? 'Saved. Applies to every device with notifications on.'
                : status === 'error'
                  ? "Couldn't save. Try again."
                  : 'Applies to every device with notifications on.'}
            </span>
            <button
              type="button"
              className="btn primary"
              disabled={!dirty || status === 'saving'}
              onClick={() => void onSave()}
            >
              {status === 'saving' ? 'Saving…' : 'Save'}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

function AgentKeySection() {
  const { keys, error, revoke } = useAgentKeys()
  const [confirming, setConfirming] = useState<string | null>(null)
  const [revoking, setRevoking] = useState(false)
  const now = useNow()
  const date = (iso: string | null) => (iso ? monthDay(new Date(iso)) : 'unknown date')

  const onRevoke = async (id: string) => {
    setRevoking(true)
    try {
      await revoke(id)
    } finally {
      setRevoking(false)
      setConfirming(null)
    }
  }

  return (
    <section className="settings-section" aria-label="Agent keys">
      <h3>Agent keys</h3>
      <p className="settings-hint">
        Keys let agents such as Grokbot use the MCP endpoint. Revoking a key stops it working immediately. New keys are
        made with <code>scripts/new-agent-key.sh</code>.
      </p>
      {error && <p className="settings-error">{error}</p>}
      {keys === null ? (
        !error && <p className="settings-hint">Loading…</p>
      ) : keys.length === 0 ? (
        <p className="settings-hint">No keys yet.</p>
      ) : (
        <ul className="key-list">
          {keys.map((k) => (
            <li key={k.id} className="key-row" data-revoked={Boolean(k.revokedAt)}>
              <div className="key-main">
                <div className="settings-label">{k.agent}</div>
                <div className="settings-hint">
                  Created {date(k.createdAt)} ·{' '}
                  {k.lastUsedAt ? `used ${ago(new Date(k.lastUsedAt), now)}` : 'never used'} ·{' '}
                  <span className="key-id" title={k.id}>
                    …{k.id.slice(-6)}
                  </span>
                </div>
              </div>
              {k.revokedAt ? (
                <span className="tag">Revoked {date(k.revokedAt)}</span>
              ) : confirming === k.id ? (
                <div className="key-actions">
                  <button type="button" className="btn" onClick={() => setConfirming(null)}>
                    Cancel
                  </button>
                  <button type="button" className="btn danger" disabled={revoking} onClick={() => void onRevoke(k.id)}>
                    {revoking ? 'Revoking…' : 'Revoke'}
                  </button>
                </div>
              ) : (
                <button type="button" className="btn danger-outline" onClick={() => setConfirming(k.id)}>
                  Revoke
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
