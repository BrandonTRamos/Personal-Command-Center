// Ticket 05. Two local Web builds, plus the real iPhone banner on the fake native
// bridge. A docs-only merge leaves both the installed worker and the marker at A.
import assert from 'node:assert/strict'
import { mkdtemp, rename, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { build, preview } from 'vite'
import { build as bundle } from 'esbuild'
import { resolveBuildInfo } from '../iphone/buildInfo.ts'
import { clock, extractDemo } from './demo.mjs'
import { states } from './more-states.mjs'

const A = 'a'.repeat(40),
  D = 'd'.repeat(40),
  B = 'b'.repeat(40)
const scheduled = resolveBuildInfo({
  env: { GITHUB_REF: 'refs/heads/main' },
  git: (command) => (command === 'log' ? D + '\x1fMerge docs [skip-cd]\n\0' + A + '\x1fRelease A\n\0' : D),
})
assert.deepEqual(scheduled, { commit: A, fromMain: true })
const marker = (sha, version) =>
  version === 'current'
    ? JSON.stringify({
        workflow_runs: [
          {
            head_branch: 'main',
            status: 'completed',
            conclusion: 'success',
            created_at: clock,
            run_number: sha === A ? 80 : 81,
            run_attempt: 2,
          },
        ],
      })
    : sha + ' ' + '0'.repeat(64) + '\n'
const browser = await chromium.launch({
  args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
})
const options = { viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', reducedMotion: 'reduce' }
const resume = (page) => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))

async function iphone(root, version) {
  const page = await browser.newPage(options)
  await page.clock.install({ time: new Date(clock) })
  const result = await bundle({
    stdin: {
      resolveDir: root,
      loader: 'jsx',
      contents: `
      import { createRoot } from 'react-dom/client'
      import { FakeNativeBridge } from './src/test/fakeNativeBridge'
      import { connectNativeBridge } from './src/native/bridgeState'
      import { BuildBanner } from './src/components/BuildBanner'
      import './src/index.css'
      const fake = new FakeNativeBridge()
      window.updates = fake.updates
      fake.updates.marker = ${JSON.stringify(marker(A, version))}
      connectNativeBridge(fake.openPage())
      createRoot(document.querySelector('main')).render(<BuildBanner />)
    `,
    },
    bundle: true,
    write: false,
    outdir: 'out',
    jsx: 'automatic',
    loader: { '.woff2': 'dataurl' },
    // The old app reads it under its former name.
    define: { [version === 'baseline' ? '__IPHONE_BUILD__' : 'IPHONE_BUILD_INFO']: JSON.stringify(scheduled) },
  })
  await page.setContent('<main class="app"></main>')
  await page.addStyleTag({ content: result.outputFiles.find((file) => file.path.endsWith('.css')).text })
  await page.addScriptTag({ content: result.outputFiles.find((file) => file.path.endsWith('.js')).text })
  await page.waitForFunction(() => window.updates.checks === 1)
  const prompt = page.getByRole('status')
  assert.equal(await prompt.count(), 0)
  await resume(page)
  assert.equal(await page.evaluate(() => window.updates.checks), 2)
  assert.equal(await prompt.count(), 0)
  await page.evaluate(
    (value) => {
      window.updates.marker = value
    },
    marker(B, version),
  )
  await page.clock.fastForward(30 * 60_000)
  await prompt.getByText('A newer version is ready.').waitFor()
  const action = prompt.getByRole('button', { name: 'Open TestFlight' })
  assert.equal(await prompt.getByRole('button').count(), 1)
  if (version === 'current') assert.ok((await action.boundingBox()).height >= 44, 'TestFlight tap height')
  await action.click()
  assert.equal(await page.evaluate(() => window.updates.openedTestFlight), 1)
  assert.ok(await prompt.isVisible())
  await page.evaluate(() => {
    window.updates.marker = null
  })
  await resume(page)
  await prompt.waitFor({ state: 'hidden' })
  await page.close()
  console.log(version, 'iPhone A, skipped docs, B, TestFlight, offline')
}

async function web(root, version) {
  const live = join(root, 'live')
  for (const release of ['A', 'B']) {
    await build({
      root,
      logLevel: 'error',
      build: { outDir: release === 'A' ? live : join(root, 'next') },
      plugins: [
        {
          name: 'local-release',
          transformIndexHtml: (html) => html.replace('<head>', '<head><meta name="release" content="' + release + '">'),
        },
      ],
    })
  }
  const server = await preview({
    root,
    configFile: false,
    logLevel: 'error',
    build: { outDir: live },
    preview: { host: '127.0.0.1', port: 0, headers: { 'Cache-Control': 'no-cache' } },
  })
  try {
    const origin = server.resolvedUrls.local[0]
    const page = await browser.newPage(options)
    const outside = []
    // Let Chromium handle requests through the installed worker. Block
    // DNS above and observe requests without intercepting them here.
    page.context().on('request', (request) => {
      if (/^https?:/.test(request.url()) && !request.url().startsWith(origin)) outside.push(request.url())
    })
    await page.clock.setFixedTime(new Date(clock))
    await page.goto(origin)
    await page.evaluate(() =>
      Promise.race([
        navigator.serviceWorker.ready.then(() => true),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Worker did not install')), 30000)),
      ]),
    )
    await page.reload()
    assert.ok(await page.evaluate(() => !!navigator.serviceWorker.controller))
    await page.getByRole('navigation', { name: 'Main' }).waitFor()
    const prompt = page.getByRole('status').filter({ hasText: 'A new version is available.' })
    const release = () => page.locator('meta[name=release]').getAttribute('content')
    assert.equal(await release(), 'A')
    // The skipped merge serves identical assets. Wait for a full update check.
    assert.equal(
      await page.evaluate(async () => !!(await (await navigator.serviceWorker.ready).update()).waiting),
      false,
    )
    assert.equal(await prompt.count(), 0)
    await page.context().setOffline(true)
    await resume(page)
    assert.equal(await prompt.count(), 0)
    await page.context().setOffline(false)
    await rename(live, join(root, 'old'))
    await rename(join(root, 'next'), live)
    await resume(page)
    await prompt.waitFor()
    assert.equal(await release(), 'A')
    await page.context().setOffline(true)
    await resume(page)
    assert.ok(await prompt.isVisible())
    assert.equal(await prompt.getByRole('button').count(), 1)
    const refresh = prompt.getByRole('button', { name: 'Refresh' })
    if (version === 'current') assert.ok((await refresh.boundingBox()).height >= 44, 'Refresh tap height')
    await page.context().setOffline(false)
    await Promise.all([page.waitForEvent('load'), refresh.click()])
    assert.equal(await release(), 'B')
    await page.getByRole('navigation', { name: 'Main' }).waitFor()
    assert.equal(await prompt.count(), 0)
    assert.deepEqual(outside, [])
    await page.close()
    console.log(version, 'Web A, skipped docs, offline, waiting B, Refresh')
  } finally {
    await server.close()
  }
}

try {
  for (const version of ['current', 'baseline']) {
    const root = await mkdtemp(join(tmpdir(), 'more-updates-'))
    try {
      await extractDemo(root, version)
      await iphone(root, version)
      await states(browser, root, version, options)
      await web(root, version)
    } finally {
      await rm(root, { recursive: true, force: true })
    }
  }
} finally {
  await browser.close()
}
