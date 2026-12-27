// Run at the worktree root. Use current files, including unstaged changes and new sources.
import { execFileSync } from 'node:child_process'
import { lstatSync, readFileSync } from 'node:fs'
import { readReferences, referenceHits } from './ref.ts'

const usage = 'node scripts/map.ts <feature words | source path | --find "symbol or text" [path-prefix]>'

function sources() {
  const paths = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  const files = paths
    .split('\0')
    .filter(
      (path) =>
        !/^(docs|\.scratch)\//.test(path) &&
        (/\.(?:[mc]?[jt]sx?|css|svg|swift|html|ya?ml|py|sh)$/.test(path) || /^src\/data\/.*\.json$/.test(path)) &&
        lstatSync(path, { throwIfNoEntry: false })?.isFile(),
    )
  return Object.fromEntries([...new Set(files)].sort().map((path) => [path, readFileSync(path, 'utf8')]))
}

async function main(args: string[]) {
  const [first, term, prefix] = args
  if (first === '--help') return usage
  const { catalog, featureMap, fileMap, findCode, readFeatures } = await import('./code-map.ts')
  if (first === '--find') {
    if (!term || args.length > 3) throw new Error(usage)
    const code = findCode(sources(), term, prefix?.replace(/^\.\//, ''))
    if (prefix) return code
    const refs = referenceHits(readReferences(), term)
    if (!refs.length) return code
    const selectors = refs.slice(0, 8).map((hit) => hit.key)
    if (refs.length > selectors.length) selectors.push(`(+${refs.length - selectors.length})`)
    return `${code}\nReferences: ${selectors.join(' ')}`
  }

  const features = readFeatures(readFileSync(catalog, 'utf8'))
  if (!first) return usage + '\n' + features.map((f) => f.id).join(' ')
  const files = sources()
  const path = first.replace(/^\.\//, '')
  if (args.length === 1 && (Object.hasOwn(files, path) || path.includes('/'))) return fileMap(files, path, features)
  return featureMap(features, files, args.join(' '), readReferences())
}

try {
  console.log(await main(process.argv.slice(2)))
} catch (error) {
  const message = (error as Error).message
  console.error(
    message.includes("Cannot find package 'typescript'")
      ? 'Run npm run packages first, or use node scripts/ref.ts without packages.'
      : message,
  )
  process.exitCode = 1
}
