import { defineFunction } from '@aws-amplify/backend'

/** Backs the listAgentKeys, createAgentKey and revokeAgentKey operations (Settings > Agent keys). */
export const agentKeys = defineFunction({
  name: 'agent-keys',
  entry: './handler.ts',
  timeoutSeconds: 15,
  resourceGroupName: 'data',
})
