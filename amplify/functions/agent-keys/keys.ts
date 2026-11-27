import { createHash, randomBytes } from 'node:crypto'
import type { AttributeValue } from '@aws-sdk/client-dynamodb'
import { isFidelityFileName } from '../../../src/lib/netWorth'
import { keyPolicy } from './policy'

// Agent key rules shared by the agent-keys function (Settings > Agent keys) and its tests. Keys look like
// scripts/new-agent-key.sh makes them: "ccm_" and 43 URL-safe characters. Only the SHA-256 hash is ever stored;
// the MCP function hashes the bearer token the same way to look it up.

const AGENT_NAME = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,39}$/

export class KeyError extends Error {}

/**
 * The agent's name, trimmed: 1-40 letters, numbers, spaces, `.`, `_` or `-`, and not "Fidelity file" (any case). It
 * becomes the `source` on what it adds.
 */
export function agentName(raw: unknown): string {
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
  if (!AGENT_NAME.test(name)) {
    throw new KeyError('Agent name must be 1–40 characters: letters, numbers, spaces, . _ or -')
  }
  // What an agent adds carries its name, and "Fidelity file" already says a Balance came from Fidelity's file.
  if (isFidelityFileName(name)) throw new KeyError('“Fidelity file” is kept for Balances from Fidelity’s positions file. Pick another name.')
  return name
}

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex')

/** A new random key and the hash to store for it. */
export function newKey(): { key: string; hash: string } {
  const key = `ccm_${randomBytes(32).toString('base64url')}`
  return { key, hash: hashKey(key) }
}

/** Preserve malformed attributes as null, so absent and invalid policies cannot be confused. */
export function policyFromItem(item: Record<string, AttributeValue>, now: number) {
  return keyPolicy({
    scopes: item.scopes === undefined ? undefined : item.scopes.SS ?? null,
    expiresAt: item.expiresAt === undefined ? undefined : item.expiresAt.S ?? null,
    legacyGraceStartedAt: item.legacyGraceStartedAt === undefined ? undefined : item.legacyGraceStartedAt.S ?? null,
  }, now)
}
