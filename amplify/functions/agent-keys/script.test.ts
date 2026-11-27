import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { describe, expect, it } from 'vitest'
import { DEFAULT_SCOPES, TOOL_SCOPES } from './policy'

describe('terminal key setup', () => {
  it('stores scoped, expiring keys and rejects invalid permissions before AWS', () => {
    const dir = mkdtempSync(join(tmpdir(), 'key-script-'))
    try {
      const capture = join(dir, 'request.json')
      const outputs = join(dir, 'outputs.json')
      writeFileSync(outputs, JSON.stringify({ custom: { agentKeysTable: 'test-keys', mcpUrl: 'https://example.invalid' }, auth: { aws_region: 'us-east-1' } }))
      writeFileSync(join(dir, 'aws'), '#!/usr/bin/env node\nrequire("node:fs").writeFileSync(process.env.CAPTURE_KEY_REQUEST, JSON.stringify(process.argv.slice(2)))\n', { mode: 0o700 })
      // A fixed, non-secret fixture prevents failure diagnostics from ever showing a usable key.
      writeFileSync(join(dir, 'openssl'), '#!/usr/bin/env bash\nprintf "nonsecret-test-fixture"\n', { mode: 0o700 })
      const env = { ...process.env, PATH: `${dir}:${process.env.PATH}`, CAPTURE_KEY_REQUEST: capture }
      const script = resolve('scripts/new-agent-key.sh')
      execFileSync('bash', [script, 'Reader', outputs, 'get_today'], { env, stdio: 'pipe' })
      const args: string[] = JSON.parse(readFileSync(capture, 'utf8'))
      const item = JSON.parse(args[args.indexOf('--item') + 1])
      expect(item.scopes).toEqual({ SS: ['get_today'] })
      expect(Date.parse(item.expiresAt.S) - Date.parse(item.createdAt.S)).toBe(7_776_000_000)
      expect(item.key).toBeUndefined()
      expect(args[args.indexOf('--condition-expression') + 1]).toBe('attribute_not_exists(keyHash)')
      rmSync(capture)
      expect(() => execFileSync('bash', [script, 'Reader', outputs, 'get_today,unknown'], { env, stdio: 'pipe' })).toThrow()
      expect(() => readFileSync(capture)).toThrow()
      expect(() => execFileSync('bash', [script, 'fidelity  File', outputs, 'get_today'], { env, stdio: 'pipe' })).toThrow()
      expect(() => readFileSync(capture)).toThrow()
      execFileSync('bash', [script, 'Recorder', outputs, 'record_balance'], { env, stdio: 'pipe' })
      const named: string[] = JSON.parse(readFileSync(capture, 'utf8'))
      expect(JSON.parse(named[named.indexOf('--item') + 1]).scopes).toEqual({ SS: ['record_balance'] })
      execFileSync('bash', [script, 'Reader', outputs, 'get_today,get_net_worth'], { env, stdio: 'pipe' })
      const reader: string[] = JSON.parse(readFileSync(capture, 'utf8'))
      expect(JSON.parse(reader[reader.indexOf('--item') + 1]).scopes).toEqual({ SS: ['get_today', 'get_net_worth'] })
      execFileSync('bash', [script, 'Compatible', outputs], { env, stdio: 'pipe' })
      const defaults: string[] = JSON.parse(readFileSync(capture, 'utf8'))
      expect(JSON.parse(defaults[defaults.indexOf('--item') + 1]).scopes).toEqual({ SS: ['add_summary', 'add_task', 'add_note', 'get_research_requests', 'post_research', 'get_orders', 'add_order', 'update_order', 'get_house', 'add_house', 'update_house', 'house_action', 'postpone_house', 'get_home_profile', 'save_home_fact', 'save_vendor', 'record_house_service', 'book_house', 'get_today', 'publish_briefing'] })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('offers every tool in policy.ts and defaults to the same tools as a key made without a list', () => {
    const script = readFileSync(resolve('scripts/new-agent-key.sh'), 'utf8')
    const allowed = /const allowed = \[([^\]]*)\]/.exec(script)?.[1]
    const defaults = /scopes=\$\{3-([a-z_,]*)\}/.exec(script)?.[1]
    expect(allowed?.split(',').map((s) => s.trim().replace(/'/g, ''))).toEqual([...TOOL_SCOPES])
    expect(defaults?.split(',')).toEqual([...DEFAULT_SCOPES])
  })
})
