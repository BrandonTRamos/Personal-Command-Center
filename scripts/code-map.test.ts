import { expect, test } from 'vitest'
import { featureErrors, featureMap, fileMap, findCode, readFeatures } from './code-map.ts'

const catalog = `
const FEATURES = [
  { id: 'buy', name: 'Buy again', area: 'Orders', files: ['src/lib/buy.ts', 'src/screens/Buy.tsx'], flow: ['Reorder from the menu.'] },
  { id: 'deliver', name: "What's shipped", area: 'Orders', files: ['src/lib/ship.ts'] },
]`
const files = {
  'src/lib/buy.ts': 'export function buy() {\n  return true\n}\n',
  'src/lib/buy.test.ts': "import { buy } from './buy.ts'\ndescribe('buy', () => {\n  it('again', () => buy())\n})",
  'src/lib/ship.ts': "export { buy } from './buy'",
  'src/screens/Buy.tsx':
    "import { buy as again } from '../lib/buy'\nexport const Buy = () => <button onClick={again}>Buy</button>",
  'src/Other.ts': "const load = () => import('./screens/Buy')",
  'src/Other.test.ts': "const load = () => import('./lib/buyExtra')",
}

test('a feature can be found by area, name or detail and links to real adjacent tests', () => {
  const features = readFeatures(catalog)
  expect(featureMap(features, files, 'orders')).toContain("deliver  What's shipped")
  const result = featureMap(features, files, 'buy again')
  expect(result).toContain('docs/architecture-features.js:3')
  expect(result).toContain('src/lib/buy.test.ts')
  expect(result).toContain('src/screens/Buy.tsx')
  expect(featureMap(features, files, 'reorder')).toBe(result)
  expect(() => featureMap(features, files, 'nothing')).toThrow(/--find/)
})

test('a malformed catalog gives an actionable error instead of hiding a feature or evaluating expressions', () => {
  expect(() => readFeatures('const FEATURES = []')).toThrow(/FEATURES/)
  expect(() => readFeatures(catalog.replace("'src/lib/buy.ts'", 'loadFile()'))).toThrow(/files/)
})

test('an outline shows source ranges and both directions of static, type, re-export and lazy imports', () => {
  const sources = { ...files, 'src/Type.ts': "import type { Something } from './lib/buy'" }
  const result = fileMap(sources, 'src/lib/buy.ts')
  expect(result).toContain('1-3 buy')
  expect(result).toContain('src/lib/buy.test.ts')
  expect(result).toContain('src/screens/Buy.tsx')
  expect(result).toContain('src/lib/ship.ts')
  expect(result).toContain('src/Type.ts')
  expect(result).not.toContain('src/Other.test.ts')
  const ui = fileMap(files, 'src/screens/Buy.tsx')
  expect(ui).toContain('src/lib/buy.ts')
  expect(ui).toContain('src/Other.ts')
  expect(fileMap(files, 'src/lib/buy.test.ts')).toContain('2-4 buy')
})

test('tool schema, dispatch and model are directly locatable inside long declarations', () => {
  const sources = {
    'amplify/data/resource.ts': 'const schema = a.schema({\n  Order: a.model({ item: a.string() }),\n})',
    'amplify/functions/mcp/server.ts': [
      'const TOOLS = [',
      "  tool('list_parcels', 'read', {}),",
      ']',
      'function callTool(name: string) {',
      '  switch (name) {',
      "    case 'list_parcels':",
      '      return list()',
      '  }',
      '}',
    ].join('\n'),
  }
  expect(fileMap(sources, 'amplify/data/resource.ts')).toContain('2 Order')
  const found = findCode(sources, 'list_parcels')
  expect(found).toContain('2 tool list_parcels')
  expect(found).toContain('6-7 case list_parcels')
})

test('a literal lookup separates definitions from text hits and keeps large results bounded and refinable', () => {
  const found = findCode(files, 'buy')
  expect(found).toContain('src/lib/buy.ts:1-3 buy')
  expect(found).toContain('src/screens/Buy.tsx:1')
  expect(found).toContain('src/lib/buy.test.ts:1,2,3')
  const many = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`src/${i}.ts`, 'say("A+b")']))
  const result = findCode(many, 'A+b')
  expect(result).toMatch(/more.*--find/)
  expect(result.length).toBeLessThan(2500)
  expect(findCode(many, 'A+b', 'src/145.ts')).toContain('src/145.ts:1')
  expect(() => findCode(files, 'nothing')).toThrow(/nothing/)
})

test('whole words keep late distinct from latest, and reference headings cover features missing from the diagram', () => {
  const features = readFeatures(
    catalog.replace('Buy again', 'Latest order').replace('Reorder from the menu.', 'Buy another item.'),
  )
  const refs = {
    'docs/reference/orders.md': '# Orders\n\n## Tracking and late deliveries\nSee `src/lib/ship.ts` for parcelTiming.',
  }
  const result = featureMap(features, files, 'late', refs)
  expect(result).toContain('orders:3 Tracking and late deliveries')
  expect(result).not.toContain('Latest order')
  expect(result).toContain('src/lib/ship.ts')
  expect(featureMap(features, files, 'order tracking', refs)).toContain('orders:3')
})

test('exact tool names find the matching test suite even after many hits in other suites', () => {
  const text =
    'describe("earlier", () => {\n' + '  tool("list_parcels")\n'.repeat(12) + '})\ndescribe("list_parcels", () => {})'
  expect(findCode({ 'server.test.ts': text }, 'list_parcels')).toContain('server.test.ts:15 list_parcels')
})

test('non-TypeScript entry points give a useful outline instead of just echoing a path', () => {
  expect(fileMap({ 'src/index.css': '/* ---------- Launch ---------- */\n#splash {}' }, 'src/index.css')).toContain(
    '1 Launch',
  )
  expect(fileMap({ 'A.swift': 'public class A {\n  @objc func register() {}\n}' }, 'A.swift')).toContain('2 register')
})

test('feature paths are repo-relative, including directory entries, and feature IDs select a single row', () => {
  const features = readFeatures(catalog.replace("'src/screens/Buy.tsx'", "'src/screens/'"))
  expect(featureErrors(features, Object.keys(files))).toEqual([])
  const stale = featureErrors(features, ['src/lib/ship.ts', 'other/src/lib/buy.ts', 'src/screens-old/file.ts'])
  expect(stale).toEqual([
    expect.stringMatching(/architecture-features.js:3.*buy.*src\/lib\/buy.ts/),
    expect.stringMatching(/architecture-features.js:3.*buy.*src\/screens\//),
  ])
  expect(featureErrors([...features, features[0]], Object.keys(files))).toEqual([
    expect.stringMatching(/duplicate.*buy/i),
  ])
})

test('a guide can point to a unique path suffix but an ambiguous short name never guesses', () => {
  const sources = { ...files, 'other/ship.ts': '' }
  const refs = { 'docs/reference/orders.md': '# Orders\n## Follow-ups\nSee `buy.ts` and `ship.ts`.' }
  const result = featureMap(readFeatures(catalog), sources, 'follow-ups', refs)
  expect(result).toContain('src/lib/buy.ts')
  expect(result).toContain('src/lib/buy.test.ts')
  expect(result).not.toContain('ship.ts')
})

test('resolves .js imports of TypeScript, require, CSS and JSON assets when listing consumers', () => {
  const sources = {
    'lib/example.ts': 'export const answer = 1',
    'app.ts': "import { answer } from './lib/example.js'\nimport './styles.css'\nimport data from './data.json'",
    'consumer.mjs': "const lib = require('./lib/example.ts')",
    'styles.css': '',
    'data.json': '{}',
  }
  expect(fileMap(sources, 'lib/example.ts')).toContain('Imported by app.ts consumer.mjs')
  expect(fileMap(sources, 'app.ts')).toContain('Imports lib/example.ts styles.css data.json')
})

test('source paths shared by the whole guide travel with a matching section', () => {
  const refs = { 'docs/reference/orders.md': '# Orders\nUse `src/lib/buy.ts`.\n## Delays\nSee `ship.ts`.' }
  const result = featureMap(readFeatures(catalog), files, 'delays', refs)
  expect(result).toContain('src/lib/buy.ts')
  expect(result).toContain('src/lib/ship.ts')
})

test('a file can trace back to direct feature entries and directory entries without matching sibling paths', () => {
  const features = readFeatures(catalog.replace("'src/screens/Buy.tsx'", "'src/screens/'"))
  expect(fileMap(files, 'src/screens/Buy.tsx', features)).toContain('Features buy')
  expect(fileMap(files, 'src/lib/ship.ts', features)).toContain('Features deliver')
  expect(fileMap(files, 'src/Other.ts', features)).not.toContain('Features')
})
