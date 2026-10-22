import { defineFunction } from '@aws-amplify/backend'

/**
 * MCP endpoint for external agents (see server.ts). Exposed through a Function URL added in backend.ts.
 * Grouped with `data` because the data schema grants it access to the models (tasks, the brief, briefings).
 */
export const mcp = defineFunction({
  name: 'mcp',
  entry: './handler.ts',
  runtime: 22,
  timeoutSeconds: 20,
  memoryMB: 256,
  resourceGroupName: 'data',
  environment: {
    // Timezone used for "today" when an agent doesn't pass a date.
    APP_TIMEZONE: 'America/New_York',
  },
})
