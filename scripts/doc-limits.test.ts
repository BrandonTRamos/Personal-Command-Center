import { expect, test } from 'vitest'
import { changelogRule, docViolations, missingPaths } from './doc-limits.ts'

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

const files = [
  'AGENTS.md',
  'amplify.yml',
  'amplify/functions/notify/plan.ts',
  'src/lib/tasks.ts',
  'scripts/new-agent-key.sh',
]

test('a doc may name files by full path, by the end of the path or in a command, and folders', () => {
  const text = [
    '`src/lib/tasks.ts` `src/lib/tasks.ts:12` `src/lib/` `amplify/functions/notify`',
    '`notify/plan.ts` `tasks.ts` `amplify.yml`',
    '`bash scripts/new-agent-key.sh`',
  ].join('\n')
  expect(missingPaths({ 'AGENTS.md': text }, files)).toEqual([])
})

test('a doc that names a missing file or folder is reported with its line and the fix', () => {
  const text =
    'Rules: `src/lib/gone.ts`\n`src/old/` and `notify/gone.ts`\r\n`npx tsx scripts/gone.sh now`, `lib/task.ts`'
  expect(missingPaths({ 'one.md': text }, files)).toEqual([
    expect.stringMatching(/^one\.md:1 .*src\/lib\/gone\.ts.*Correct the path/),
    expect.stringMatching(/^one\.md:2 .*src\/old\//),
    expect.stringMatching(/^one\.md:2 .*notify\/gone\.ts/),
    expect.stringMatching(/^one\.md:3 .*scripts\/gone\.sh/),
    expect.stringMatching(/^one\.md:3 .*lib\/task\.ts/),
  ])
})

test('a path from a top folder is not excused by the same ending elsewhere', () => {
  expect(missingPaths({ 'one.md': '`src/plan.ts`' }, [...files, 'amplify/src/plan.ts'])).toHaveLength(1)
})

test('skips wildcards, placeholders, generated files and code that is not a repo path', () => {
  const text = [
    '`src/data/mock*.ts` `amplify/functions/<function>.ts` `src/{a,b}.ts` `src/lib/….ts`',
    '`dist/deployed-commit.txt` `amplify_outputs.json` `sw.js` `node_modules/.cache/checks/`',
    '`origin/main` `import/no-cycle` `@capacitor/core` `~/.config/key.json` `/tmp/out.json` `https://example.com/a.html`',
    'src/lib/gone.ts without backticks',
  ].join('\n')
  expect(missingPaths({ 'one.md': text }, files)).toEqual([])
})

test.each([
  ['nothing', []],
  ['only notes', ['AGENTS.md', 'src/README.md', 'docs/architecture.html', '.scratch/some-feature/measure.py']],
  ['the app and the changelog', ['src/App.tsx', 'CHANGELOG.md']],
])('a branch that changes %s passes the changelog rule', (_, changed) => {
  expect(changelogRule(changed)).toEqual({ errors: [] })
})

test('a branch that changes the app without the changelog is told what to add', () => {
  expect(changelogRule(['docs/reference/tasks.md', 'src/App.tsx', 'docs/changelog/CHANGELOG.md'])).toEqual({
    errors: [expect.stringMatching(/^CHANGELOG\.md .*src\/App\.tsx.*Add a line/)],
  })
})

test('with no base to compare with, the changelog rule says it was skipped', () => {
  expect(changelogRule(undefined)).toEqual({ errors: [], skipped: expect.stringMatching(/^Skipped: .*git fetch/) })
})

test('a missing file is found inside quotes, brackets and options too', () => {
  const text =
    '`node "scripts/gone.mjs"`\n`foo(src/lib/gone.ts)`\n`run --file=src/lib/gone.ts, now`\n`import \'./src/gone.ts\'`'
  expect(missingPaths({ 'one.md': text }, files)).toEqual([
    expect.stringMatching(/^one\.md:1 names scripts\/gone\.mjs,/),
    expect.stringMatching(/^one\.md:2 names src\/lib\/gone\.ts,/),
    expect.stringMatching(/^one\.md:3 names src\/lib\/gone\.ts,/),
    expect.stringMatching(/^one\.md:4 names src\/gone\.ts,/),
  ])
})

test('a doc may point to a line, a range of lines or a heading in a file', () => {
  const places = ['src/lib/tasks.ts:10-20', 'src/lib/tasks.ts:10:4', 'AGENTS.md#stack', 'src/lib/tasks.ts#L10-L20']
  expect(missingPaths({ 'one.md': places.map((place) => `\`${place}\``).join(' ') }, files)).toEqual([])
  expect(missingPaths({ 'one.md': '`src/lib/gone.ts:10-20` `gone.md#top`' }, files)).toHaveLength(2)
})
