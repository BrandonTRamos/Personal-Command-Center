import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { turnsFor, waitForTurn, type TurnOptions } from './machine-turn.ts'

let folder: string
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), 'machine-turn-'))))
afterEach(() => rmSync(folder, { recursive: true, force: true }))

const lines: string[] = []
beforeEach(() => void (lines.length = 0))
const options = (more: Partial<TurnOptions> = {}): TurnOptions => ({
  folder,
  turns: 1,
  patience: 20_000,
  retryEvery: 20,
  print: (text) => lines.push(text),
  ...more,
})

describe('turnsFor', () => {
  it('gives one turn for every 8 cores, and always at least one', () => {
    expect([2, 8, 15, 22, 32].map(turnsFor)).toEqual([1, 1, 1, 2, 4])
  })
})

// The lock is a Linux command. Without it nothing waits, which is what runs on macOS.
describe.runIf(spawnSync('flock', ['--version']).status === 0)('waitForTurn', () => {
  it('waits, saying so once, until the turn is given back', async () => {
    const giveBack = await waitForTurn(options())
    let second = false
    const waiting = waitForTurn(options()).then((release) => {
      second = true
      return release
    })
    await expect.poll(() => lines.length).toBe(1)
    expect(lines[0]).toContain('Waiting: 1 heavy check runs')
    expect(second).toBe(false)
    giveBack()
    ;(await waiting)()
    expect(lines).toHaveLength(1)
  })

  it('lets as many run as there are turns', async () => {
    const both = await Promise.all([waitForTurn(options({ turns: 2 })), waitForTurn(options({ turns: 2 }))])
    expect(lines).toEqual([])
    both.forEach((giveBack) => giveBack())
  })

  it('frees the turn of a process that was killed', async () => {
    const script = `import { waitForTurn } from ${JSON.stringify(pathToFileURL(join(import.meta.dirname, 'machine-turn.ts')).href)}
      await waitForTurn({ folder: ${JSON.stringify(folder)}, turns: 1, patience: 0, retryEvery: 1, print() {} })
      console.log('mine'); setInterval(() => {}, 1000)`
    const holder = spawn(process.execPath, ['--input-type=module', '-e', script], {
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    await new Promise((resolve) => void holder.stdout.once('data', resolve))
    const waiting = waitForTurn(options())
    await expect.poll(() => lines.length).toBe(1)
    holder.kill('SIGKILL')
    ;(await waiting)()
    expect(lines).toHaveLength(1)
  })

  it('runs anyway when its patience ends', async () => {
    const giveBack = await waitForTurn(options())
    await waitForTurn(options({ patience: 0 }))
    expect(lines).toEqual(['Still no turn. Running anyway.'])
    giveBack()
  })
})
