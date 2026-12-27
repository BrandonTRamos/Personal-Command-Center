// Source locations only. The architecture page and the app are never executed.
import { posix } from 'node:path'
import ts from 'typescript'
import { referenceSections } from './ref.ts'

export const catalog = 'docs/architecture-features.js'
type Sources = Record<string, string>
const script = /\.[cm]?[jt]sx?$/
const parse = (path: string, text: string) => ts.createSourceFile(path, text, ts.ScriptTarget.Latest)
const lineOf = (source: ts.SourceFile, pos: number) => source.getLineAndCharacterOfPosition(pos).line + 1

/** Read the diagram's existing data, including escaped strings and multiline rows, without eval. */
export function readFeatures(text: string) {
  const source = parse(catalog, text)
  const array = source.statements
    .filter(ts.isVariableStatement)
    .flatMap((statement) => [...statement.declarationList.declarations])
    .find((row) => row.name.getText(source) === 'FEATURES')?.initializer
  if (!array || !ts.isArrayLiteralExpression(array) || !array.elements.length)
    throw new Error(`${catalog}: expected a nonempty FEATURES array.`)

  return array.elements.map((row) => {
    const location = `${catalog}:${lineOf(source, row.getStart(source))}`
    if (!ts.isObjectLiteralExpression(row)) throw new Error(`${location}: expected a feature.`)
    const props = new Map(
      row.properties.filter(ts.isPropertyAssignment).map((p) => [p.name.getText(source), p.initializer]),
    )
    function string(key: string, node = props.get(key)) {
      if (!node || !ts.isStringLiteralLike(node)) throw new Error(`${location}: expected literal ${key}.`)
      return node.text
    }
    const paths = props.get('files')
    if (!paths || !ts.isArrayLiteralExpression(paths)) throw new Error(`${location}: expected a files array.`)
    return {
      location,
      id: string('id'),
      area: string('area'),
      name: string('name'),
      files: paths.elements.map((path) => string('files', path)),
      details: row.getText(source),
    }
  })
}

type Feature = ReturnType<typeof readFeatures>[number]

export function featureErrors(features: Feature[], files: string[]) {
  const paths = new Set(files)
  const ids = new Set<string>()
  const errors: string[] = []
  for (const feature of features) {
    const { location, id } = feature
    if (ids.has(id)) errors.push(`${location} duplicate feature ID ${id}. Give it a unique ID.`)
    ids.add(id)
    for (const path of feature.files) {
      const found = path.endsWith('/') ? files.some((file) => file.startsWith(path)) : paths.has(path)
      if (!found) errors.push(`${location} feature ${id} names missing ${path}. Update its files list.`)
    }
  }
  return errors
}

// Match separate words, including file stems like TaskDueTag and simple plurals.
// A substring search for “late” used to select “Latest briefing”.
function words(text: string) {
  return text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (word.length > 3 ? word.replace(/([^su])s$/, '$1') : word))
}

export function featureMap(features: Feature[], sources: Sources, query: string, references: Sources = {}): string {
  const key = query.trim().toLowerCase()
  const terms = words(query)
  if (!terms.length) throw new Error('Supply feature words or an ID.')
  function matches(text: string) {
    const tokens = words(text)
    return terms.every((word) => tokens.includes(word))
  }
  // Prefer the maintained title and file list over a passing mention in another feature's description.
  let hits = features.filter((f) => f.id === key)
  if (!hits.length) hits = features.filter((f) => matches(`${f.area} ${f.name} ${f.id}`))
  if (!hits.length) hits = features.filter((f) => f.files.some((path) => matches(posix.basename(path))))
  const topics = referenceSections(references).filter(
    (part) => part.line !== 1 && (matches(part.title) || (terms.length > 1 && matches(part.area + ' ' + part.title))),
  )
  if (!hits.length && !topics.length) {
    hits = features.filter((f) => matches(f.details))
    const phrase = hits.filter((f) => f.details.toLowerCase().includes(key))
    if (phrase.length) hits = phrase
  }

  const output: string[] = []
  const paths = new Set<string>()
  if (hits.length === 1) {
    const feature = hits[0]
    output.push(`${feature.area} / ${feature.name} [${feature.id}]  ${feature.location}`)
    for (const path of feature.files) paths.add(path)
  } else {
    for (const hit of hits.slice(0, 12)) output.push(`${hit.id}  ${hit.name}`)
    if (hits.length > 12) output.push(`… ${hits.length - 12} more. Narrow the feature words.`)
  }
  // Short names in a guide are suffixes. Only link one if it identifies a single file.
  if (topics.length <= 3) {
    const files = Object.keys(sources)
    for (const topic of topics) {
      const content = topic.text + '\n' + topic.intro
      for (const [, name] of content.matchAll(/`([\w./-]+\.\w+)`/g)) {
        if (Object.hasOwn(sources, name)) paths.add(name)
        else {
          const candidates = files.filter((path) => path.endsWith('/' + name))
          if (candidates.length === 1) paths.add(candidates[0])
        }
      }
    }
  }
  const tests = [...paths]
    .filter((path) => /\.tsx?$/.test(path))
    .map((path) => path.replace(/\.tsx?$/, '.test.ts'))
    .filter((path) => Object.hasOwn(sources, path) && !paths.has(path))
  output.push(...paths)
  if (tests.length) output.push('Adjacent tests', ...tests)
  if (topics.length) {
    output.push('References', ...topics.slice(0, 8).map((part) => `${part.key} ${part.title}`))
    if (topics.length > 8) output.push(`… ${topics.length - 8} more. Narrow the feature words.`)
  }
  if (!output.length) throw new Error(`No feature for "${query}". Try node scripts/map.ts --find "text".`)
  return output.join('\n')
}

function outline(path: string, code: string) {
  const source = parse(path, code)
  const items: { name: string; label: string; range: string; start: number }[] = []
  function add(node: ts.Node, name: string, label = name) {
    const start = lineOf(source, node.getStart(source))
    const end = lineOf(source, node.end)
    items.push({ name, label, start, range: start === end ? String(start) : `${start}-${end}` })
  }

  for (const statement of source.statements) {
    if (ts.isVariableStatement(statement)) {
      for (const entry of statement.declarationList.declarations) {
        if (ts.isIdentifier(entry.name)) add(statement, entry.name.text)
      }
    } else if (
      ts.isFunctionDeclaration(statement) ||
      ts.isClassDeclaration(statement) ||
      ts.isTypeAliasDeclaration(statement) ||
      ts.isInterfaceDeclaration(statement) ||
      ts.isEnumDeclaration(statement)
    ) {
      if (statement.name) add(statement, statement.name.text)
    } else if (ts.isExpressionStatement(statement) && ts.isCallExpression(statement.expression)) {
      const call = statement.expression
      const title = call.arguments[0]
      if (/^(describe|it|test)$/.test(call.expression.getText(source)) && title && ts.isStringLiteralLike(title))
        add(statement, title.text)
    }
  }
  // The schema, the MCP tool list and the dispatcher each span hundreds of lines.
  function visit(node: ts.Node) {
    if (ts.isCallExpression(node)) {
      const first = node.arguments[0]
      if (first && ts.isIdentifier(node.expression) && node.expression.text === 'tool' && ts.isStringLiteralLike(first))
        add(node, first.text, 'tool ' + first.text)
      if (
        first &&
        ts.isPropertyAccessExpression(node.expression) &&
        node.expression.name.text === 'schema' &&
        ts.isObjectLiteralExpression(first)
      ) {
        for (const property of first.properties)
          if (ts.isPropertyAssignment(property)) add(property, property.name.getText(source))
      }
    }
    if (ts.isCaseClause(node) && ts.isStringLiteral(node.expression))
      add(node, node.expression.text, 'case ' + node.expression.text)
    ts.forEachChild(node, visit)
  }
  if (path === 'amplify/data/resource.ts' || path === 'amplify/functions/mcp/server.ts') visit(source)
  return items.sort((a, b) => a.start - b.start)
}

/** Local imports including type-only imports, re-exports and lazy import(). */
function dependencies(sources: Sources, path: string) {
  if (!script.test(path)) return []
  const result = new Set<string>()
  const host = { fileExists: (file: string) => Object.hasOwn(sources, file), readFile: () => undefined }
  const options = { allowJs: true, moduleResolution: ts.ModuleResolutionKind.Bundler }
  for (const { fileName } of ts.preProcessFile(sources[path], true, true).importedFiles) {
    if (!fileName.startsWith('.')) continue
    // NodeNext can use .js to import a .ts file. Non-script assets use the exact relative path.
    const resolved = ts.resolveModuleName(fileName, path, options, host).resolvedModule
    const target = resolved?.resolvedFileName ?? posix.join(posix.dirname(path), fileName)
    if (host.fileExists(target)) result.add(target)
  }
  return [...result]
}

// The stylesheet has named dividers. Swift, Python and shell have line-oriented declarations.
function landmarks(path: string, code: string) {
  const pattern = path.endsWith('.css')
    ? /^\/\* -+ (.+?) -+ \*\//
    : path.endsWith('.swift')
      ? /^\s*(?:@objc |public |private |static |final |override )*(?:class|struct|func|enum|protocol|extension) (\w+)/
      : path.endsWith('.sh')
        ? /^(\w+)\s*\(\)\s*\{/
        : path.endsWith('.py')
          ? /^(?:class|def) (\w+)/
          : undefined
  if (!pattern) return []
  return code.split('\n').flatMap((line, i) => {
    const name = pattern.exec(line)?.[1]
    return name ? [`${i + 1} ${name}`] : []
  })
}

export function fileMap(sources: Sources, path: string, features: Feature[] = []): string {
  if (!Object.hasOwn(sources, path)) throw new Error(`No source file ${path}. Check the path with rg --files.`)
  const items = script.test(path)
    ? outline(path, sources[path]).map((item) => `${item.range} ${item.label}`)
    : landmarks(path, sources[path])
  const imports = dependencies(sources, path)
  const consumers = Object.keys(sources).filter((file) => dependencies(sources, file).includes(path))
  const owners = features.filter((feature) =>
    feature.files.some((file) => (file.endsWith('/') ? path.startsWith(file) : path === file)),
  )
  return [
    path,
    ...(owners.length ? ['Features ' + owners.map((feature) => feature.id).join(' ')] : []),
    ...items,
    ...(!items.length ? ['No named sections. Use rg -n PATTERN ' + path] : []),
    ...(imports.length ? ['Imports ' + imports.join(' ')] : []),
    ...(consumers.length ? ['Imported by ' + consumers.join(' ')] : []),
  ].join('\n')
}

export function findCode(sources: Sources, term: string, prefix = ''): string {
  if (!term.trim() || /[\r\n]/.test(term)) throw new Error('Supply a single line of literal text.')
  const targets: string[] = []
  const suites: string[] = []
  const hits: string[] = []
  const tests: string[] = []
  for (const [path, text] of Object.entries(sources)) {
    if (!path.startsWith(prefix) || !text.includes(term)) continue
    const lines = text.split(/\r?\n/).flatMap((line, i) => (line.includes(term) ? [i + 1] : []))
    const test = path.endsWith('.test.ts')
    if (script.test(path)) {
      for (const entry of outline(path, text))
        if (entry.name === term) (test ? suites : targets).push(`${path}:${entry.range} ${entry.label}`)
    }
    const positions = lines.slice(0, 8).join(',') + (lines.length > 8 ? ` (+${lines.length - 8})` : '')
    const group = test ? tests : hits
    group.push(`${path}:${positions}`)
  }
  const rows = [...targets, ...suites, ...hits, ...tests]
  if (!rows.length) throw new Error(`No code contains "${term}" under ${prefix || 'the source roots'}.`)
  const limit = 32
  if (rows.length > limit)
    rows.splice(limit, Infinity, `… ${rows.length - limit} more. Narrow with --find "text" path-prefix.`)
  return rows.join('\n')
}
