import { execFileSync, spawnSync } from 'node:child_process'
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

let folder: string
let repo: string
let env: NodeJS.ProcessEnv

const git = (...args: string[]) => execFileSync('git', args, { cwd: repo, env, stdio: 'pipe' }).toString()
const setup = () => spawnSync('bash', ['scripts/setup-graphify.sh'], { cwd: repo, env, encoding: 'utf8' })
function commit(file: string): void {
  writeFileSync(join(repo, file), file)
  git('add', '.')
  git('commit', '-qm', file)
}
/** How many times the graph was refreshed while this ran. */
function refreshes(work: () => void): number {
  const log = join(folder, 'refreshes')
  writeFileSync(log, '')
  work()
  return readFileSync(log, 'utf8').split('\n').length - 1
}

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'setup-graphify-'))
  repo = join(folder, 'repo')
  mkdirSync(join(repo, 'scripts'), { recursive: true })
  mkdirSync(join(folder, 'bin'))
  // Stands in for graphify: notes each refresh and leaves a graph.
  const fake = join(folder, 'bin/graphify')
  writeFileSync(
    fake,
    `#!/bin/sh\necho x >> "${folder}/refreshes"\nmkdir -p graphify-out\ntouch graphify-out/graph.json\n`,
  )
  chmodSync(fake, 0o755)
  // Nothing of the machine's own git settings, nor of a git command these tests may run inside of.
  env = {
    PATH: `${join(folder, 'bin')}:${process.env.PATH}`,
    HOME: folder,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_SYSTEM: '/dev/null',
    GIT_AUTHOR_NAME: 'A',
    GIT_AUTHOR_EMAIL: 'a@example.com',
    GIT_COMMITTER_NAME: 'A',
    GIT_COMMITTER_EMAIL: 'a@example.com',
  }
  copyFileSync(join(import.meta.dirname, 'setup-graphify.sh'), join(repo, 'scripts/setup-graphify.sh'))
  git('init', '-q', '-b', 'main')
  writeFileSync(join(repo, '.gitignore'), 'graphify-out\n')
  commit('one')
  expect(setup().status).toBe(0)
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

describe('the refresh hook', () => {
  it('refreshes once for a commit, an amended commit, a switch and a merge', () => {
    expect(refreshes(() => commit('two'))).toBe(1)
    expect(refreshes(() => git('commit', '-q', '--amend', '-m', 'two again'))).toBe(1)
    expect(refreshes(() => git('checkout', '-q', '-b', 'side', 'HEAD~1'))).toBe(1)
    commit('side')
    git('checkout', '-q', 'main')
    expect(refreshes(() => git('merge', '-q', 'side', '-m', 'merge'))).toBe(1)
  })

  it('refreshes once for a whole rebase', () => {
    git('checkout', '-q', '-b', 'side')
    for (const file of ['x', 'y', 'z']) commit(file)
    git('checkout', '-q', 'main')
    commit('two')
    git('checkout', '-q', 'side')
    expect(refreshes(() => git('rebase', '-q', 'main'))).toBe(1)
    expect(git('log', '--format=%s').split('\n').slice(0, 4)).toEqual(['z', 'y', 'x', 'two'])
  })

  it('leaves the graph alone for a restored file and a new branch, unless there is no graph', () => {
    writeFileSync(join(repo, 'one'), 'edit')
    expect(refreshes(() => git('checkout', '--', 'one'))).toBe(0)
    expect(refreshes(() => git('checkout', '-q', '-b', 'new'))).toBe(0)
    rmSync(join(repo, 'graphify-out'), { recursive: true })
    expect(refreshes(() => git('checkout', '-q', '-b', 'newer'))).toBe(1)
  })

  it('refreshes a new worktree', () => {
    expect(refreshes(() => git('worktree', 'add', '-q', join(folder, 'other')))).toBe(1)
    expect(existsSync(join(folder, 'other/graphify-out/graph.json'))).toBe(true)
  })
})

describe('setting up again', () => {
  const hook = () => join(repo, '.git/hooks/post-commit')
  const earlier = `#!/bin/sh
# Graphify worktree refresh
# Git runs these hooks at the root of the affected working tree.
export PATH="$PATH:$HOME/.local/bin"
if ! graphify update . </dev/null >/dev/null; then
  echo "Graphify refresh failed. Run graphify update . before querying." >&2
fi
exit 0
`
  it('replaces the hook an earlier version installed', () => {
    const current = readFileSync(hook(), 'utf8')
    writeFileSync(hook(), earlier)
    expect(setup().status).toBe(0)
    expect(readFileSync(hook(), 'utf8')).toBe(current)
  })

  it('leaves a hook someone changed as it is, and fails', () => {
    writeFileSync(hook(), `${earlier}# my own line\n`)
    expect(setup().status).toBe(1)
    expect(readFileSync(hook(), 'utf8')).toBe(`${earlier}# my own line\n`)
  })
})
