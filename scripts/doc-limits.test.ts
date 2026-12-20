import { expect, test } from 'vitest'
import { docViolations } from './doc-limits'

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
