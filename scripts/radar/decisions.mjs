// Fictional data only. Run with BROWSER=webkit or the default Chromium.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

await withDemo('current', async open => {
  for (const width of [375, 1216]) {
    const { page } = await open({ width, theme: width < 900 ? 'light' : 'dark' })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const question = brief.getByRole('article', { name: 'Which inspection visit should I request?' })
    await question.waitFor({ timeout: 5000 })
    assert.match(await question.innerText(), /House agent/i)
    assert.match(await question.innerText(), /Dec 11.*3:41 PM/i)
    assert.equal(await question.getByRole('checkbox').count(), 0)
    assert.equal(await question.getByRole('button').count(), 0)
    assert.equal(await question.getByRole('link').count(), 2)
    assert.equal(await question.getByRole('link', { name: 'Review the inspection estimate' }).getAttribute('href'),
      'https://example.org/inspection')
    const labels = await question.getByRole('listitem').allTextContents()
    assert.deepEqual(labels, [
      'Tuesday morning, with the full furnace and thermostat check',
      'Friday afternoon, with the same inspection', 'Skip this visit',
    ])
    for (const el of await question.locator('a, li').all()) {
      assert.ok(await el.evaluate(el => el.scrollWidth <= el.clientWidth + 1))
      const box = await el.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width)
    }
    assert.match(await brief.innerText(), /Daycare pickup.*Which inspection.*Spending is/s)
    const checks = brief.getByRole('checkbox')
    assert.equal(await checks.count(), 4)
    for (let i = 0; i < 4; i++) await checks.first().click()
    assert.doesNotMatch(await brief.innerText(), /All clear/i)
    assert.match(await brief.textContent(), /1 (thing needs you|open).*4 done/s)
    await brief.getByRole('button', { name: 'Undo' }).click()
    assert.equal(await checks.count(), 1)
    await page.reload()
    await page.locator('#splash').waitFor({ state: 'detached' })
    await question.waitFor()
    assert.deepEqual(await question.getByRole('listitem').allTextContents(), labels)
    await question.screenshot({ path: `.superpowers/decisions/${width}.png` })
    console.log(width, 'question, local deadline, links, counts, Undo and reload passed')
    await page.close()
  }

  const { page } = await open({ width: 375, before: offlineReload })
  const question = page.getByRole('article', { name: 'Which delivery?' })
  await question.waitFor()
  // Allow the debounced cache save before dropping the connection.
  await page.waitForTimeout(700)
  await page.reload()
  await question.waitFor({ timeout: 5000 })
  assert.match(await question.innerText(), /Courier.*Front porch.*Front desk/is)
  console.log('Saved question survived reload without a second feed')
  await page.close()
})

// Supply a fictional synced row to the live brief, then disconnect on reload.
// Only the saved copy can supply the question on the second load.
async function offlineReload(page) {
  await page.route('**/src/lib/useSummaries.ts', async route => {
    const response = await route.fetch()
    const body = (await response.text()).replace('/src/lib/backend.ts', '/demo-decisions.js')
    await route.fulfill({ response, body })
  })
  await page.route('**/demo-decisions.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `
      import { resumeDataCache } from '/src/lib/dataCache.ts'
      resumeDataCache()
      const online = !sessionStorage.getItem('feed-read')
      sessionStorage.setItem('feed-read', 'yes')
      const model = items => ({ observeQuery: () => ({ subscribe({ next }) {
        if (online) next({ items, isSynced: true })
        return { unsubscribe() {} }
      }}) })
      export const backendConfigured = true
      export const client = { models: { Summary: model([]), Decision: model([{
        id: 'fictional', requestKey: 'delivery', source: 'Courier', text: 'Which delivery?',
        createdAt: '2026-12-11T13:00:00.000Z', expiresAt: '2026-12-11T18:00:00.000Z',
        choices: [{ id: 'porch', label: 'Front porch' }, { id: 'desk', label: 'Front desk' }],
      }]) } }
    `,
  }))
}
