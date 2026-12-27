// Local Playwright fixtures for the Radar tickets. Run from the repository root.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, webkit } from 'playwright'
import { createServer } from 'vite'
import { saveFailure, saveFailures } from '../browser-failure.mjs'
import { takeTurn } from '../machine-turn.ts'

export const baseline = '74bda09ead5e430d46e2800f68386d88691553af'
export const clock = '2026-12-11T09:41:00-05:00'

/** The phone keeps one brief item open, so open the wanted one first. Desktop has no rows to open. */
export async function openInBrief(item) {
  const row = item.locator('.brief-row[aria-expanded="false"]')
  if (await row.count()) await row.first().click()
}

/** Updates start as one folded row on both layouts. */
export async function openUpdates(brief) {
  const row = brief.locator('.brief-updates[aria-expanded="false"]')
  if (await row.count()) await row.click()
}

/** Check off ordinary items and then updates, opening the next one when a question is in the way. */
export async function checkOffBrief(brief, count) {
  for (let i = 0; i < count; i++) {
    if (!(await brief.getByRole('checkbox').count())) {
      await openInBrief(brief.getByRole('listitem').filter({ hasNot: brief.getByRole('article') }))
    }
    if (!(await brief.getByRole('checkbox').count())) await openUpdates(brief)
    await brief.getByRole('checkbox').first().click()
  }
}

// Only app inputs, never production outputs or a shared build. The caller owns the temporary root.
export async function extractDemo(root, version) {
  const paths = [
    'amplify',
    'src',
    'public',
    'index.html',
    'package.json',
    'vite.config.ts',
    'scripts/iphone',
    'tsconfig.json',
    'tsconfig.app.json',
    'tsconfig.node.json',
  ]
  const options = { maxBuffer: 32 * 1024 ** 2 }
  const archive =
    version === 'baseline'
      ? execFileSync('git', ['archive', baseline, ...paths], options)
      : execFileSync('tar', ['-c', ...paths], options)
  execFileSync('tar', ['-x', '-C', root], { input: archive })
  await symlink(resolve('node_modules'), join(root, 'node_modules'))
}

export async function withDemo(version, run) {
  await takeTurn()
  const temp = await mkdtemp(join(tmpdir(), 'radar-'))
  let server, browser
  try {
    const root = version === 'baseline' ? temp : process.cwd()
    if (version === 'baseline') await extractDemo(root, version)
    process.env.VITE_DEMO = '1'
    server = await createServer({
      root,
      logLevel: 'error',
      cacheDir: join(temp, 'cache'),
      server: {
        host: '127.0.0.1',
        port: 0,
        fs: { allow: [root, resolve('node_modules'), temp] },
        watch: null,
        hmr: false,
      },
    })
    await server.listen()
    const origin = server.resolvedUrls.local[0]
    browser =
      process.env.BROWSER === 'webkit'
        ? await webkit.launch()
        : await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH })
    const errors = []
    let pictured = 0
    async function open({
      width,
      theme,
      path = '',
      prototype,
      before,
      advanceClock = false,
      motion = false,
      hasTouch = width < 900,
      isMobile = false,
    }) {
      const phone = width < 900
      const page = await browser.newPage({
        viewport: prototype ? { width: 1500, height: 1100 } : { width, height: 844 },
        timezoneId: 'America/New_York',
        locale: 'en-US',
        hasTouch,
        isMobile,
        colorScheme: theme,
        reducedMotion: motion ? 'no-preference' : 'reduce',
        serviceWorkers: 'block',
      })
      page.setDefaultTimeout(30000)
      // An error in the app fails the run only at its end, when this page is gone.
      const close = page.close.bind(page)
      page.close = async (options) => {
        if (errors.length > pictured) {
          pictured = errors.length
          await saveFailure(page)
        }
        await close(options)
      }
      page.on('pageerror', (error) => errors.push(error.message))
      await page.route(/^https?:/, (route) => {
        if (route.request().url().startsWith(origin)) return route.continue()
        errors.push('Unexpected external request')
        return route.abort()
      })
      if (advanceClock) await page.clock.install({ time: new Date(clock) })
      else await page.clock.setFixedTime(new Date(clock))
      if (before) await before(page)
      if (prototype) {
        const url = pathToFileURL(resolve('docs/mockups/radar/index.html'))
        url.search = new URLSearchParams({ variant: 'C', view: phone ? 'Mobile' : 'Web', theme, page: prototype })
        await page.goto(url.href)
        // Only remove the simulated OS and device surround. Keep the reference's safe area.
        await page.addStyleTag({
          content: '#demo .canvas {border-radius:0;box-shadow:none} .os,.home-indicator {visibility:hidden}',
        })
        const canvas = page.locator(phone ? '.canvas.phone' : '.canvas.web')
        await canvas.waitFor()
        const box = await canvas.boundingBox()
        assert.deepEqual([box.width, box.height], [width, 844])
        return { page, surface: canvas }
      }
      await page.goto(origin + path)
      await page.getByRole('navigation', { name: 'Main' }).waitFor()
      await page.locator('#splash').waitFor({ state: 'detached' })
      assert.ok(
        await page.evaluate(async () => {
          await document.fonts.ready
          return (await document.fonts.load('550 15px "Manrope Variable"', 'Today')).length > 0
        }),
        'Manrope must load locally',
      )
      return { page, surface: page }
    }
    try {
      await run(open)
      assert.deepEqual(errors, [], 'The app must run without errors or outside requests')
    } catch (error) {
      if (errors.length) console.error('Errors in the app:', errors)
      await saveFailures(browser)
      throw error
    }
  } finally {
    await browser?.close()
    await server?.close()
    await rm(temp, { recursive: true, force: true })
  }
}
