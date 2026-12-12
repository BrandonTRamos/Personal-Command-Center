import { defineFunction } from '@aws-amplify/backend'

export const decision = defineFunction({
  name: 'decision',
  entry: './handler.ts',
  timeoutSeconds: 10,
  resourceGroupName: 'data',
})
