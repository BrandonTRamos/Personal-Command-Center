import { useCallback, useEffect, useState } from 'react'
import { backendConfigured, client } from './backend'
import { DEFAULT_SCOPES, newKeyPolicy, TOOL_SCOPES, type ToolScope } from '../../amplify/functions/agent-keys/policy'

export type AgentKeyInfo = {
  id: string
  agent: string
  createdAt: string | null
  lastUsedAt: string | null
  revokedAt: string | null
  scopes: ToolScope[]
  expiresAt: string | null
}
export type NewKey = { agent: string; key: string; scopes: ToolScope[]; expiresAt: string | null }
export type AgentKeysApi = {
  keys: AgentKeyInfo[] | null
  error: string | null
  create: (agent: string, scopes?: ToolScope[]) => Promise<NewKey | { error: string }>
  revoke: (id: string) => Promise<void>
  deleteRevoked: () => Promise<void>
}

const readScopes = (raw?: readonly (string | null)[] | null) =>
  (raw ?? []).filter((s): s is ToolScope => TOOL_SCOPES.includes(s as ToolScope))

function useLocalKeys(): AgentKeysApi {
  const [keys, setKeys] = useState<AgentKeyInfo[]>(() => {
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
    return [
      {
        id: 'demo-a1b2c3',
        agent: 'Grokbot',
        createdAt: ago(30),
        lastUsedAt: ago(2),
        revokedAt: null,
        ...newKeyPolicy(undefined, Date.now() - 30 * 3_600_000),
      },
      {
        id: 'demo-0f9e8d',
        agent: 'Grokbot',
        createdAt: ago(300),
        lastUsedAt: ago(100),
        revokedAt: ago(30),
        ...newKeyPolicy(['add_summary', 'get_today'], Date.now()),
      },
      {
        id: 'demo-d4e5f6',
        agent: 'Inbox agent',
        createdAt: ago(200),
        lastUsedAt: null,
        revokedAt: null,
        ...newKeyPolicy(['add_summary', 'get_today'], Date.now()),
      },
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
      scopes: readScopes(k.scopes),
      expiresAt: k.expiresAt ?? null,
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
        agent: res.data.agent,
        key: res.data.key,
        expiresAt: res.data.expiresAt ?? null,
        scopes: readScopes(res.data.scopes ?? [...DEFAULT_SCOPES]),
      }
    } catch {
      return { error: navigator.onLine ? 'The key could not be created. Try again.' : "You're offline." }
    }
  }
  return { keys, error, create, revoke, deleteRevoked }
}

export const useAgentKeys = backendConfigured ? useBackendKeys : useLocalKeys
