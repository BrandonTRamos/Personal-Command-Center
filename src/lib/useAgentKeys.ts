import { useCallback, useEffect, useState } from 'react'
import { backendConfigured, client } from './backend'

export type AgentKeyInfo = {
  /** The key's SHA-256 hash; the key itself is never stored. */
  id: string
  agent: string
  createdAt: string | null
  lastUsedAt: string | null
  revokedAt: string | null
}

export type AgentKeysApi = {
  /** Null while loading. */
  keys: AgentKeyInfo[] | null
  error: string | null
  revoke: (id: string) => Promise<void>
}

function useLocalKeys(): AgentKeysApi {
  const [keys, setKeys] = useState<AgentKeyInfo[]>(() => {
    const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString()
    return [
      { id: 'demo-a1b2c3', agent: 'Grokbot', createdAt: ago(30), lastUsedAt: ago(2), revokedAt: null },
      { id: 'demo-d4e5f6', agent: 'Inbox agent', createdAt: ago(200), lastUsedAt: null, revokedAt: null },
    ]
  })
  const revoke = async (id: string) =>
    setKeys((prev) => prev.map((k) => (k.id === id ? { ...k, revokedAt: new Date().toISOString() } : k)))
  return { keys, error: null, revoke }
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

  return { keys, error, revoke }
}

/** MCP agent keys, for Settings > Agent keys. */
export const useAgentKeys = backendConfigured ? useBackendKeys : useLocalKeys
