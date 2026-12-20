import { Buffer } from 'node:buffer'

const MAX_INDEX_BYTES = 12_000
const MAX_LINE_CHARACTERS = 1000
const LINE_ENDING = /\r\n?|\n/

export function docViolations(index: string, references: Record<string, string>): string[] {
  const errors: string[] = []
  const bytes = Buffer.from(index)
  if (bytes.length > MAX_INDEX_BYTES) {
    // If the limit splits a CRLF pair, the LF still belongs to the preceding line.
    const prefix = bytes.subarray(0, MAX_INDEX_BYTES).toString()
    const line = (bytes[MAX_INDEX_BYTES] === 10 ? prefix.replace(/\r$/, '') : prefix).split(LINE_ENDING).length
    errors.push(
      `AGENTS.md:${line} exceeds ${MAX_INDEX_BYTES} bytes (${bytes.length} total). Move feature detail into its reference doc.`,
    )
  }
  for (const [file, text] of Object.entries(references)) {
    text.split(LINE_ENDING).forEach((line, i) => {
      if ([...line].length > MAX_LINE_CHARACTERS) {
        errors.push(
          `${file}:${i + 1} exceeds ${MAX_LINE_CHARACTERS} characters. Split the text into shorter lines, one rule per line.`,
        )
      }
    })
  }
  return errors
}
