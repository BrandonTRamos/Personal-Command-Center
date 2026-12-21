// States absent from the static gallery. Delay a demo article and leave out questions so checking off four summaries clears the brief.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT || '.superpowers/radar/08'
const button = (scope, name) => scope.getByRole('button', { name, exact: true })

function delayed(page) {
  return page.route('**/src/data/mock.ts', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
      export * from '/src/data/mock.ts?stock'
      export const mockDecisions = () => []
      import { mockBriefingHtml as stock } from '/src/data/mock.ts?stock'
      let available = false
      window.addEventListener('restore-demo', () => { available = true })
      export function mockBriefingHtml(id, title) {
        if (available || id !== 'br1') return stock(id, title)
        return new Promise((_, reject) => window.addEventListener('fail-demo',
          () => reject(Error('Demo page unavailable')), { once: true }))
      }
    `,
    }),
  )
}

for (const version of ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    for (const width of [390, 1216]) {
      const phone = width === 390
      const theme = phone ? 'light' : 'dark'
      const { page } = await open({ width, theme, before: delayed })
      const capture = async (name) => {
        await page.mouse.move(0, 0)
        await page.screenshot({ path: output + '/' + [name, width, theme, version].join('-') + '.png' })
      }
      const nav = page.getByRole('navigation', { name: 'Main' })
      const brief = page.getByRole('region', { name: 'Your brief' })
      for (let n = 0; n < 4; n++) await brief.getByRole('checkbox').first().click()
      await brief
        .getByText(/All clear/i)
        .first()
        .waitFor()
      await button(brief, 'Undo').waitFor()
      await capture('clear')
      await button(brief, 'Undo').click()
      assert.equal(await brief.getByRole('checkbox').count(), 1)
      await button(nav, /^Briefings/).click()
      const first = button(page, /Evening Edition/).first()
      if (phone) await first.click()
      await page.getByText('Loading…', { exact: true }).first().waitFor()
      await capture('loading')
      await page.evaluate(() => window.dispatchEvent(new Event('fail-demo')))
      await page.getByText(/Couldn't load this briefing. Demo page unavailable/).waitFor()
      await capture('failure')
      if (phone) await button(page, 'Back').click()
      else await button(page, /X Trends Briefing/).click()
      await page
        .getByText(/1 unread · Kept/)
        .first()
        .waitFor()
      await page.evaluate(() => window.dispatchEvent(new Event('restore-demo')))
      await first.click()
      await button(page.frameLocator('iframe'), 'Toggle summaries').waitFor()
      if (phone) {
        await button(page, 'Back').click()
        await button(nav, /^More/).click()
        await button(page.getByRole('navigation', { name: 'More' }), /Orders/).click()
      } else await button(nav, 'Orders').click()
      await button(page, /Running shoes.*Shipped/i).click()
      const edit = page.getByRole('dialog', { name: 'Edit order' })
      await edit.getByLabel('Tracking link').fill('invalid')
      const error = edit.getByRole('alert').filter({ hasText: /must start with/ })
      await error.waitFor()
      await error.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      assert.ok(await button(edit, 'Save').isDisabled())
      const message = await error.boundingBox()
      assert.ok(message.y + message.height < (await button(edit, 'Save').boundingBox()).y)
      await capture('invalid')
      // A cold notification link must open the requested edition, even when it
      // isn't the newest. Navigation also consumes the URL on both layouts.
      await page.goto(new URL('?briefing=br2', page.url()).href)
      const expand = button(page.frameLocator('iframe'), 'Expand').first()
      await expand.waitFor()
      assert.equal(new URL(page.url()).search, '')
      await expand.click()
      await page
        .frameLocator('iframe')
        .getByText(/More detail on trend 1/)
        .waitFor()
      await page.close()
      console.log(version, width, 'clear, Undo, loading, failed, restored, validation, cold briefing link')
    }
  })
}
