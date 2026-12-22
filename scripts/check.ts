// Every check a pull request must pass, except the browser checks (check-browser.ts): `npm run check`, on a
// machine and in the `Checks` job (.github/workflows/ci.yml). `npm run check lint tests` runs only those, plus
// any they need.
// To add a check, add a line to CHECKS. How they run and what they print: check-runner.ts.
// Node runs this file itself, with no packages, so it can say when they aren't installed.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { packagesOutOfDate, runChecks, selectChecks, type Check, type Lockfile } from './check-runner.ts'

// The slowest come first, so they don't start last and hold up the end.
const CHECKS: Check[] = [
  // Half the cores: the other checks run beside it.
  { name: 'tests', run: 'npm test --silent -- --maxWorkers=50%' },
  // Builds the backend as production's, with no AWS access. It also writes .amplify/generated/env for backend-types.
  { name: 'runtimes', run: 'npx tsx scripts/lambda-runtimes-check.ts' },
  // The deploy type-checks the backend too, and stops on any error: this finds it before the merge.
  { name: 'backend-types', run: 'npx tsc --noEmit -p amplify/tsconfig.json', after: ['runtimes'] },
  { name: 'app-types', run: 'npx tsc -b' },
  { name: 'format', run: 'npm run --silent format:check' },
  { name: 'lint', run: 'npm run --silent lint' },
  { name: 'docs', run: 'npx tsx scripts/check-docs.ts' },
  { name: 'colors', run: 'node scripts/check-colors.ts' },
]

/** Several agents share Brandon's computer, and the tests alone use half its cores. */
const LIMIT = 3

process.chdir(resolve(import.meta.dirname, '..'))

const readLockfile = (path: string): Lockfile => JSON.parse(readFileSync(path, 'utf8'))

function stop(message: string): never {
  console.error(message)
  process.exit(2)
}

function select(): Check[] {
  try {
    return selectChecks(CHECKS, process.argv.slice(2))
  } catch (error) {
    return stop((error as Error).message)
  }
}

const checks = select()
// Written by npm at the end of each install.
const installed = 'node_modules/.package-lock.json'
if (packagesOutOfDate(readLockfile('package-lock.json'), existsSync(installed) ? readLockfile(installed) : undefined))
  stop('The installed packages are missing or don’t match package-lock.json. Run: npm ci')

const passed = await runChecks(checks, {
  limit: LIMIT,
  // The logs are gone when the job ends, so there all the output goes in the job's own log.
  full: process.env.GITHUB_ACTIONS === 'true',
  logs: join(process.cwd(), 'node_modules/.cache/checks'),
  print: (text) => console.log(text),
})
if (!passed) process.exitCode = 1
