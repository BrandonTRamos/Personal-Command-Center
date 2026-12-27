import { availableParallelism } from 'node:os'
import { configDefaults, defineConfig } from 'vitest/config'

// Tests write times for the app's timezone (APP_TIMEZONE in the functions' resource.ts), so run them in it.
process.env.TZ = 'America/New_York'

export default defineConfig({
  test: {
    // Scope discovery to maintained code and let Vitest recognize test names and module extensions.
    include: configDefaults.include.map((pattern) => `{src,amplify,scripts}/${pattern}`),
    allowOnly: false,
    expect: { requireAssertions: true },
    environment: 'node',
    // Several agents share Brandon's computer, and Vitest alone would start a worker on all but one of its cores.
    // Those crowd out each other's timing tests. 5 take a little longer. A build machine with few cores isn't affected.
    maxWorkers: Math.min(5, Math.max(1, availableParallelism() - 1)),
    // Some tests start programs or build the backend, which can pass Vitest's 5 seconds on a busy machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // rrule's CommonJS build has no named exports for Node's ESM loader; let Vite load its ESM build instead.
    server: { deps: { inline: ['rrule'] } },
  },
})
