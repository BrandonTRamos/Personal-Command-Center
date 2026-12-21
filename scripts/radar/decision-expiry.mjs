// Exercise the shared Today screen with two fictional deadlines between minute ticks.
import assert from 'node:assert/strict'
import { clock, withDemo } from './demo.mjs'

async function timedQuestions(page) {
  await page.clock.install({ time: new Date(clock) })
  await page.route('**/src/data/mock.ts', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
      export * from '/src/data/mock.ts?original'
      export const mockSummaries = () => []
      export const mockDecisions = () => [
        { id: 'visit', text: 'Which visit?', expiresAt: '2026-12-11T14:41:30.123Z' },
        { id: 'delivery', text: 'Which delivery?', expiresAt: '2026-12-11T14:41:50.000Z' },
      ].map(question => ({
        ...question, source: 'Helper', createdAt: '2026-12-10T23:00:00.000Z',
        choices: [{ id: 'am', label: 'Morning' }, { id: 'pm', label: 'Afternoon' }],
      }))
    `,
    }),
  )
}

await withDemo('current', async (open) => {
  for (const width of [375, 1216]) {
    const { page } = await open({ width, before: timedQuestions })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const visit = brief.getByRole('article', { name: 'Which visit?' })
    await visit.waitFor({ timeout: 5000 })
    await page.clock.pauseAt(new Date('2026-12-11T14:41:30.122Z'))
    assert.match(await brief.textContent(), /2 (things need you|open)/)
    await page.clock.runFor(1)
    await visit.waitFor({ state: 'detached', timeout: 2000 })
    assert.match(await brief.textContent(), /1 (thing needs you|open).*Which delivery/s)
    assert.doesNotMatch(await brief.textContent(), /done/i)
    // On the phone the question left takes the expired one's place.
    assert.ok(
      await brief
        .getByRole('article', { name: 'Which delivery?' })
        .getByRole('button', { name: 'Morning', exact: true })
        .isVisible(),
    )
    // A suspended app resumes after the other deadline without firing the timer.
    await page.clock.setSystemTime(new Date('2026-12-11T14:41:55Z'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await brief.getByText('All clear').waitFor({ timeout: 2000 })
    assert.doesNotMatch(await brief.textContent(), /done|Which delivery/i)
    console.log(width, 'exact expiry, resume, counts and All clear passed')
    await page.close()
  }
})
