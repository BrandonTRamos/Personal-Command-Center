import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runChecks, type Check } from './check-runner.ts'

let repo: string
const write = (file: string, text: string) => writeFileSync(join(repo, file), text)

beforeEach(() => {
  repo = mkdtempSync(join(tmpdir(), 'check-inputs-'))
  execFileSync('git', ['init', '-q'], { cwd: repo })
  for (const folder of ['src', 'made', 'node_modules']) mkdirSync(join(repo, folder))
  write('.gitignore', 'node_modules\nmade\nruns\nlogs\n')
  write('node_modules/.package-lock.json', '{}')
  write('src/a.ts', 'one')
  execFileSync('git', ['add', '.'], { cwd: repo })
})
afterEach(() => rmSync(repo, { recursive: true, force: true }))

const reads = { files: ['src', ':(exclude)*.css'], generated: 'made' }
const check = (more: Partial<Check> = {}): Check => ({ name: 'types', run: `echo x >> "${repo}/runs"`, reads, ...more })

/** Runs it, and returns how many times it has really run so far and what was printed. */
async function run(one: Check = check(), skipIn: string | undefined = repo) {
  const lines: string[] = []
  await runChecks([one], {
    limit: 1,
    full: false,
    logs: join(repo, 'logs'),
    skipIn,
    print: (text) => lines.push(text),
  })
  const file = join(repo, 'runs')
  return { runs: existsSync(file) ? readFileSync(file, 'utf8').split('\n').length - 1 : 0, lines }
}

describe('skipping a check', () => {
  it('skips one that passed on the same contents, and says so', async () => {
    expect((await run()).runs).toBe(1)
    expect(await run()).toEqual({ runs: 1, lines: ['✓ types (nothing it reads changed since it passed)'] })
  })

  it.each([
    ['a changed file', () => write('src/a.ts', 'two')],
    ['a new file git doesn’t know yet', () => write('src/b.ts', 'new')],
    ['a deleted file', () => rmSync(join(repo, 'src/a.ts'))],
    ['a generated file', () => write('made/env.ts', 'new')],
    ['other installed packages', () => write('node_modules/.package-lock.json', '{"packages":{}}')],
  ])('runs again after %s', async (_, change) => {
    await run()
    change()
    expect((await run()).runs).toBe(2)
  })

  it('ignores a file it doesn’t read', async () => {
    await run()
    write('src/a.css', 'new')
    write('notes.md', 'new')
    expect((await run()).runs).toBe(1)
  })

  it('runs again when its command changes, or what it makes is gone', async () => {
    await run()
    const other = check({ run: `echo y >> "${repo}/runs"` })
    expect((await run(other)).runs).toBe(2)
    expect((await run({ ...other, reads: { ...reads, makes: 'made/env' } })).runs).toBe(3)
  })

  it('never remembers a failure, or a pass on files that changed meanwhile', async () => {
    const failing = check({ run: `echo x >> "${repo}/runs"; exit 1` })
    await run(failing)
    expect((await run(failing)).runs).toBe(2)
    const editing = check({ run: `echo x >> "${repo}/runs"; echo x >> "${repo}/src/a.ts"` })
    await run(editing)
    expect((await run(editing)).runs).toBe(4)
  })

  it('always runs one that doesn’t say what it reads', async () => {
    await run(check({ reads: undefined }))
    expect((await run(check({ reads: undefined }))).runs).toBe(2)
  })
})
