// Every check a pull request must pass, except the browser checks (check-browser.ts): `npm run check`, on a
// machine and in the `Checks` job (.github/workflows/ci.yml). `npm run check lint tests` runs only those, plus
// any they need.
// To add a check, add a line to CHECKS. How they run and what they print: check-runner.ts.
// Node runs this file itself, with no packages, so it can say when they aren't installed.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { packagesOutOfDate, parseInstalled, root, runNamedChecks, type Check, type Lockfile } from './check-runner.ts'

/** All code, and the settings beside it. Stylesheets hold no types. */
const CODE = ['amplify', 'src', 'scripts', ':(glob)*.ts', ':(glob)*.json', ':(exclude)*.css']

// The slowest come first, so they don't start last and hold up the end.
const CHECKS: Check[] = [
  // Half the cores: the other checks run beside it.
  { name: 'tests', run: 'npm test --silent -- --maxWorkers=50%' },
  // Builds the backend as production's, with no AWS access. It also writes .amplify/generated/env for backend-types.
  {
    name: 'runtimes',
    run: 'npx tsx scripts/lambda-runtimes-check.ts',
    // The backend can't import a screen or a component (.oxlintrc.json).
    reads: { files: [...CODE, ':(exclude)*.tsx'], makes: '.amplify/generated/env' },
  },
  // The deploy type-checks the backend too, and stops on any error: this finds it before the merge.
  {
    name: 'backend-types',
    run: 'npx tsc --noEmit -p amplify/tsconfig.json',
    after: ['runtimes'],
    reads: { files: CODE, generated: '.amplify/generated' },
  },
  { name: 'app-types', run: 'npx tsc -b', reads: { files: CODE, generated: '.amplify/generated' } },
  { name: 'format', run: 'npm run --silent format:check' },
  { name: 'lint', run: 'npm run --silent lint' },
  { name: 'docs', run: 'npx tsx scripts/check-docs.ts' },
  { name: 'colors', run: 'node scripts/check-colors.ts' },
  { name: 'text', run: 'node scripts/check-text.ts' },
]

/** Several agents share Brandon's computer, and the tests alone use half its cores. */
const LIMIT = 3

const installed = join(root, 'node_modules/.package-lock.json') // Written by npm at the end of each install.
const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8')) as Lockfile
if (packagesOutOfDate(lock, existsSync(installed) ? parseInstalled(readFileSync(installed, 'utf8')) : undefined)) {
  console.error('The installed packages are missing or don’t match package-lock.json. Run: npm ci')
  process.exitCode = 2
} else await runNamedChecks(CHECKS, LIMIT)
