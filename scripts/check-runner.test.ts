import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { packagesOutOfDate, parseInstalled, runChecks, selectChecks, type Check } from './check-runner.ts'

let folder: string
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), 'check-runner-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

async function run(checks: Check[], options: { limit?: number; full?: boolean } = {}) {
  const lines: string[] = []
  const passed = await runChecks(checks, {
    limit: 4,
    full: false,
    logs: join(folder, 'logs'),
    print: (text) => lines.push(text),
    ...options,
  })
  return { passed, output: lines.join('\n') }
}

/** Waits for a file, so a check that needs another one running at the same time can say so. */
const waitFor = (file: string) => `while [ ! -e "${folder}/${file}" ]; do sleep 0.02; done`

describe('runChecks', () => {
  it('prints one line for a check that passes, without its output', async () => {
    const { passed, output } = await run([{ name: 'lint', run: 'echo all 400 files are fine' }])
    expect(passed).toBe(true)
    expect(output).toMatch(/^✓ lint \(\d+s\)$/)
  })

  it('still says what a passing check skipped', async () => {
    const { passed, output } = await run([{ name: 'docs', run: 'echo all fine; echo "Skipped: one rule"' }])
    expect(passed).toBe(true)
    expect(output).toMatch(/^✓ docs \(\d+s\)\nSkipped: one rule$/)
  })

  it('runs every check and reports each failure with its output and log', async () => {
    const { passed, output } = await run(
      [
        { name: 'lint', run: 'echo unused name; exit 1' },
        { name: 'types', run: 'echo wrong type >&2; exit 2' },
        { name: 'docs', run: 'true' },
      ],
      { limit: 1 },
    )
    expect(passed).toBe(false)
    expect(output).toContain('✗ lint failed (exit 1')
    expect(output).toContain('unused name')
    expect(output).toContain(join(folder, 'logs', 'lint.log'))
    expect(output).toContain('✗ types failed (exit 2')
    expect(output).toContain('wrong type')
    expect(output).toContain('✓ docs')
    expect(output).toMatch(/Failed: lint, types$/)
  })

  it('shortens a long failure to its start and end, and keeps all of it in the log', async () => {
    const { output } = await run([{ name: 'tests', run: 'echo first line; seq 100000 120000; echo last line; exit 1' }])
    expect(output.length).toBeLessThan(5000)
    expect(output).toContain('first line')
    expect(output).toContain('last line')
    expect(output).not.toContain('110000')
    expect(readFileSync(join(folder, 'logs', 'tests.log'), 'utf8')).toContain('110000')
  })

  it('prints everything when asked for full output, as in the job on GitHub', async () => {
    const { output } = await run(
      [
        { name: 'docs', run: 'echo docs are fine' },
        { name: 'tests', run: 'seq 100000 120000; exit 1' },
      ],
      { full: true },
    )
    expect(output).toContain('docs are fine')
    expect(output).toContain('110000')
  })

  it('runs checks side by side', async () => {
    const { passed } = await run([
      { name: 'a', run: `touch "${folder}/a"; ${waitFor('b')}` },
      { name: 'b', run: `touch "${folder}/b"; ${waitFor('a')}` },
    ])
    expect(passed).toBe(true)
  })

  it('runs no more at once than the limit', async () => {
    // mkdir fails when another check still holds the folder.
    const alone = `mkdir "${folder}/busy" && sleep 0.1 && rmdir "${folder}/busy"`
    const { passed } = await run(
      ['a', 'b', 'c'].map((name) => ({ name, run: alone })),
      { limit: 1 },
    )
    expect(passed).toBe(true)
  })

  it('starts a check after the one it needs, even when that one fails', async () => {
    const { output } = await run([
      { name: 'backend', run: `test -e "${folder}/env"`, after: ['runtimes'] },
      { name: 'runtimes', run: `sleep 0.1; touch "${folder}/env"; exit 1` },
    ])
    expect(existsSync(join(folder, 'env'))).toBe(true)
    expect(output).toContain('✓ backend')
    expect(output).toMatch(/Failed: runtimes$/)
  })
})

describe('selectChecks', () => {
  const checks: Check[] = [
    { name: 'lint', run: 'true' },
    { name: 'runtimes', run: 'true' },
    { name: 'backend', run: 'true', after: ['runtimes'] },
  ]
  const names = (wanted: string[]) => selectChecks(checks, wanted).map((check) => check.name)

  it('runs all of them when none is named', () => {
    expect(names([])).toEqual(['lint', 'runtimes', 'backend'])
  })
  it('runs only the named ones, plus any they need', () => {
    expect(names(['lint'])).toEqual(['lint'])
    expect(names(['backend'])).toEqual(['runtimes', 'backend'])
  })
  it('runs all but the ones after --except, plus any the rest need', () => {
    expect(names(['--except', 'runtimes', 'backend'])).toEqual(['lint'])
    expect(names(['--except', 'lint'])).toEqual(['runtimes', 'backend'])
    expect(names(['--except', 'runtimes'])).toEqual(['lint', 'runtimes', 'backend'])
    expect(() => names(['--except', 'lnt'])).toThrow('No check named "lnt"')
  })
  it('refuses a name it does not know and lists the ones it does', () => {
    expect(() => names(['lnt'])).toThrow('No check named "lnt". Checks: lint, runtimes, backend')
  })
})

describe('packagesOutOfDate', () => {
  const lock = {
    packages: {
      '': { version: '0.0.0' },
      'node_modules/react': { version: '19.3.1' },
      'node_modules/fsevents': { version: '2.3.3', optional: true },
    },
  }

  it('accepts packages that match, without optional ones for other systems', () => {
    expect(packagesOutOfDate(lock, { packages: { 'node_modules/react': { version: '19.3.1' } } })).toBe(false)
  })
  it('ignores packages bundled inside another one, which npm records unevenly', () => {
    const bundled = { ...lock.packages, 'node_modules/a/node_modules/b': { version: '1.0.0', inBundle: true } }
    const installed = { 'node_modules/react': { version: '19.3.1' } }
    expect(packagesOutOfDate({ packages: bundled }, { packages: installed })).toBe(false)
  })
  it('refuses nothing installed, a missing package, another version and a leftover package', () => {
    expect(packagesOutOfDate(lock, undefined)).toBe(true)
    expect(packagesOutOfDate(lock, { packages: {} })).toBe(true)
    expect(packagesOutOfDate(lock, { packages: { 'node_modules/react': { version: '19.0.0' } } })).toBe(true)
    const extra = { 'node_modules/react': { version: '19.3.1' }, 'node_modules/old': { version: '1.0.0' } }
    expect(packagesOutOfDate(lock, { packages: extra })).toBe(true)
  })
})

describe('parseInstalled', () => {
  it('reads npm’s record of what is installed', () => {
    const record = { packages: { 'node_modules/react': { version: '19.3.1' } } }
    expect(parseInstalled(JSON.stringify(record))).toEqual(record)
  })
  it.each(['', '{"packages": {', 'null', '{}', '{"packages": null}'])(
    'counts a damaged record (%j) as nothing',
    (text) => {
      expect(parseInstalled(text)).toBeUndefined()
    },
  )
})
