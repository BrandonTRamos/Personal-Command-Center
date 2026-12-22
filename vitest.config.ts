import { defineConfig } from 'vitest/config'

// Tests write times for the app's timezone (APP_TIMEZONE in the functions' resource.ts), so run them in it.
process.env.TZ = 'America/New_York'

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'amplify/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
    // Some tests start programs or build the backend, which can pass Vitest's 5 seconds on a busy machine.
    testTimeout: 30_000,
    hookTimeout: 30_000,
    // rrule's CommonJS build has no named exports for Node's ESM loader; let Vite load its ESM build instead.
    server: { deps: { inline: ['rrule'] } },
  },
})
