import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { docViolations } from './doc-limits.ts'

const directory = 'docs/reference'
const references: Record<string, string> = {}
for (const name of readdirSync(directory, { recursive: true, encoding: 'utf8' })) {
  if (name.endsWith('.md')) {
    const file = join(directory, name)
    references[file] = readFileSync(file, 'utf8')
  }
}

const errors = docViolations(readFileSync('AGENTS.md', 'utf8'), references)
for (const error of errors) console.error(error)
if (errors.length) process.exitCode = 1
