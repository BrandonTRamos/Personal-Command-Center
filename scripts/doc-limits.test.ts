import { expect, test } from 'vitest'
import { docViolations } from './doc-limits.ts'

test('the index may use 12 KB and reports the first line over budget in UTF-8 bytes', () => {
  const full = 'é'.repeat(5999) + '\nx'
  expect(docViolations(full, {})).toEqual([])
  expect(docViolations(full + 'y', {})).toEqual([
    expect.stringMatching(/AGENTS\.md:2.*12000 bytes.*Move feature detail/),
  ])
})

test('counts characters without line endings and reports every long reference line', () => {
  const full = '🌱'.repeat(1000)
  expect(docViolations('', { 'one.md': full + '\r\n' })).toEqual([])
  expect(docViolations('', { 'one.md': full + '\r\n' + full + 'x', 'two.md': full + 'y' })).toEqual([
    expect.stringMatching(/one\.md:2.*1000 characters.*one rule per line/),
    expect.stringMatching(/two\.md:1.*1000 characters.*one rule per line/),
  ])
})

test.each(['\n', '\r\n', '\r'])('reports the same line after %j in both kinds of document', (ending) => {
  const index = 'a'.repeat(12000 - ending.length) + ending + 'x'
  expect(docViolations(index, { 'one.md': ending + 'x'.repeat(1001) })).toEqual([
    expect.stringMatching(/^AGENTS\.md:2 /),
    expect.stringMatching(/^one\.md:2 /),
  ])
})

test('a CRLF split by the byte limit still belongs to the preceding line', () => {
  expect(docViolations('x'.repeat(11999) + '\r\n', {})).toEqual([expect.stringMatching(/^AGENTS\.md:1 /)])
})
