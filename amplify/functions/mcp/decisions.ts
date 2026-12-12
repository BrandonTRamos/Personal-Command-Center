import { createHmac } from 'node:crypto'
import { pendingDecision } from '../../../src/lib/briefDay'
import { isISODate } from '../../../src/lib/dates'
import type { Decision } from '../../../src/data/types'

export type DecisionRecord = Decision & { requestKey: string }
export type DecisionStore = {
  /** Conditional insert. False means the original row already exists. */
  create(input: Omit<DecisionRecord, 'createdAt'>): Promise<boolean>
  list(): Promise<DecisionRecord[]>
}

// Only this request holds the owner secret. The stored ID binds the owner to this
// particular request key without putting a reusable owner identifier in AppSync.
export function decisionOwner(token: string) {
  const owner = createHmac('sha256', token).update('command-center:decision-owner:v1').digest()
  return (requestKey: string) => createHmac('sha256', owner).update(requestKey).digest('base64url')
}

export function agentDecisions(rows: DecisionRecord[], idFor: ReturnType<typeof decisionOwner>) {
  const now = new Date()
  const cutoff = now.getTime() - 7 * 86_400_000
  return rows
    .filter(row => row.id === idFor(row.requestKey))
    .flatMap(row => {
      const { id, requestKey, text, choices, expiresAt, answeredAt } = row
      const request = { id, requestKey, text, choices, expiresAt }
      if (pendingDecision(row, now)) return [{ ...request, status: 'pending' }]
      const choice = choices.find(c => c.id === row.choiceId)
      if (!answeredAt || !choice || Date.parse(answeredAt) <= cutoff) return []
      return [{ ...request, status: 'answered', choiceId: choice.id, choiceLabel: choice.label, answeredAt }]
    })
}

export class DecisionError extends Error {}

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
function deadline(value: unknown, now: number) {
  if (typeof value !== 'string' || !zoned.test(value) || !isISODate(value.slice(0, 10))) {
    throw new DecisionError('expires_at needs an absolute ISO date and time with Z or a time zone offset')
  }
  const at = Date.parse(value)
  if (!(at > now && at <= now + 7 * 86_400_000)) {
    throw new DecisionError('expires_at must be in the future, at most seven days away')
  }
  return new Date(at).toISOString()
}

export function decisionRequest(value: unknown, now = Date.now()) {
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
  return { requestKey, choices, expiresAt: deadline(value.expires_at, now) }
}
