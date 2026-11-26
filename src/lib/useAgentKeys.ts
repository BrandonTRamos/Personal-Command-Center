import { useCallback, useEffect, useState } from 'react'
import { backendConfigured, client } from './backend'
import { DEFAULT_SCOPES, newKeyPolicy, TOOL_SCOPES, type ToolScope } from '../../amplify/functions/agent-keys/policy'

export type AgentKeyInfo = {
  /** The key's SHA-256 hash; the key itself is never stored. */
  id: string
  agent: string
  createdAt: string | null
  lastUsedAt: string | null
  revokedAt: string | null
  scopes: ToolScope[]
  expiresAt: string | null
  rotationNeeded: boolean
}

/** A key just made: shown once in Settings, then gone (only its hash is stored). */
export type NewKey = { agent: string; key: string; scopes: ToolScope[]; expiresAt: string | null }

export type AgentKeysApi = {
  /** Null while loading. */
  keys: AgentKeyInfo[] | null
  error: string | null
  /** Makes a key for the agent; resolves to the key, or an error to show (e.g. a name that isn't allowed). */
  create: (agent: string, scopes?: ToolScope[]) => Promise<NewKey | { error: string }>
  revoke: (id: string) => Promise<void>
  /** Deletes every revoked key's record. */
  deleteRevoked: () => Promise<void>
}

function useLocalKeys(): AgentKeysApi {
  const [keys, setKeys] = useState<AgentKeyInfo[]>(() => {
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
    return [
      { id: 'demo-a1b2c3', agent: 'Grokbot', createdAt: ago(30), lastUsedAt: ago(2), revokedAt: null,
        scopes: [...DEFAULT_SCOPES], expiresAt: ago(-30 * 24), rotationNeeded: true },
      { id: 'demo-0f9e8d', agent: 'Grokbot', createdAt: ago(300), lastUsedAt: ago(100), revokedAt: ago(30),
        ...newKeyPolicy(['add_summary', 'get_today'], Date.now()), rotationNeeded: false },
      { id: 'demo-d4e5f6', agent: 'Inbox agent', createdAt: ago(200), lastUsedAt: null, revokedAt: null,
        ...newKeyPolicy(['add_summary', 'get_today'], Date.now()), rotationNeeded: false },
    ]
  })
  const revoke = async (id: string) =>
    setKeys((prev) => prev.map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k)))
  const create = async (agent: string, scopes?: ToolScope[]) => {
    const policy = newKeyPolicy(scopes, Date.now())
    const bytes = crypto.getRandomValues(new Uint8Array(32))
    const key = `ccm_${btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')}`
    const name = agent.trim()
    setKeys((prev) => [
      {
        id: `demo-${key.slice(-6)}`,
        agent: name,
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        revokedAt: null,
        ...policy,
        rotationNeeded: false,
      },
      ...prev,
    ])
    return { agent: name, key, ...policy }
  }
  const deleteRevoked = async () => setKeys((prev) => prev.filter((k) => !k.revokedAt))
  return { keys, error: null, create, revoke, deleteRevoked }
}

async function fetchKeys(): Promise<{ keys: AgentKeyInfo[] | null; error: string | null }> {
  const res = await client!.queries.listAgentKeys()
  if (res.errors?.length) return { keys: null, error: res.errors[0].message }
  const keys = (res.data ?? [])
    .filter((k): k is NonNullable<typeof k> => k !== null)
    .map((k) => ({
      id: k.id,
      agent: k.agent,
      createdAt: k.createdAt ?? null,
      lastUsedAt: k.lastUsedAt ?? null,
      revokedAt: k.revokedAt ?? null,
      scopes: (k.scopes ?? [...DEFAULT_SCOPES]).filter((scope): scope is ToolScope => TOOL_SCOPES.includes(scope as ToolScope)),
      expiresAt: k.expiresAt ?? null,
      rotationNeeded: k.rotationNeeded ?? !k.expiresAt,
    }))
  return { keys, error: null }
}

function useBackendKeys(): AgentKeysApi {
  const [keys, setKeys] = useState<AgentKeyInfo[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  const apply = useCallback((result: { keys: AgentKeyInfo[] | null; error: string | null }) => {
    setError(result.error)
    if (result.keys) setKeys(result.keys)
  }, [])

  useEffect(() => {
    let live = true
    void fetchKeys().then((result) => live && apply(result))
    return () => {
      live = false
    }
  }, [apply])

  const revoke = async (id: string) => {
    const res = await client!.mutations.revokeAgentKey({ id })
    if (res.errors?.length) return setError(res.errors[0].message)
    apply(await fetchKeys())
  }

  const deleteRevoked = async () => {
    try {
      const res = await client!.mutations.deleteRevokedAgentKeys()
      if (res.errors?.length) return setError(res.errors[0].message)
    } catch {
      return setError(navigator.onLine ? "Revoked keys couldn't be deleted. Try again." : "You're offline.")
    }
    apply(await fetchKeys())
  }

  const create = async (agent: string, scopes?: ToolScope[]) => {
    try {
      const res = await client!.mutations.createAgentKey({ agent, scopes })
      if (res.errors?.length || !res.data) return { error: res.errors?.[0]?.message ?? 'The key could not be created.' }
      apply(await fetchKeys())
      return {
        agent: res.data.agent, key: res.data.key, expiresAt: res.data.expiresAt ?? null,
        scopes: (res.data.scopes ?? [...DEFAULT_SCOPES]).filter((scope): scope is ToolScope => TOOL_SCOPES.includes(scope as ToolScope)),
      }
    } catch {
      return { error: navigator.onLine ? 'The key could not be created. Try again.' : "You're offline." }
    }
  }

  return { keys, error, create, revoke, deleteRevoked }
}

/** MCP agent keys, for Settings > Agent keys. */
export const useAgentKeys = backendConfigured ? useBackendKeys : useLocalKeys
