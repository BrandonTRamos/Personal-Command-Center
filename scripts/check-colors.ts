import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fixedColors } from './color-tokens.ts'

// Only stylesheets and components. Icons, the web manifest and the launch screen (index.html) can't use tokens.
const errors = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((name) => /\.(css|tsx)$/.test(name) && !name.endsWith('.test.tsx'))
  .sort()
  .flatMap((name) => {
    const file = join('src', name)
    return fixedColors(file, readFileSync(file, 'utf8'))
  })
for (const error of errors) console.error(error)
if (errors.length) process.exitCode = 1
