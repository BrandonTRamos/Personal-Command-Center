import { expect, test } from 'vitest'
import { reference, referenceErrors } from './ref.ts'

const tasks = [
  '# Tasks',
  'Always keep the shared rule.',
  '',
  '## Due dates',
  'Dates only.',
  '## Repeat dates',
  'Date rule.',
  '### Exceptions',
  'Keep exceptions.',
  '## Repeat editor',
  'Editor rule.',
]
const docs = {
  'docs/reference/tasks.md': tasks.join('\r\n'),
  'docs/reference/testing.md': '# Testing\n\n## Tasks\nRelevant tests.\n\n## Orders\nOther tests.\n',
}

test('an outline gives the source lines without reading every section into the answer', () => {
  expect(reference(docs, ['tasks'])).toBe('docs/reference/tasks.md\n4 Due dates\n6 Repeat dates\n10 Repeat editor')
})

test('a focused read includes shared rules, every matching section and its subheadings exactly once', () => {
  const result = reference(docs, ['tasks:REPEAT', 'tasks:editor', 'testing:task'])
  expect(result).toContain('docs/reference/tasks.md:6,10')
  expect(result).toContain([tasks[0], tasks[1], '', ...tasks.slice(5)].join('\n'))
  expect(result.match(/Editor rule/g)).toHaveLength(1)
  expect(result).toContain('Relevant tests.')
  expect(result).not.toMatch(/Dates only|Other tests/)
})

test('literal search returns selectors that open the matching sections, including the shared rules', () => {
  const hits = reference(docs, ['--find', 'rule.'])
  expect(hits).toBe('tasks:1 Tasks\ntasks:6 Repeat dates\ntasks:10 Repeat editor')
  expect(reference(docs, ['tasks:6'])).toContain('Keep exceptions.')
  expect(reference(docs, ['tasks:1'])).toContain('Always keep the shared rule.')
})

test('heading examples inside a code fence stay with their section', () => {
  const example = { 'docs/reference/help.md': '# Guide\n## Examples\n```md\n## Sample\n```\nMore.\n## Other\nEnd.' }
  expect(reference(example, ['help:examples'])).toContain('## Sample\n```\nMore.')
})

test('wrong areas and empty or missing selectors fail with a useful route back, even in a batch', () => {
  expect(() => reference(docs, ['../tasks'])).toThrow(/tasks, testing/)
  expect(() => reference(docs, ['tasks:'])).toThrow(/4 Due dates/)
  expect(() => reference(docs, ['tasks:repeat', 'tasks:missing'])).toThrow(/missing[\s\S]*6 Repeat dates/)
  expect(() => reference(docs, ['--find', 'no such text'])).toThrow(/no such text/)
})

test('a line from a search selects its whole section, including on either side of a heading', () => {
  expect(reference(docs, ['tasks:5'])).toContain('## Due dates\nDates only.')
  expect(reference(docs, ['tasks:8'])).toBe(reference(docs, ['tasks:6']))
  expect(reference(docs, ['tasks:11'])).toContain('## Repeat editor')
  expect(() => reference(docs, ['tasks:12'])).toThrow(/No section/)
})

test('the documentation check catches unlisted guides and stale lookup examples in the index', () => {
  const index = [
    'Read `tasks.md` and `docs/reference/testing.md`.',
    'Run `node scripts/ref.ts tasks:repeat testing:tasks`.',
  ].join('\n')
  expect(referenceErrors(index, docs)).toEqual([])
  expect(referenceErrors(index.replace('tasks.md', 'old-tasks.md'), docs)).toEqual([
    expect.stringMatching(/AGENTS.md.*tasks\.md/),
  ])
  expect(referenceErrors(index.replace('tasks:repeat', 'tasks:gone'), docs)).toEqual([
    expect.stringMatching(/AGENTS.md:2.*gone/),
  ])
})

test('a common word returns area counts and can be narrowed without losing matches', () => {
  const many = Object.fromEntries(
    Array.from({ length: 80 }, (_, i) => [
      `docs/reference/area-${i}.md`,
      '# Area\n## Users\nShared.\n## Owners\nShared.\n',
    ]),
  )
  expect(reference(many, ['--find', 'shared'])).toMatch(/160 sections.*--find[\s\S]*area-79 \(2\)/)
  expect(reference(many, ['--find', 'shared', 'area-7'])).toBe('area-7:2 Users\narea-7:4 Owners')
  expect(() => reference(many, ['--find', 'shared', 'area-80'])).toThrow(/Unknown area/)
})

test('a terminal newline does not introduce a phantom addressable line', () => {
  expect(() => reference({ 'docs/reference/short.md': '# Title\n## Part\nText\n' }, ['short:4'])).toThrow(/No section/)
})
