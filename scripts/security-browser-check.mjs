// Real browser checks for the briefing sandbox and the hosting CSP. No AWS calls or real credentials.
// Run `npx playwright install chromium` once, then `npm run test:browser`.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'esbuild'
import { chromium } from 'playwright'
import { parse } from 'yaml'
import { saveFailure } from './browser-failure.mjs'

const origin = 'https://command-center.test'
const yaml = parse(await readFile(new URL('../customHttp.yml', import.meta.url), 'utf8'))
const headers = Object.fromEntries(
  yaml.customHeaders.find((rule) => rule.pattern === '**').headers.map(({ key, value }) => [key, value]),
)
const bundle = await build({
  stdin: {
    contents: `import React from 'react';
      import {createRoot} from 'react-dom/client';
      import {BriefingFrame} from './src/components/BriefingFrame';
      const root=createRoot(document.getElementById('root'));
      window.showBriefing=(html)=>root.render(React.createElement(BriefingFrame,{
        briefing:{id:crypto.randomUUID(),title:'Security fixture',source:'Test',publishedAt:new Date().toISOString()},
        api:{load:async()=>html,markRead:()=>{}}
      }));`,
    resolveDir: process.cwd(),
    loader: 'tsx',
  },
  bundle: true,
  write: false,
  format: 'iife',
  jsx: 'automatic',
  define: { 'process.env.NODE_ENV': '"production"' },
})

const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || chromium.executablePath(),
})
try {
  const context = await browser.newContext()
  const page = await context.newPage()
  const network = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    network.push(url.href)
    if (url.origin === origin && url.pathname === '/') {
      return route.fulfill({
        status: 200,
        headers: { ...headers, 'content-type': 'text/html' },
        body: '<!doctype html><div id="root"></div><script src="/fixture.js"></script>',
      })
    }
    if (url.origin === origin && url.pathname === '/fixture.js') {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: bundle.outputFiles[0].text })
    }
    if (url.pathname === '/image.svg') {
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="green"/></svg>',
      })
    }
    // Even if a guard regresses, probes never leave the browser test's fake transport.
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, body: '{}' })
  })
  const failedRequests = []
  const browserMessages = []
  page.on('requestfailed', (request) =>
    failedRequests.push({ url: request.url(), error: request.failure()?.errorText }),
  )
  page.on('console', (message) => browserMessages.push(message.text()))
  await page.goto(origin)
  await page.waitForFunction(() => typeof window.showBriefing === 'function')

  const probe = `<script>
    window.probe=Promise.all([
      fetch('https://outside.test/leak').then(()=> 'allowed',()=> 'blocked'),
      fetch('/same-origin-leak').then(()=> 'allowed',()=> 'blocked'),
    ]);
    try {parent.localStorage.getItem('auth');window.parentAccess='allowed'} catch {window.parentAccess='blocked'};
    </script>`
  const cases = [
    `<!-- <head> --><html><head>${probe}</head><body>Comment trick</body></html>`,
    `${probe}<html><head><title>Early script</title></head><body>Early script</body></html>`,
    `<title><head></title>${probe}<p>Raw text trick</p>`,
    `<template><head></head></template>${probe}<p>Template trick</p>`,
  ]
  for (const html of cases) {
    await page.evaluate((markup) => window.showBriefing(markup), html)
    await page.waitForFunction((markup) => document.querySelector('iframe')?.srcdoc.endsWith(markup), html)
    const frame = page.frameLocator('iframe')
    await frame.locator('body').waitFor()
    const result = await frame
      .locator('body')
      .evaluate(async () => ({ fetches: await window.probe, parent: window.parentAccess }))
    assert.deepEqual(result, { fetches: ['blocked', 'blocked'], parent: 'blocked' })
  }
  assert.equal(
    network.some((url) => /leak/.test(url)),
    false,
    'briefing requests must be stopped before the network',
  )

  await page.evaluate(() =>
    window.showBriefing(`<!doctype html><html lang="en"><head><title>Interactive</title>
    <style>button { color: rgb(1, 2, 3) }</style></head><body>
    <button onclick="this.textContent='Expanded'">Expand</button>
    <img alt="fixture">
    <a href="#section">Jump</a><div style="height:1000px"></div><h2 id="section">Section</h2>
    </body></html>`),
  )
  const frame = page.frameLocator('iframe')
  await frame.getByRole('button', { name: 'Expand' }).click()
  assert.equal(
    await frame.getByRole('button', { name: 'Expanded' }).evaluate((button) => getComputedStyle(button).color),
    'rgb(1, 2, 3)',
  )
  assert.equal(await frame.locator('html').getAttribute('lang'), 'en')
  // Begin the media probe after Playwright attaches to the opaque frame, so routing covers it.
  await frame
    .getByAltText('fixture')
    .evaluate((image, url) => {
      image.src = url
      return image.decode()
    }, 'https://images.test/image.svg')
    .catch((error) => {
      console.error({ network, failedRequests, browserMessages })
      throw error
    })
  await frame.getByRole('link', { name: 'Jump' }).click()
  assert.equal(context.pages().length, 1, 'fragment links must stay in the briefing')

  // Host policy allows the app's actual AWS destinations but blocks an unrelated origin.
  const destinations = [
    'https://cognito-idp.us-east-1.amazonaws.com/',
    'https://cognito-identity.us-east-1.amazonaws.com/',
    'https://fixture.appsync-api.us-east-1.amazonaws.com/graphql',
    'https://outside.test/app-leak',
  ]
  const result = await page.evaluate(
    async (urls) =>
      Promise.all(
        urls.map((url) =>
          fetch(url).then(
            () => 'allowed',
            () => 'blocked',
          ),
        ),
      ),
    destinations,
  )
  assert.deepEqual(result, ['allowed', 'allowed', 'allowed', 'blocked'])
  console.log(
    'Browser security checks passed: hostile markup, fetch isolation, parent isolation, scripts, CSS, images, anchors and AWS connections.',
  )
  await context.close()
} catch (error) {
  for (const context of browser.contexts()) for (const page of context.pages()) await saveFailure(page)
  throw error
} finally {
  await browser.close()
}
