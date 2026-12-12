import { createHmac } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { decisionState } from '../../../src/lib/briefDay'
import { isISODate } from '../../../src/lib/dates'
import type { Decision } from '../../../src/data/types'

export type DecisionRecord = Decision & { requestKey: string; requestDate?: string }
type NewDecision = Pick<DecisionRecord, 'id' | 'requestKey' | 'requestDate' | 'source' | 'text' | 'choices' | 'links' | 'expiresAt'>
export type DecisionStore = {
  /** Conditional insert. False means the original row already exists. */
  create(input: NewDecision): Promise<boolean>
  get(id: string): Promise<DecisionRecord | undefined>
  list(): Promise<DecisionRecord[]>
}

// Only this request holds the owner secret. The stored ID binds the owner to this
// particular request key without putting a reusable owner identifier in AppSync.
export function decisionOwner(token: string) {
  const owner = createHmac('sha256', token).update('command-center:decision-owner:v1').digest()
  return (requestKey: string) => createHmac('sha256', owner).update(requestKey).digest('base64url')
}

const WEEK = 7 * 86_400_000

export function agentDecisions(rows: DecisionRecord[], idFor: ReturnType<typeof decisionOwner>) {
  const now = new Date()
  return rows
    .filter(row => row.id === idFor(row.requestKey))
    .map(row => ({ row, ...decisionState(row, now) }))
    .filter(({ status, at }) => status === 'pending' || status === 'snoozed' || at > now.getTime() - WEEK)
    .sort((a, b) => b.at - a.at || a.row.id.localeCompare(b.row.id))
    .map(({ row, status }) => {
      const { id, requestKey, text, choices, expiresAt } = row
      const result = { id, requestKey, text, choices, expiresAt, status }
      if (status === 'snoozed') return { ...result, snoozedUntil: row.snoozedUntil }
      if (status !== 'answered') return result
      const choice = choices.find(c => c.id === row.choiceId)
      if (!choice) throw new Error('Saved answer does not match an offered choice')
      return { ...result, choiceId: choice.id, choiceLabel: choice.label, answeredAt: row.answeredAt }
    })
}

export class DecisionError extends Error {}

export async function postDecision(store: DecisionStore, input: NewDecision) {
  const now = Date.now()
  const at = Date.parse(input.expiresAt)
  const valid = at > now && at <= now + WEEK
  if (valid && await store.create(input)) return { id: input.id }

  // A concurrent insert may have won, or this may be a retry after expiry.
  // Compare only the normalized request. Ignore later actions and the agent's display name.
  let original = await store.get(input.id)
  // AppSync's generated get uses an eventually consistent query. After a
  // conditional conflict the row is known to exist, so allow it to catch up.
  for (const delay of [25, 100, 250]) {
    if (original || !valid) break
    await new Promise(resolve => setTimeout(resolve, delay))
    original = await store.get(input.id)
  }
  if (!original) {
    if (!valid) throw new DecisionError('expires_at must be in the future, at most seven days away')
    throw new Error('Could not read the existing question')
  }
  if (original.requestKey !== input.requestKey || original.requestDate !== input.requestDate ||
      original.text !== input.text || original.expiresAt !== input.expiresAt ||
      !isDeepStrictEqual(original.choices, input.choices) ||
      !isDeepStrictEqual(original.links ?? [], input.links ?? [])) {
    throw new DecisionError('This request_key is already in use for a different question')
  }
  return { id: original.id }
}

const identifier = /^[A-Za-z0-9_-]{1,64}$/
function checkedId(value: unknown, field: string) {
  if (typeof value !== 'string' || !identifier.test(value)) {
    throw new DecisionError(`${field} needs 1–64 letters, digits, hyphens or underscores`)
  }
  return value
}

function fields(value: unknown, allowed: string[]): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.keys(value).every(key => allowed.includes(key))
}

// Date.parse alone accepts zone-less times and normalizes impossible days.
const zoned = /^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/
function deadline(value: unknown) {
  if (typeof value !== 'string' || !zoned.test(value) || !isISODate(value.slice(0, 10))) {
    throw new DecisionError('expires_at needs an absolute ISO date and time with Z or a time zone offset')
  }
  return new Date(value).toISOString()
}

export function decisionRequest(value: unknown) {
  if (!fields(value, ['request_key', 'choices', 'expires_at'])) {
    throw new DecisionError('decision must contain only request_key, choices and expires_at')
  }
  const requestKey = checkedId(value.request_key, 'request_key')
  if (!Array.isArray(value.choices) || value.choices.length < 2 || value.choices.length > 4) {
    throw new DecisionError('Give two to four choices')
  }
  const choices = value.choices.map(choice => {
    if (!fields(choice, ['id', 'label']) || typeof choice.label !== 'string') {
      throw new DecisionError('Each choice needs an id and a plain-text label')
    }
    const label = choice.label.trim()
    if (!label || label.length > 60) throw new DecisionError('Choice labels need 1–60 characters')
    return { id: checkedId(choice.id, 'choice id'), label }
  })
  if (new Set(choices.map(c => c.id)).size !== choices.length ||
      new Set(choices.map(c => c.label.toLowerCase())).size !== choices.length) {
    throw new DecisionError('Choice IDs and labels must each be unique')
  }
  return { requestKey, choices, expiresAt: deadline(value.expires_at) }
}
