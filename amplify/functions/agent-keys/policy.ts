// Shared by the MCP endpoint, key management and Settings. No AWS or Node dependencies.
export const TOOL_SCOPES = [
  'add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order',
  'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'record_house_service', 'book_house', 'get_today', 'publish_briefing',
  'record_balance', 'get_net_worth',
] as const
export type ToolScope = (typeof TOOL_SCOPES)[number]
/**
 * Tools a key gets only when Brandon ticks them (the Net worth tools). Every "all tools" default leaves them out: a key
 * made without a list, Settings' new-key form, the terminal script and an old-style key given its permissions on first use.
 */
export const OPT_IN_SCOPES: readonly ToolScope[] = ['record_balance', 'get_net_worth']
/** What a key holds when no list is given: every tool except the opt-in ones. */
export const DEFAULT_SCOPES: readonly ToolScope[] = TOOL_SCOPES.filter((scope) => !OPT_IN_SCOPES.includes(scope))
/** Every tool when legacy keys were migrated, before the notes tools existed; a migrated key holds at least these. */
const LEGACY_SCOPES: readonly ToolScope[] = ['add_summary', 'add_task', 'get_today', 'publish_briefing']
export const KEY_LIFETIME_MS = 90 * 24 * 60 * 60_000
export const LEGACY_GRACE_MS = 30 * 24 * 60 * 60_000

export class ScopeError extends Error {}
export class RateLimitError extends Error {
  readonly retryAfter: number
  constructor(retryAfter: number) {
    super('Rate limit exceeded')
    this.retryAfter = retryAfter
  }
}

export function normalizeScopes(value: unknown): ToolScope[] {
  if (value === undefined) return [...DEFAULT_SCOPES]
  if (!Array.isArray(value) || value.length === 0 || value.some((scope) => !TOOL_SCOPES.includes(scope)) || new Set(value).size !== value.length) {
    throw new ScopeError('Choose at least one valid tool permission, without duplicates.')
  }
  return [...value] as ToolScope[]
}

export function newKeyPolicy(scopes: unknown, now: number) {
  return { scopes: normalizeScopes(scopes), expiresAt: new Date(now + KEY_LIFETIME_MS).toISOString() }
}

type PolicyInput = { scopes?: unknown; expiresAt?: unknown; legacyGraceStartedAt?: unknown }
type KeyPolicy =
  | { kind: 'legacy' | 'invalid' }
  | { kind: 'active'; scopes: ToolScope[]; expiresAt: string; rotationNeeded: boolean }

const timestamp = (value: unknown): value is string => typeof value === 'string' &&
  Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value

/** Only old rows with no security fields get a grace period; broken or partially written policy never grants access. */
export function keyPolicy(input: PolicyInput, now: number): KeyPolicy {
  if (input.scopes === undefined && input.expiresAt === undefined && input.legacyGraceStartedAt === undefined) return { kind: 'legacy' }
  if (input.scopes === undefined || !timestamp(input.expiresAt) || Date.parse(input.expiresAt) <= now) return { kind: 'invalid' }
  let scopes: ToolScope[]
  try {
    scopes = normalizeScopes(input.scopes)
  } catch {
    return { kind: 'invalid' }
  }
  const rotationNeeded = input.legacyGraceStartedAt !== undefined
  if (rotationNeeded && (!timestamp(input.legacyGraceStartedAt) ||
    Date.parse(input.expiresAt) !== Date.parse(input.legacyGraceStartedAt) + LEGACY_GRACE_MS ||
    LEGACY_SCOPES.some((scope) => !scopes.includes(scope)))) return { kind: 'invalid' }
  return { kind: 'active', scopes, expiresAt: input.expiresAt, rotationNeeded }
}
