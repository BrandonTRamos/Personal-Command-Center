// The browser checks a pull request must pass, in Chromium on demo and made-up data: `npm run check:browser`, on a
// machine and in the `Checks` job (.github/workflows/ci.yml). `npm run check:browser tasks` runs only that one.
// Before adding one, make sure it passes 10 times in a row on GitHub: a check that fails now and then blocks every merge.
// The other browser checks are run by hand (docs/reference/testing.md).
import { join, resolve } from 'node:path'
import { runChecks, selectChecks, type Check } from './check-runner.ts'

const CHECKS: Check[] = [
  { name: 'today', run: 'node scripts/radar/today.mjs short' },
  // Only the current app: the comparison with the old one needs its commit and twice the time.
  { name: 'tasks', run: "node scripts/radar/calendar-tasks.mjs 'Tasks$'" },
  { name: 'briefing-security', run: 'npm run --silent test:browser' },
]

process.chdir(resolve(import.meta.dirname, '..'))
process.env.CURRENT = '1'
process.env.BROWSER = 'chromium'

try {
  const passed = await runChecks(selectChecks(CHECKS, process.argv.slice(2)), {
    limit: 3,
    full: process.env.GITHUB_ACTIONS === 'true',
    logs: join(process.cwd(), 'node_modules/.cache/checks'),
    print: (text) => console.log(text),
  })
  if (!passed) process.exitCode = 1
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 2
}
