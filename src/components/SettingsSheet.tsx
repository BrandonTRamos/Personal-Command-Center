import { useRef, useState, type SubmitEvent } from 'react'
import { REMINDER_OPTIONS, type NotifySettings } from '../../amplify/functions/notify/plan'
import { monthDay } from '../lib/dates'
import { ago } from '../lib/events'
import { useNow } from '../lib/now'
import { mcpUrl } from '../lib/backend'
import { useAgentKeys, type NewKey } from '../lib/useAgentKeys'
import { useNotificationSettings } from '../lib/useNotificationSettings'
import { useSheet } from '../lib/useSheet'
import { setThemePref, THEME_OPTIONS, useThemePref } from '../lib/theme'
import { NotifyToggle } from './NotifyToggle'
import { SignOutButton } from './SignOutButton'
import { DEFAULT_SCOPES, TOOL_SCOPES, type ToolScope } from '../../amplify/functions/agent-keys/policy'

/** Settings: appearance (this device's theme), notifications (this device, plus what's sent and when), MCP agent keys and sign-out. */
export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const sheetRef = useSheet(onClose)
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        ref={sheetRef}
        className="sheet wide settings-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="Settings"
        onClick={(e) => e.stopPropagation()}
      >
        <h2>Settings</h2>
        <AppearanceSection />
        <NotificationSection />
        <AgentKeySection />
        <SignOutButton />
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  )
}

/** System / Light / Dark, remembered on this device; it switches at once. */
function AppearanceSection() {
  const pref = useThemePref()
  return (
    <section className="settings-section" aria-label="Appearance">
      <h3>Appearance</h3>
      <div className="segmented three" role="group" aria-label="Appearance">
        {THEME_OPTIONS.map((o) => (
          <button key={o.value} type="button" aria-pressed={pref === o.value} onClick={() => setThemePref(o.value)}>
            {o.label}
          </button>
        ))}
      </div>
    </section>
  )
}

function NotificationSection() {
  const { settings, failed, retry, save } = useNotificationSettings()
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

      {failed ? (
        <div className="settings-row" role="alert">
          <div className="settings-hint">Couldn't load your notification settings.</div>
          <button type="button" className="btn" onClick={retry}>
            Try again
          </button>
        </div>
      ) : current === null ? (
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
          <div className="settings-row">
            <label className="switch-label">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={current.ordersEnabled}
                onChange={(e) => change({ ordersEnabled: e.target.checked })}
              />
              Order updates
            </label>
          </div>
          <div className="settings-row">
            <label className="switch-label">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={current.researchEnabled}
                onChange={(e) => change({ researchEnabled: e.target.checked })}
              />
              Research and answers
            </label>
          </div>
          <div className="settings-row">
            <label className="switch-label">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={current.bookingsEnabled}
                onChange={(e) => change({ bookingsEnabled: e.target.checked })}
              />
              Bookings
            </label>
          </div>
          <div className="settings-row">
            <label className="switch-label">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={current.buildsEnabled}
                onChange={(e) => change({ buildsEnabled: e.target.checked })}
              />
              Failed builds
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

/** Demo mode has no deployed endpoint; a stand-in keeps the layout the same. */
const MCP_URL = new URL('/mcp', mcpUrl ?? 'https://example.lambda-url.us-east-1.on.aws/').href
const SCOPE_LABELS: Record<ToolScope, string> = {
  add_summary: 'Add brief items', add_task: 'Add tasks', add_note: 'Add notes', get_research_requests: 'Read notes to research',
  get_house: 'Read house maintenance', add_house: 'Add house maintenance', update_house: 'Edit house maintenance', house_action: 'Complete or archive house maintenance', postpone_house: 'Postpone house maintenance',
  get_home_profile: 'Read the Home profile', save_home_fact: 'Add, edit or remove Home facts', save_vendor: 'Add, edit or remove Vendors', record_house_service: 'Record service details on house history', book_house: 'Book house jobs (To book, Booked)',
  post_research: 'Post research findings', get_orders: 'Read orders', add_order: 'Add orders', update_order: 'Update orders',
  get_today: 'Read today’s brief and tasks', publish_briefing: 'Publish briefings',
  record_balance: 'Record net worth balances (no amounts shown)',
  get_net_worth: 'Read net worth figures and holdings (totals, balances, history)',
}
const expiryDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })

/** A read-only value with a Copy button; the text can also be selected by hand if copying is blocked. */
function CopyField({ label, value }: { label: string; value: string }) {
  const input = useRef<HTMLInputElement>(null)
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value)
    } catch {
      // Older browsers or a denied permission: fall back to selecting the text and the legacy copy command.
      input.current?.select()
      document.execCommand('copy')
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }
  return (
    <div className="copy-field">
      <span className="copy-label">{label}</span>
      <div className="copy-row">
        <input
          ref={input}
          className="field copy-value"
          readOnly
          value={value}
          aria-label={label}
          onFocus={(e) => e.currentTarget.select()}
        />
        <button type="button" className="btn copy-btn" onClick={() => void copy()}>
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}

/** Shown once, right after a key is made: copy it now, it can't be shown again. */
function NewKeyPanel({ made, onDone }: { made: NewKey; onDone: () => void }) {
  return (
    <div className="key-new" role="status">
      <div className="settings-label">New key for {made.agent}</div>
      <p className="settings-hint">
        Copy it now and give it to the agent with the MCP URL. It can't be shown again; if it's lost, revoke it and make
        another.
      </p>
      <CopyField label="API key" value={made.key} />
      <p className="settings-hint">
        The agent sends it as <code>Authorization: Bearer &lt;key&gt;</code>.
      </p>
      <p className="settings-hint">
        {made.expiresAt ? `Expires ${expiryDate(made.expiresAt)}. ` : ''}
        Permissions: {made.scopes.map((scope) => SCOPE_LABELS[scope]).join(', ')}.
      </p>
      <button type="button" className="btn primary" onClick={onDone}>
        Done, I've copied it
      </button>
    </div>
  )
}

/** Name the agent, then make its key. */
function NewKeyForm({
  onCreate,
  onCancel,
}: {
  onCreate: (agent: string, scopes: ToolScope[]) => Promise<string | null>
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState<ToolScope[]>([...DEFAULT_SCOPES])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const submit = async (e: SubmitEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true)
    setError(await onCreate(name, scopes))
    setBusy(false)
  }
  return (
    <form className="key-new" onSubmit={(e) => void submit(e)}>
      <label className="field-label">
        Agent name
        <input
          className="field"
          value={name}
          maxLength={40}
          autoFocus
          placeholder="e.g. Inbox agent"
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <p className="settings-hint">Shown as the source on the brief items, tasks and briefings it adds.</p>
      <fieldset className="key-scopes">
        <legend className="settings-label">Tool permissions</legend>
        {TOOL_SCOPES.map((scope) => (
          <label className="settings-row switch-label" key={scope}>
            <input type="checkbox" checked={scopes.includes(scope)} onChange={(e) => setScopes((current) =>
              e.target.checked ? [...current, scope] : current.filter((value) => value !== scope))} />
            {SCOPE_LABELS[scope]}
          </label>
        ))}
      </fieldset>
      <p className="settings-hint">Choose only what this agent needs. Keys expire after 90 days.</p>
      {error && <p className="settings-error">{error}</p>}
      <div className="key-actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary" disabled={busy || !name.trim() || scopes.length === 0}>
          {busy ? 'Creating…' : 'Create key'}
        </button>
      </div>
    </form>
  )
}

function AgentKeySection() {
  const { keys, error, create, revoke, deleteRevoked } = useAgentKeys()
  const [confirming, setConfirming] = useState<string | null>(null)
  const [revoking, setRevoking] = useState(false)
  const [clearing, setClearing] = useState<'confirm' | 'busy' | null>(null)
  const revokedCount = keys?.filter((k) => k.revokedAt).length ?? 0
  const [adding, setAdding] = useState(false)
  const [made, setMade] = useState<NewKey | null>(null)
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

  const onDeleteRevoked = async () => {
    setClearing('busy')
    try {
      await deleteRevoked()
    } finally {
      setClearing(null)
    }
  }

  /** Resolves to an error to show in the form, or null once the key is made. */
  const onCreate = async (agent: string, scopes: ToolScope[]) => {
    const result = await create(agent, scopes)
    if ('error' in result) return result.error
    setAdding(false)
    setMade(result)
    return null
  }

  return (
    <section className="settings-section" aria-label="Agent keys">
      <h3>Agent keys</h3>
      <p className="settings-hint">
        Agents such as Grokbot connect to this MCP URL, each with its own key. Revoking a key stops it working
        immediately.
      </p>
      <CopyField label="MCP URL" value={MCP_URL} />
      {made ? (
        <NewKeyPanel made={made} onDone={() => setMade(null)} />
      ) : adding ? (
        <NewKeyForm onCreate={onCreate} onCancel={() => setAdding(false)} />
      ) : (
        <button type="button" className="btn key-add" onClick={() => setAdding(true)}>
          New key
        </button>
      )}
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
                <div className="settings-hint">
                  {k.scopes.length ? k.scopes.map((scope) => SCOPE_LABELS[scope]).join(' · ') : 'Invalid permissions — replace this key'}
                </div>
                <div className={k.rotationNeeded || (k.expiresAt && new Date(k.expiresAt) <= now) ? 'settings-error' : 'settings-hint'}>
                  {k.rotationNeeded ? 'Rotation needed · ' : ''}
                  {k.expiresAt
                    ? `${new Date(k.expiresAt) <= now ? 'Expired' : 'Expires'} ${expiryDate(k.expiresAt)}`
                    : 'Legacy key: 30-day rotation window starts on its next use'}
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
      {revokedCount > 0 &&
        (clearing ? (
          <div className="key-clear">
            <p className="settings-hint">
              Delete {revokedCount === 1 ? '1 revoked key' : `${revokedCount} revoked keys`}? Revoked keys already
              don't work; this just removes them from the list.
            </p>
            <div className="key-actions">
              <button type="button" className="btn" disabled={clearing === 'busy'} onClick={() => setClearing(null)}>
                Cancel
              </button>
              <button type="button" className="btn danger" disabled={clearing === 'busy'} onClick={() => void onDeleteRevoked()}>
                {clearing === 'busy' ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn danger-outline key-add" onClick={() => setClearing('confirm')}>
            Delete revoked keys ({revokedCount})
          </button>
        ))}
    </section>
  )
}
