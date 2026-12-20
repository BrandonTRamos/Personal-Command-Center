// Read-only check of the backend's Lambda runtimes, before a deploy.
//
// Builds (synthesizes) the backend locally the way the pipeline does for production's
// `main` branch, lists every Lambda function's CloudFormation identity and runtime, and
// fails, naming them, if any is on a Node.js older than BACKEND_NODE_VERSION
// (amplify/runtime/runtime.ts). It deploys nothing and makes no AWS calls: AWS
// credentials are taken out of the build's environment. Run it for the next Node.js
// upgrade, or for any change that could affect functions' runtimes (a new function, an
// Amplify or CDK upgrade). Takes about a minute (bundling).
//
//   npx tsx scripts/lambda-runtimes-check.ts [--repo <checkout>] [--out <folder>]
//       Build <checkout> (default: this one) into <folder> (default: a new temp folder;
//       never inside a checkout), then list and check it.
//   npx tsx scripts/lambda-runtimes-check.ts --list <folder>
//       List and check a folder built earlier.
//   npx tsx scripts/lambda-runtimes-check.ts --compare <before folder> <after folder>
//       List both builds' functions and every difference between their templates.
//
// To see what a branch would change, build both from the same folder: make a temporary
// `git worktree add --detach <folder> origin/main` outside this checkout and
// `npx -y npm@10 ci` in it, build it with --repo <folder>, `git checkout --detach <branch>`
// there and build it again, then --compare the two output folders and remove the
// worktree. Builds from different folders also differ in every function's Code.S3Key:
// the bundled code is the same, but its source map records the path to the checkout.
// As a by-product the build writes the checkout's .amplify/generated/env files
// (gitignored), which the backend type check needs locally.
// Rules: amplify/runtime/templates.ts (tested in templates.test.ts).

import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { BACKEND_NODE_VERSION } from '../amplify/runtime/runtime'
import {
  differenceLine,
  functionLine,
  functionsOnOlderNode,
  lambdaFunctions,
  runtimeText,
  templateDifferences,
  type Templates,
} from '../amplify/runtime/templates'

/** Production's backend identity (Amplify app d2bie18ezxg8tg, branch main), as the pipeline gives it. */
const PRODUCTION_CONTEXT = {
  'amplify-backend-namespace': 'd2bie18ezxg8tg',
  'amplify-backend-name': 'main',
  'amplify-backend-type': 'branch',
}

/** Environment variables that could let the build reach AWS; removed from it. */
const AWS_ACCESS = [
  'AWS_PROFILE',
  'AWS_DEFAULT_PROFILE',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'AWS_SECURITY_TOKEN',
  'AWS_WEB_IDENTITY_TOKEN_FILE',
  'AWS_ROLE_ARN',
  'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI',
  'AWS_CONTAINER_CREDENTIALS_FULL_URI',
]

const thisRepo = resolve(dirname(fileURLToPath(import.meta.url)), '..')

function fail(message: string): never {
  console.error(message)
  process.exit(2)
}

function inside(folder: string, parent: string): boolean {
  const path = relative(parent, folder)
  return path === '' || (!path.startsWith('..') && !isAbsolute(path))
}

/** Every top-level `*.template.json` in a build folder, parsed, by file name. */
function readTemplates(folder: string): Templates {
  if (!existsSync(folder)) fail(`No such folder: ${folder}`)
  const names = readdirSync(folder).filter((name) => name.endsWith('.template.json'))
  if (!names.length) fail(`No *.template.json files in ${folder}: is it a build folder?`)
  return Object.fromEntries(names.map((name) => [name, JSON.parse(readFileSync(join(folder, name), 'utf8'))]))
}

function build(repo: string, out: string): void {
  if (!existsSync(join(repo, 'amplify', 'backend.ts'))) fail(`No amplify/backend.ts in ${repo}`)
  if (inside(out, repo) || inside(out, thisRepo))
    fail(`Refusing to build into ${out}: it is inside a checkout. Use a folder outside the repo.`)
  if (existsSync(out) && readdirSync(out).some((name) => name.endsWith('.template.json')))
    fail(`${out} already holds a build. Use an empty folder.`)

  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CDK_CONTEXT_JSON: JSON.stringify(PRODUCTION_CONTEXT),
    CDK_OUTDIR: out,
  }
  for (const name of AWS_ACCESS) delete env[name]
  Object.assign(env, {
    AWS_CONFIG_FILE: '/dev/null',
    AWS_SHARED_CREDENTIALS_FILE: '/dev/null',
    AWS_EC2_METADATA_DISABLED: 'true',
  })

  console.log(`Building the backend of ${repo} as production's main branch into ${out} (nothing is deployed)…`)
  const result = spawnSync('npx', ['tsx', 'amplify/backend.ts'], {
    cwd: repo,
    env,
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  if (result.status !== 0) fail(`The build failed (exit ${result.status ?? result.signal}).`)
}

/** Prints a build's functions and how many are on each runtime. */
function list(label: string, templates: Templates): void {
  const functions = lambdaFunctions(templates)
  const width = Math.max(...functions.map((fn) => fn.identity.length))
  console.log(`\n${label}: ${functions.length} Lambda functions`)
  for (const fn of functions) console.log(`  ${functionLine(fn, width)}`)
  const counts = new Map<string, number>()
  for (const fn of functions) counts.set(runtimeText(fn), (counts.get(runtimeText(fn)) ?? 0) + 1)
  console.log(`  By runtime: ${[...counts].map(([runtime, count]) => `${count} ${runtime}`).join(', ')}`)
}

/** Lists a build and fails, naming them, if any function is on an older Node.js. */
function check(folder: string): void {
  const templates = readTemplates(folder)
  list(folder, templates)
  const older = functionsOnOlderNode(lambdaFunctions(templates), BACKEND_NODE_VERSION)
  if (older.length) {
    console.error(`\nFAIL: ${older.length} on a Node.js older than ${BACKEND_NODE_VERSION}:`)
    for (const fn of older) console.error(`  ${functionLine(fn)}`)
    process.exit(1)
  }
  console.log(`\nOK: no function is on a Node.js older than ${BACKEND_NODE_VERSION}.`)
}

function compare(beforeFolder: string, afterFolder: string): void {
  const before = readTemplates(beforeFolder)
  const after = readTemplates(afterFolder)
  list(`Before (${beforeFolder})`, before)
  list(`After (${afterFolder})`, after)
  const differences = templateDifferences(before, after)
  console.log(`\n${differences.length} differences between the templates:`)
  for (const difference of differences) console.log(`  ${differenceLine(difference)}`)
}

const args = process.argv.slice(2)
const option = (name: string) => {
  const index = args.indexOf(name)
  return index === -1 ? undefined : args[index + 1]
}

if (args[0] === '--compare') {
  if (args.length !== 3) fail('Usage: --compare <before folder> <after folder>')
  compare(resolve(args[1]), resolve(args[2]))
} else if (args[0] === '--list') {
  if (args.length !== 2) fail('Usage: --list <folder>')
  check(resolve(args[1]))
} else {
  const known = new Set(['--repo', '--out'])
  for (let index = 0; index < args.length; index += 2)
    if (!known.has(args[index]) || args[index + 1] === undefined)
      fail(`Unknown or incomplete argument: ${args[index]}. See the top of scripts/lambda-runtimes-check.ts.`)
  const repo = resolve(option('--repo') ?? thisRepo)
  const out = resolve(option('--out') ?? mkdtempSync(join(tmpdir(), 'lambda-runtimes-')))
  build(repo, out)
  check(out)
}
