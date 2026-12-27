// The browser checks a pull request must pass, in Chromium on demo and made-up data: `npm run check:browser`, on a
// machine and in the `Checks` job (.github/workflows/ci.yml). `npm run check:browser tasks` runs only that one.
// Before adding one, make sure it passes 10 times in a row on GitHub: a check that fails now and then blocks every merge.
// The other browser checks are run by hand (docs/reference/testing.md).
import { runNamedChecks, type Check } from './check-runner.ts'

const CHECKS: Check[] = [
  { name: 'today', run: 'node scripts/radar/today.mjs short' },
  // Only the current app: the comparison with the old one needs its commit and twice the time.
  { name: 'tasks', run: "node scripts/radar/calendar-tasks.mjs 'Tasks$'" },
  // Every page in Light and Dark, on the phone and the computer. It takes under a minute, so none of it is left out.
  { name: 'shared-look', run: 'node scripts/radar/shared-rules.mjs' },
  { name: 'briefing-security', run: 'npm run --silent test:browser' },
  { name: 'live-lists', run: 'node scripts/radar/live-lists.mjs' },
  { name: 'calendar-reader', run: 'node scripts/radar/review.mjs' },
  { name: 'phone-targets', run: 'node scripts/radar/phone-targets.mjs --short' },
  { name: 'note-columns', run: 'node scripts/radar/briefings-notes.mjs --columns' },
  { name: 'tab-gestures', run: 'node scripts/radar/tab-glass.mjs --gestures' },
  { name: 'cost-days', run: 'node scripts/radar/07-cost-days.mjs --narrow' },
]

process.env.CURRENT = '1'
process.env.BROWSER = 'chromium'
await runNamedChecks(CHECKS, 3)
