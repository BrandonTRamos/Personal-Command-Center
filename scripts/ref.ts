// A fresh worktree needs its instructions before it has packages. Run with Node 22.18+.
import { readdirSync, readFileSync } from 'node:fs'

const directory = 'docs/reference'
const areaOf = (path: string) => path.slice(directory.length + 1, -3)
const usage = 'node scripts/ref.ts AREA[:heading or line] ... | --find "text" [area]'

export function readReferences(): Record<string, string> {
  const files = readdirSync(directory, { recursive: true, encoding: 'utf8' })
    .filter((name) => name.endsWith('.md'))
    .map((name) => directory + '/' + name.replaceAll('\\', '/'))
    .sort()
  return Object.fromEntries(files.map((path) => [path, readFileSync(path, 'utf8')]))
}

/** Each ## starts a selectable section. Everything above the first one applies to every read. */
function sections(text: string) {
  const lines = text.replace(/(?:\r\n?|\n)$/, '').split(/\r\n?|\n/)
  const starts = [0]
  let fence = ''
  lines.forEach((line, i) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = ''
    } else if (marker) fence = marker
    else if (i && line.startsWith('## ')) starts.push(i)
  })
  return starts.map((start, i) => ({
    line: start + 1,
    title: lines[start].replace(/^#{1,2} /, ''),
    end: starts[i + 1] ?? lines.length,
    text: lines.slice(start, starts[i + 1]).join('\n'),
  }))
}

export function referenceSections(files: Record<string, string>) {
  return Object.entries(files).flatMap(([path, text]) => {
    const parts = sections(text)
    const area = areaOf(path)
    return parts.map((part) => ({ ...part, area, intro: parts[0].text, key: `${area}:${part.line}` }))
  })
}

export function referenceHits(files: Record<string, string>, term: string) {
  const query = term.toLowerCase()
  return referenceSections(files).filter((part) => part.text.toLowerCase().includes(query))
}

export function reference(files: Record<string, string>, args: string[]): string {
  const areas = Object.keys(files).map(areaOf).join(', ')
  if (!args.length || args[0] === '--help') return `${usage}\nAreas: ${areas}`
  function pathFor(name: string) {
    const path = `${directory}/${name}.md`
    if (!Object.hasOwn(files, path)) throw new Error(`Unknown area "${name}". Choose from ${areas}.`)
    return path
  }
  if (args[0] === '--find') {
    const term = args[1]?.trim()
    if (!term || args.length > 3) throw new Error(usage)
    const path = args[2] === undefined ? undefined : pathFor(args[2])
    const hits = referenceHits(path ? { [path]: files[path] } : files, term)
    if (!hits.length) throw new Error(`No reference contains "${term}".`)
    if (!path && hits.length > 32) {
      const counts = new Map<string, number>()
      for (const hit of hits) counts.set(hit.area, (counts.get(hit.area) ?? 0) + 1)
      return [
        `${hits.length} sections. Narrow with --find "text" area.`,
        ...Array.from(counts, ([area, count]) => `${area} (${count})`),
      ].join('\n')
    }
    return hits.map((hit) => `${hit.key} ${hit.title}`).join('\n')
  }

  const requests = new Map<string, string[]>()
  for (const arg of args) {
    const [name, key] = arg.split(/:(.*)/)
    const path = pathFor(name)
    const keys = requests.get(path) ?? []
    if (key !== undefined) keys.push(key.trim().toLowerCase())
    requests.set(path, keys)
  }

  const output = []
  for (const [path, keys] of requests) {
    const all = sections(files[path])
    const [intro, ...parts] = all
    const outline = [path, ...parts.map((part) => `${part.line} ${part.title}`)].join('\n')
    if (!keys.length) {
      output.push(parts.length ? outline : `${path}\n${intro.text}`)
      continue
    }
    const selected = new Set([intro])
    for (const key of keys) {
      const hits = /^\d+$/.test(key)
        ? all.filter((part) => part.line <= Number(key) && Number(key) <= part.end)
        : parts.filter((part) => key && part.title.toLowerCase().includes(key))
      if (!hits.length) throw new Error(`No section "${key}" in:\n${outline}`)
      for (const part of hits) selected.add(part)
    }
    const selectedParts = all.filter((part) => selected.has(part))
    const lines = selectedParts
      .slice(1)
      .map((part) => part.line)
      .join(',')
    const excerpt = selectedParts
      .map((part) => part.text)
      .join('\n')
      .trimEnd()
    output.push(`${path}:${lines || 1}\n${excerpt}`)
  }
  return output.join('\n\n')
}

/** Check the index against the same files and selectors as the reader. Never execute shell snippets. */
export function referenceErrors(index: string, files: Record<string, string>): string[] {
  const errors: string[] = []
  for (const path of Object.keys(files)) {
    const name = path.slice(directory.length + 1)
    if (!index.includes(`\`${name}\``) && !index.includes(`\`${path}\``)) {
      errors.push(`AGENTS.md is missing ${path}. Add a short topic and \`${name}\` to Reference docs.`)
    }
  }
  index.split(/\r\n?|\n/).forEach((line, i) => {
    for (const [, example] of line.matchAll(/`node scripts\/ref\.ts ([-\w: ]+)`/g)) {
      try {
        reference(files, example.trim().split(/\s+/))
      } catch (error) {
        errors.push(`AGENTS.md:${i + 1} ${(error as Error).message}`)
      }
    }
  })
  return errors
}

if (import.meta.main) {
  try {
    console.log(reference(readReferences(), process.argv.slice(2)))
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  }
}
