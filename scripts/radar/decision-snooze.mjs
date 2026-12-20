// Verify both layouts with a fictional question and no other open items.
import assert from 'node:assert/strict'
import { clock, withDemo } from './demo.mjs'

async function overnight(page) {
  await page.clock.install({ time: new Date(clock) })
  await page.route('**/src/data/mock.ts', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
      export * from '/src/data/mock.ts?original'
      export const mockSummaries = () => []
      export const mockDecisions = () => [{
        id: 'visit', text: 'Which visit?', source: 'Helper',
        createdAt: '2026-12-11T14:00:00.000Z', expiresAt: '2026-12-12T14:10:30.123Z',
        links: [{ label: 'Estimate', url: 'https://example.org/visit' }],
        choices: [{ id: 'am', label: 'Morning' }, { id: 'pm', label: 'Afternoon' }],
      }]
    `,
    }),
  )
}

await withDemo('current', async (open) => {
  for (const width of [375, 1216]) {
    const { page } = await open({ width, before: overnight })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const question = brief.getByRole('article', { name: 'Which visit?' })
    const snooze = question.getByRole('button', { name: 'Snooze question' })
    await snooze.waitFor({ timeout: 5000 })
    await page.clock.pauseAt(new Date('2026-12-11T14:42:00Z'))
    const original = await question.innerText()
    await snooze.click()
    const picker = question.getByRole('group', { name: 'Snooze until' })
    for (const name of ['For an hour', 'Until this evening (6 PM)', 'Until tomorrow morning (8 AM)', 'Cancel snooze']) {
      const box = await picker.getByRole('button', { name }).boundingBox()
      assert.ok(box.height >= 44 && box.width >= 44 && box.x >= 0 && box.x + box.width <= width)
    }
    await question.screenshot({ path: `.superpowers/decisions/snooze-${width}.png` })
    const tomorrow = picker.getByRole('button', { name: 'Until tomorrow morning (8 AM)' })
    if (width < 900) await tomorrow.tap()
    else await tomorrow.press('Enter')
    await brief.getByRole('status').filter({ hasText: 'Snoozed until tomorrow, 8:00 AM' }).waitFor({ timeout: 2000 })
    assert.match(await brief.textContent(), /All clear/i)
    assert.doesNotMatch(await brief.textContent(), /done|Undo|Which visit/i)
    await page.clock.fastForward(Date.parse('2026-12-12T12:59:59.999Z') - Date.parse('2026-12-11T14:42:00Z'))
    assert.equal(await question.count(), 0)
    await page.clock.runFor(1)
    await question.waitFor({ timeout: 2000 })
    assert.equal(await question.innerText(), original)
    assert.match(await brief.textContent(), /1 (thing needs you|open)/)
    await snooze.click()
    await page.clock.fastForward(630122)
    assert.equal(await picker.getByRole('button', { name: 'For an hour' }).count(), 1)
    await page.clock.runFor(1)
    await snooze.waitFor({ state: 'detached', timeout: 2000 })
    assert.equal(await picker.count(), 0)
    assert.equal(await question.count(), 1)
    await page.clock.setSystemTime(new Date('2026-12-12T14:11:00Z'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await brief.getByText('All clear').waitFor({ timeout: 2000 })
    assert.doesNotMatch(await brief.textContent(), /Which visit|done/i)
    console.log(width, 'snooze, confirmation, exact wake, picker cutoff and resume after expiry passed')
    await page.close()
  }
})
