import { Buffer } from 'node:buffer'

const INDEX_BYTES = 12_000
const LINE_CHARACTERS = 1000

export function docViolations(index: string, references: Record<string, string>): string[] {
  const errors: string[] = []
  const bytes = Buffer.from(index)
  if (bytes.length > INDEX_BYTES) {
    const line = bytes.subarray(0, INDEX_BYTES).toString().split('\n').length
    errors.push(
      `AGENTS.md:${line} exceeds ${INDEX_BYTES} bytes (${bytes.length} total). Move feature detail into its reference doc.`,
    )
  }
  for (const [file, text] of Object.entries(references)) {
    text.split(/\r\n?|\n/).forEach((line, i) => {
      if ([...line].length > LINE_CHARACTERS) {
        errors.push(`${file}:${i + 1} exceeds ${LINE_CHARACTERS} characters. Break the line into one rule per line.`)
      }
    })
  }
  return errors
}
