import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { parse } from 'yaml'
import { readBuild } from './buildClient.ts'
import { readBuildInfo } from './buildInfo.ts'

// What each client's build leaves on disk, from the real Vite config: the Web
// app's is what Amplify Hosting serves, the iPhone app's is what its shell bundles.

/** What the Refresh banner says (src/components/UpdateBanner.tsx). */
const REFRESH_BANNER = 'A new version is available'
/** What the iPhone app's build banner says (src/components/BuildBanner.tsx). */
const BUILD_BANNER = ['A newer version is ready', 'Open TestFlight']
/** Capacitor's way to a Swift plugin, and calls only the native bridge makes. */
const NATIVE = [
  'registerPlugin',
  'openedFrom',
  'savedAddress',
  'removeDelivered',
  'testFlightRelease',
  'openTestFlight',
  'The keychain can’t be read',
]
/** Words only the iPhone app's notifications UI uses, from modules the Web build must drop. */
const IPHONE_NOTIFY_WORDS = ["Allow notifications for Command in the iPhone's Settings.", 'cc-apple-push']

interface Built {
  files: string[]
  page: string
  /** Each text file's contents (the folder is gone once read). */
  texts: Record<string, string>
  /** Everything the page can run, as one text. Too long to print: assert on `includes`, not `toContain`. */
  scripts: string
}

function readClient(outDir: string): Built {
  const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(outDir.length + 1))
  const read = (name: string) => readFileSync(join(outDir, name), 'utf8')
  const texts = Object.fromEntries(
    files.filter((name) => /\.(html|js|css|json|webmanifest|svg)$/.test(name)).map((name) => [name, read(name)]),
  )
  return {
    files,
    texts,
    page: read('index.html'),
    scripts: files
      .filter((name) => name.endsWith('.js'))
      .map(read)
      .join('\n'),
  }
}

// Vitest sets NODE_ENV to "test", which would build the app in development mode.
const nodeEnv = process.env.NODE_ENV
beforeAll(() => void (process.env.NODE_ENV = 'production'))
afterAll(() => void (process.env.NODE_ENV = nodeEnv))

describe('the iPhone app', () => {
  let iphone: Built
  beforeAll(async () => void (iphone = await readBuild('iphone', readClient)), 120_000)

  it('has no service worker', () => {
    expect(iphone.files.filter((name) => /(^|\/)(sw|push-sw|registerSW|workbox-[^/]*)\.js$/.test(name))).toEqual([])
    expect(iphone.scripts.includes('/sw.js')).toBe(false)
  })

  it('has none of what installs the Web app to a home screen', () => {
    expect(iphone.files.filter((name) => /manifest|icon|favicon|pwa-/.test(name))).toEqual([])
    expect(iphone.page).not.toMatch(/rel="(manifest|icon|apple-touch-icon)"/)
  })

  it('has the build banner and its commit, and no Refresh banner', () => {
    // Not always HEAD: a notes-only [skip-cd] merge is never deployed, so the build names the commit before it.
    const { commit } = readBuildInfo()
    expect(commit).toMatch(/^[0-9a-f]{40}$/)
    expect(iphone.scripts.includes(REFRESH_BANNER)).toBe(false)
    for (const text of BUILD_BANNER) expect(iphone.scripts.includes(text), text).toBe(true)
    expect(iphone.scripts.includes(commit)).toBe(true)
  })

  // Hosting headers don't reach bundled files, so the page carries the live site's policy itself (docs/security.md).
  it("carries the live site's content security policy, before anything it loads", () => {
    const head = iphone.page.slice(0, iphone.page.indexOf('</head>'))
    const tag = /<meta http-equiv="Content-Security-Policy" content="([^"]*)" \/>/.exec(head)
    expect(tag).not.toBeNull()
    expect(head.indexOf(tag![0])).toBeLessThan(head.search(/<script|<link|<style/))
    expect(directives(tag![1])).toEqual(directives(liveSitePolicy()).filter((d) => !d.startsWith('frame-ancestors ')))
    // A page can't set frame-ancestors (browsers ignore it there); briefings stay framed only from the app itself.
    expect(tag![1]).toContain("frame-src 'self' about:")
  })

  it('turns Capacitor’s logging off, so no sign-in token is printed', () => {
    expect(JSON.parse(readFileSync('capacitor.config.json', 'utf8')).loggingBehavior).toBe('none')
  })

  it('has the native bridge and iPhone notifications switch', () => {
    for (const text of [...NATIVE, ...IPHONE_NOTIFY_WORDS]) expect(iphone.scripts.includes(text), text).toBe(true)
  })

  // Push.swift takes notifications instead, from before launching ends, so a cold launch's tap isn't lost.
  it('leaves notifications to our own Swift, not Capacitor', () => {
    expect(JSON.parse(readFileSync('capacitor.config.json', 'utf8')).ios.handleApplicationNotifications).toBe(false)
  })
})

describe('the Web app', () => {
  let web: Built
  beforeAll(async () => void (web = await readBuild('production', readClient)), 120_000)

  it('keeps its service worker, home-screen pieces and Refresh banner', () => {
    expect(web.files).toEqual(
      expect.arrayContaining([
        'sw.js',
        'push-sw.js',
        'manifest.webmanifest',
        'favicon.svg',
        'apple-touch-icon.png',
        'pwa-512.png',
      ]),
    )
    expect(web.page).toContain('rel="manifest"')
    expect(web.page).toContain('rel="apple-touch-icon"')
    expect(web.scripts.includes(REFRESH_BANNER)).toBe(true)
  })

  it('keeps the sign-in controls and authenticator setup styles out of the offline download', () => {
    const sheet = web.files.find((name) => /\/SignInScreen-.*\.css$/.test(name))
    expect(sheet).toBeDefined()
    const css = readText(web, sheet!)
    for (const selector of [
      '[data-amplify-authenticator]',
      '.amplify-passwordfield',
      '.amplify-alert',
      '[data-amplify-copy]',
    ]) {
      expect(css.includes(selector), selector).toBe(true)
    }
    expect(css.includes('.amplify-storage-browser')).toBe(false)
    expect(web.page.includes(sheet!)).toBe(false)
    expect(readText(web, 'sw.js').includes('SignInScreen-')).toBe(false)
  })

  it('has no native code and no build banner', () => {
    for (const text of BUILD_BANNER) expect(web.scripts.includes(text), text).toBe(false)
    for (const text of NATIVE) expect(web.scripts.includes(text), text).toBe(false)
    expect(web.files.filter((name) => /capacitor/i.test(name))).toEqual([])
  })

  // The cheap part of "the Web build is unchanged by the iPhone work" (docs/iphone/README.md, "The web build"). Every
  // iPhone-only branch is a written-out `import.meta.env.MODE === 'iphone'`, which the Web build folds away: one that
  // isn't folded (a shared constant, a helper) leaves the word in its scripts.
  it('folds away every check for the iPhone build, and drops the modules only it uses', () => {
    for (const name of web.files) expect(readText(web, name).includes('iphone'), name).toBe(false)
    for (const words of IPHONE_NOTIFY_WORDS) expect(web.scripts.includes(words), words).toBe(false)
    expect(
      web.files.filter((name) =>
        /bridge|native|applePush|notificationTaps|iphoneStart|iphoneSession|sessionState/i.test(name),
      ),
    ).toEqual([])
  })

  it('takes its policy from the hosting headers, not from the page', () => {
    expect(web.page).not.toContain('Content-Security-Policy')
  })
})

const readText = (built: Built, name: string) => built.texts[name] ?? ''

/** The policy customHttp.yml has hosting send with every page of the live site. */
function liveSitePolicy(): string {
  const { customHeaders } = parse(readFileSync('customHttp.yml', 'utf8')) as {
    customHeaders: { pattern: string; headers: { key: string; value: string }[] }[]
  }
  return customHeaders.find((rule) => rule.pattern === '**')!.headers.find((h) => h.key === 'Content-Security-Policy')!
    .value
}

const directives = (policy: string) =>
  policy
    .split(';')
    .map((d) => d.trim())
    .filter(Boolean)
