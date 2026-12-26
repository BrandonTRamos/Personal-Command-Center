// Writes amplify_outputs.json for a signed iPhone build, from what the live Web
// app serves every visitor, so it needs no AWS credentials. Fails, writing
// nothing, when the Web app can't be read or holds no configuration, or the
// file is already here.
//
//   node scripts/iphone/fetchProductionOutputs.ts [--wait-until-deployed]
//
// --wait-until-deployed also waits until what the Web app serves shows that production,
// its backend included, is this commit, or differs from it in nothing deployed
// (see deployed.ts). It needs a checkout with its history.
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { readBuild } from './buildClient.ts'
import { outputsOfThisCommit, requireHistory } from './deployed.ts'
import { livePage, type Outputs } from './productionOutputs.ts'
import { newerPushWaiting } from './releaseInputs.ts'

const WEB_APP = 'https://main.d2bie18ezxg8tg.amplifyapp.com'
const OUTPUTS = 'amplify_outputs.json'
/** A deploy runs the tests, then the backend, then the frontend: about 5 to 20 minutes, longer when tables change. */
const WAIT_MS = 45 * 60_000
const RETRY_MS = 30_000

async function get(path: string): Promise<string> {
  const response = await fetch(new URL(path, WEB_APP), { cache: 'no-store', signal: AbortSignal.timeout(30_000) })
  if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`)
  return response.text()
}

const writeOutputs = (outputs: Outputs) => writeFileSync(OUTPUTS, JSON.stringify(outputs, null, 2))

/** The page of the Web app built here, which takes its configuration from the file. */
function pageBuiltWith(outputs: Outputs): Promise<string> {
  writeOutputs(outputs)
  return readBuild('production', (outDir) => readFileSync(join(outDir, 'index.html'), 'utf8'))
}

async function waitForThisCommit() {
  requireHistory('.')
  const deadline = Date.now() + WAIT_MS
  for (;;) {
    let problem: string
    try {
      writeOutputs(await outputsOfThisCommit({ repo: '.', get, pageBuiltWith }))
      return
    } catch (error) {
      problem = error instanceof Error ? error.message : String(error)
    }
    // Never left behind for a later step to build with.
    rmSync(OUTPUTS, { force: true })
    // Only the disposable push comparison may yield the queue. A real release must get its configuration.
    if (process.argv.includes('--for-push')) {
      let newer = false
      try {
        newer = newerPushWaiting()
      } catch {
        console.warn('Could not check for a newer push. Continuing the production wait.')
      }
      if (newer) {
        appendFileSync(process.env.GITHUB_OUTPUT!, 'decision=defer\n')
        process.exit(0)
      }
    }
    if (Date.now() > deadline)
      throw new Error(`${problem}. The wait is over. Has Amplify Hosting deployed this commit?`)
    console.log(`${problem}. Trying again in ${RETRY_MS / 1000} seconds.`)
    await sleep(RETRY_MS)
  }
}

// On a developer's machine that file is their sandbox's.
if (existsSync(OUTPUTS)) throw new Error(`${OUTPUTS} is already here, and would be overwritten`)

if (process.argv.includes('--wait-until-deployed')) {
  await waitForThisCommit()
  console.log(`Production is this commit, or differs from it in nothing deployed. Wrote ${OUTPUTS}.`)
} else {
  writeOutputs((await livePage(get)).outputs)
  console.log(`Wrote ${OUTPUTS} from the live Web app.`)
}
