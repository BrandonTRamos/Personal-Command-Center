import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build } from 'vite'

/**
 * Builds a client in this Vite mode, from the real config, and gives back what
 * `read` makes of the folder it is in, which is then removed. `production` is
 * the Web app (what Amplify Hosting serves), `iphone` what the iPhone app's
 * shell bundles.
 */
export async function readBuild<T>(mode: 'production' | 'iphone', read: (outDir: string) => T): Promise<T> {
  const outDir = mkdtempSync(join(tmpdir(), `command-${mode}-`))
  try {
    await build({ mode, logLevel: 'error', build: { outDir, emptyOutDir: true } })
    return read(outDir)
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
}
