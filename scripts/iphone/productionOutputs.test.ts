import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { build, type Rolldown } from 'vite'
import { livePage, outputsIn } from './productionOutputs.ts'

// The backend's configuration, read back out of the scripts the Web app serves. Each
// script here is really built, importing the file as src/lib/backend.ts does, so the
// tests hold for whatever form the bundler gives it.

const dirs: string[] = []
afterEach(() => dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })))

async function builtWith(outputs: unknown): Promise<string> {
  const root = mkdtempSync(join(tmpdir(), 'command-outputs-'))
  dirs.push(root)
  if (outputs) writeFileSync(join(root, 'amplify_outputs.json'), JSON.stringify(outputs))
  writeFileSync(
    join(root, 'main.js'),
    `const outputs = import.meta.glob('./amplify_outputs.json', { eager: true, import: 'default' })
     const found = Object.values(outputs)[0]
     globalThis.configure(found?.auth ? found : { auth: 'none', data: 'none' })`,
  )
  const result = (await build({
    root,
    configFile: false,
    logLevel: 'error',
    build: { write: false, rolldownOptions: { input: join(root, 'main.js') } },
  })) as Rolldown.RolldownOutput
  return result.output[0].code
}

/** Every kind of value the file holds, with a data part long enough to be bundled as text. */
const outputs = {
  auth: {
    user_pool_id: 'us-east-1_example',
    user_pool_client_id: 'client',
    mfa_methods: ['TOTP'],
    mfa_configuration: 'REQUIRED',
    username_attributes: ['email'],
    password_policy: { min_length: 8, require_numbers: true },
    unauthenticated_identities_enabled: false,
  },
  data: {
    url: 'https://example.com/graphql',
    default_authorization_type: 'AMAZON_COGNITO_USER_POOLS',
    model_introspection: {
      version: 1,
      models: Object.fromEntries(
        Array.from({ length: 200 }, (_, i) => [
          `Model${i}`,
          { name: `It's "quoted" \`${i}\` \\ \${x}`, isArray: false, key: null },
        ]),
      ),
    },
  },
  custom: { mcpUrl: 'https://example.com/mcp/' },
  version: '1.5',
}

describe("reading the backend's configuration out of a built script", () => {
  it('gives back the file the script was built with', async () => {
    expect(outputsIn(await builtWith(outputs))).toEqual(outputs)
  })

  it('gives back a short one too', async () => {
    const short = {
      auth: outputs.auth,
      data: { url: 'https://example.com/graphql', model_introspection: {} },
      version: '1.5',
    }

    expect(outputsIn(await builtWith(short))).toEqual(short)
  })

  it('fails on a script built without one', async () => {
    const script = await builtWith(null)

    expect(() => outputsIn(script)).toThrow(/no backend configuration/i)
  })
})

describe('the live page', () => {
  // The bundler puts the configuration in a chunk that the page's script imports, not in the script itself.
  it("finds the configuration in a chunk that the page's script imports", async () => {
    const config = await builtWith(outputs)
    const served: Record<string, string> = {
      '/': '<html><script type="module" crossorigin src="/assets/index-a.js"></script></html>',
      '/assets/index-a.js': 'import{a as e}from"./jsx-b.js";import"./side-c.js";import{c as t}from"./config-d.js";e(t)',
      '/assets/jsx-b.js': 'export const a=1',
      '/assets/side-c.js': 'console.log(1)',
      '/assets/config-d.js': `${config};export const c=1`,
    }
    const asked: string[] = []
    const get = async (path: string) => {
      asked.push(path)
      if (path in served) return served[path]
      throw new Error(`${path}: HTTP 404`)
    }

    const live = await livePage(get)

    expect(live.page).toBe(served['/'])
    expect(live.outputs).toEqual(outputs)
    // Never a dynamic import: the screens loaded later hold no configuration.
    expect(asked.every((path) => path in served)).toBe(true)
  })

  it('fails when no script it loads holds one', async () => {
    const served: Record<string, string> = {
      '/': '<html><script type="module" crossorigin src="/assets/index-a.js"></script></html>',
      '/assets/index-a.js': 'import"./b.js";import("./lazy.js")',
      '/assets/b.js': 'console.log(1)',
    }
    const get = async (path: string) => {
      if (path in served) return served[path]
      throw new Error(`${path}: HTTP 404`)
    }

    await expect(livePage(get)).rejects.toThrow(/no backend configuration/i)
    await expect(livePage(async () => '<html></html>')).rejects.toThrow(/no script/i)
  })
})
