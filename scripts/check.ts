// Every check a pull request must pass, except the browser checks (check-browser.ts): `npm run check`, on a
// machine and in the `Checks` job (.github/workflows/ci.yml). `npm run check lint tests` runs only those, plus
// any they need.
// To add a check, add a line to CHECKS. How they run and what they print: check-runner.ts.
// Node runs this file itself, with no packages, so it can say when they aren't installed.
import { existsSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { packagesOutOfDate, parseInstalled, root, runNamedChecks, type Check, type Lockfile } from './check-runner.ts'

/** All code, and the settings beside it. Stylesheets hold no types. */
const CODE = ['amplify', 'src', 'scripts', ':(glob)*.ts', ':(glob)*.json', ':(exclude)*.css']

// The slowest come first, so they don't start last and hold up the end.
const CHECKS: Check[] = [
  // Half the cores, as the other checks run beside it, and never more than vitest.config.ts allows.
  { name: 'tests', run: `npm test --silent -- --maxWorkers=${Math.min(5, Math.ceil(availableParallelism() / 2))}` },
  // Builds the backend as production's, with no AWS access. It also writes .amplify/generated/env for backend-types.
  {
    name: 'runtimes',
    run: 'npx tsx scripts/lambda-runtimes-check.ts',
    // The backend can't import a screen or a component (.oxlintrc.json).
    reads: { files: [...CODE, ':(exclude)*.tsx'], makes: '.amplify/generated/env' },
  },
  // The deploy type-checks the backend too, and stops on any error: this finds it before the merge.
  // It keeps what it learned for the next run, which then checks again only what a change can affect.
  {
    name: 'backend-types',
    run: 'npx tsc --noEmit --incremental --tsBuildInfoFile node_modules/.tmp/tsconfig.amplify.tsbuildinfo -p amplify/tsconfig.json',
    after: ['runtimes'],
    reads: { files: CODE, generated: '.amplify/generated' },
  },
  // Not incremental: `tsc -b` then looks only at the app's own files, and passes with a type error in an amplify/ file they import.
  { name: 'app-types', run: 'npx tsc -b', reads: { files: CODE, generated: '.amplify/generated' } },
  { name: 'iphone-handoff', run: 'python3 -B scripts/iphone/receive_test.py', light: true },
  { name: 'format', run: 'npm run --silent format:check' },
  { name: 'lint', run: 'npm run --silent lint', light: true },
  { name: 'docs', run: 'npx tsx scripts/check-docs.ts', light: true },
  { name: 'colors', run: 'node scripts/check-colors.ts', light: true },
  { name: 'text', run: 'node scripts/check-text.ts', light: true },
]

/** Several agents share Brandon's computer, and the tests alone use up to 5 cores. */
const LIMIT = 3

const installed = join(root, 'node_modules/.package-lock.json') // Written by npm at the end of each install.
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lockfile
if (packagesOutOfDate(lock, existsSync(installed) ? parseInstalled(readFileSync(installed, 'utf8')) : undefined)) {
  console.error('The installed packages are missing or don’t match package-lock.json. Run: npm run packages')
  process.exitCode = 2
} else await runNamedChecks(CHECKS, LIMIT)
