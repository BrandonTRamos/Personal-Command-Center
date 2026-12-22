// What a failed browser check leaves behind: a screenshot of the page as it was. Demo and made-up pages only.
import { mkdir } from 'node:fs/promises'
import { basename } from 'node:path'

/** `Checks` uploads this folder when a browser check fails (.github/workflows/ci.yml). */
const FOLDER = '.superpowers/browser-failures'
let count = 0

export async function saveFailure(page) {
  const path = `${FOLDER}/${basename(process.argv[1], '.mjs')}-${++count}.png`
  try {
    await mkdir(FOLDER, { recursive: true })
    await page.screenshot({ path, animations: 'disabled', timeout: 10000 })
    console.error(`Screenshot: ${path}`)
  } catch (error) {
    // The check's own error matters more than a missing picture.
    console.error(`No screenshot: ${error.message}`)
  }
}

/** Every page still open. */
export async function saveFailures(browser) {
  for (const context of browser.contexts()) for (const page of context.pages()) await saveFailure(page)
}
