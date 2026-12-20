import { describe, expect, it } from 'vitest'
import { agentName, hashKey, newKey } from './keys'

describe('agent keys', () => {
  it('makes keys in the script format, each different, with a matching hash', () => {
    const a = newKey()
    const b = newKey()
    expect(a.key).toMatch(/^ccm_[A-Za-z0-9_-]{43}$/)
    expect(a.key).not.toBe(b.key)
    expect(a.hash).toBe(hashKey(a.key))
    expect(a.hash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('hashes like the MCP function and sha256sum do', () => {
    expect(hashKey('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })

  it('tidies and checks agent names', () => {
    expect(agentName('  Inbox   agent ')).toBe('Inbox agent')
    expect(agentName('Grokbot_2.1-beta')).toBe('Grokbot_2.1-beta')
    for (const bad of ['', '   ', '-dash first', 'x'.repeat(41), 'emoji 🤖', 'semi;colon', 5, undefined]) {
      expect(() => agentName(bad)).toThrow(/1–40 characters/)
    }
  })

  it('keeps “Fidelity file” for Balances read from Fidelity’s file, ignoring case and spacing', () => {
    for (const reserved of ['Fidelity file', 'fidelity FILE', '  Fidelity   file ']) {
      expect(() => agentName(reserved)).toThrow(
        '“Fidelity file” is kept for Balances from Fidelity’s positions file. Pick another name.',
      )
    }
    expect(agentName('Fidelity filer')).toBe('Fidelity filer')
  })
})
