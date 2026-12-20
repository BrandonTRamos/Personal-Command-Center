import { parseAst, type ESTree } from 'vite'

/** `amplify_outputs.json`: which backend the app talks to. Public: every visitor to the Web app is served it. */
export interface Outputs {
  auth: { user_pool_id: string; [key: string]: unknown }
  data: { url: string; model_introspection: object; [key: string]: unknown }
  [key: string]: unknown
}

/**
 * The backend's configuration (`amplify_outputs.json`), read back out of a
 * script that was built with it. The script is parsed and never run: only
 * literal values, the top-level variables holding them and `JSON.parse` of a
 * literal are followed. The object may sit in a variable or inline, wherever
 * the bundler put it. Throws if it holds none.
 */
export function outputsIn(script: string): Outputs {
  const program = parseAst(script)
  const variables = new Map<string, ESTree.Expression>()
  for (const statement of program.body) {
    if (statement.type !== 'VariableDeclaration') continue
    for (const { id, init } of statement.declarations) {
      if (id.type === 'Identifier' && init) variables.set(id.name, init)
    }
  }
  for (const value of objectsWithAuthAndData(program.body)) {
    try {
      const found = read(value, variables)
      if (isOutputs(found)) return found
    } catch (error) {
      if (!(error instanceof NotLiteral)) throw error
    }
  }
  throw new NoOutputs('No backend configuration (amplify_outputs.json) found in the script')
}

/** Every object literal in the script with both an `auth` and a `data` key, outermost first. */
function objectsWithAuthAndData(body: ESTree.Program['body']): ESTree.ObjectExpression[] {
  const found: ESTree.ObjectExpression[] = []
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(visit)
    if (!node || typeof node !== 'object') return
    if ((node as { type?: unknown }).type === 'ObjectExpression') {
      const object = node as ESTree.ObjectExpression
      const keys = object.properties.map((property) => (property.type === 'Property' ? keyOf(property) : null))
      if (keys.includes('auth') && keys.includes('data')) found.push(object)
    }
    for (const child of Object.values(node)) visit(child)
  }
  visit(body)
  return found
}

class NoOutputs extends Error {}

export interface LivePage {
  page: string
  outputs: Outputs
}

/** Gets a path the live Web app serves. Throws if it serves nothing there. */
export type Get = (path: string) => Promise<string>

/** At most this many scripts are read, looking for the configuration. */
const MOST_SCRIPTS = 100

/**
 * The live page, and the backend's configuration as its scripts hold it. The bundler puts the configuration
 * in a chunk of its own choosing, so the page's script and the scripts it imports statically are read in
 * turn, nearest first. Scripts loaded later (`import()`, the screens) are never read.
 */
export async function livePage(get: Get): Promise<LivePage> {
  const page = await get('/')
  const entry = /<script type="module"[^>]* src="(\/assets\/[^"]+\.js)"/.exec(page)?.[1]
  if (!entry) throw new Error('The live page loads no script')
  const queue = [entry]
  const seen = new Set(queue)
  while (queue.length > 0 && seen.size <= MOST_SCRIPTS) {
    const path = queue.shift()!
    const script = await get(path)
    try {
      return { page, outputs: outputsIn(script) }
    } catch (error) {
      if (!(error instanceof NoOutputs)) throw error
    }
    for (const next of staticImports(script, path)) {
      if (!seen.has(next)) {
        seen.add(next)
        queue.push(next)
      }
    }
  }
  throw new NoOutputs('No backend configuration (amplify_outputs.json) found in the scripts the live page loads')
}

/** The site's paths of the scripts this one imports or re-exports from, statically. */
function staticImports(script: string, path: string): string[] {
  const found: string[] = []
  for (const statement of parseAst(script).body) {
    const source =
      statement.type === 'ImportDeclaration' ||
      statement.type === 'ExportAllDeclaration' ||
      statement.type === 'ExportNamedDeclaration'
        ? statement.source?.value
        : undefined
    if (typeof source === 'string' && source.startsWith('.'))
      found.push(new URL(source, `https://site${path}`).pathname)
  }
  return found
}

function isOutputs(value: unknown): value is Outputs {
  const { auth, data } = (value ?? {}) as { auth?: Partial<Outputs['auth']>; data?: Partial<Outputs['data']> }
  return !!auth?.user_pool_id && !!data?.url && !!data.model_introspection
}

class NotLiteral extends Error {}

function read(node: ESTree.Node, variables: Map<string, ESTree.Expression>, depth = 0): unknown {
  if (depth > 50) throw new NotLiteral('nested too deep, or a variable that refers to itself')
  const readNext = (next: ESTree.Node) => read(next, variables, depth + 1)
  switch (node.type) {
    case 'Literal':
      return node.value
    case 'TemplateLiteral':
      if (node.expressions.length === 0) return node.quasis[0].value.cooked
      break
    case 'UnaryExpression': {
      // `!0` and `!1` are how a minifier writes true and false.
      const argument = readNext(node.argument)
      if (node.operator === '!') return !argument
      if (node.operator === '-' && typeof argument === 'number') return -argument
      break
    }
    case 'ArrayExpression':
      return node.elements.map((element) => {
        if (!element) throw new NotLiteral('an array with a gap')
        return readNext(element)
      })
    case 'ObjectExpression':
      return Object.fromEntries(
        node.properties.map((property) => {
          const key = property.type === 'Property' ? keyOf(property) : null
          if (property.type !== 'Property' || key === null) throw new NotLiteral('a computed or spread property')
          return [key, readNext(property.value)]
        }),
      )
    case 'Identifier': {
      const value = variables.get(node.name)
      if (value) return readNext(value)
      break
    }
    case 'CallExpression': {
      const { callee, arguments: args } = node
      const isJsonParse =
        callee.type === 'MemberExpression' &&
        callee.object.type === 'Identifier' &&
        callee.object.name === 'JSON' &&
        callee.property.type === 'Identifier' &&
        callee.property.name === 'parse'
      const text = isJsonParse && args.length === 1 ? readNext(args[0]) : null
      if (typeof text === 'string') return JSON.parse(text)
      break
    }
  }
  throw new NotLiteral(node.type)
}

function keyOf({ key, computed }: ESTree.ObjectProperty): string | null {
  if (computed) return null
  if (key.type === 'Identifier') return key.name
  return key.type === 'Literal' && typeof key.value === 'string' ? key.value : null
}
