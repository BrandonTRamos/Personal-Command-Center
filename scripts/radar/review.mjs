// PR 109. Exercise the rendered controls with only fictional records.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const button = (root, name) => root.getByRole('button', { name })
async function visit(page, name) {
  await button(page.getByRole('navigation', { name: 'Main' }), name).click()
  await page.mouse.move(0, 0)
}
const capture = async (page, name) => {
  if (process.env.RADAR_OUTPUT) await page.screenshot({ path: process.env.RADAR_OUTPUT + '/' + name + '.png' })
}

function busyDay(page) {
  return page.route('**/src/data/mock.ts', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
      export * from '/src/data/mock.ts?stock'
      import * as stock from '/src/data/mock.ts?stock'
      export const mockEvents = now => [
        ...stock.mockEvents(now),
        ...Array.from({ length: 7 }, (_, i) => ({
          id: 'day-' + i, date: '2026-12-11', time: 'All day', start: 0, end: 0,
          title: 'Day event ' + (i + 1), where: '', calendar: 'Family', allDay: true,
        })),
      ]
    `,
    }),
  )
}

async function phone(open) {
  for (const [height, zoom] of [
    [667, 1],
    [568, 1.25],
    [430, 1],
  ]) {
    const { page } = await open({ width: 375, theme: zoom === 1 ? 'light' : 'dark', before: busyDay })
    await page.setViewportSize({ width: 375, height })
    await page.evaluate((scale) => {
      document.documentElement.style.zoom = scale
    }, zoom)
    await visit(page, 'Calendar')
    const standup = button(page, /^Standup/)
    const tabs = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
    const tapMeeting = async () => {
      const box = await standup.boundingBox()
      assert.ok(box.y + box.height <= tabs.y, `Standup ends at ${box.y + box.height}, tabs start at ${tabs.y}`)
      await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
      const dialog = page.getByRole('dialog')
      await dialog.getByText('Standup', { exact: true }).waitFor()
      await button(dialog, 'Close').tap()
    }
    await tapMeeting()
    for (const name of ['Jake’s birthday', ...Array.from({ length: 7 }, (_, i) => 'Day event ' + (i + 1))]) {
      const event = button(page, name)
      await event.tap()
      const dialog = page.getByRole('dialog')
      await dialog.getByText(name, { exact: true }).waitFor()
      await button(dialog, 'Close').tap()
    }
    await capture(page, 'calendar-375-' + height)
    await tapMeeting()
    await page.close()
    console.log(height, zoom, 'all eight all-day events and Standup')
  }
}

async function reader(open) {
  const { page } = await open({ width: 1216, theme: 'dark' })
  await visit(page, /^Briefings/)
  const feed = page.getByRole('navigation', { name: 'Briefings' })
  const today = feed.getByRole('region', { name: 'Today' })
  const trends = button(today, /X Trends/)
  const newest = button(today, /Evening Edition/)
  for (const row of [trends, newest]) {
    await row.press('Enter')
    assert.equal(await row.getAttribute('aria-current'), 'true')
    assert.ok(
      await row.evaluate(
        (el) =>
          el === document.activeElement && el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none',
      ),
      'keep visible focus on the selected headline',
    )
  }
  await capture(page, 'reader-focus')
  await page.keyboard.press('Tab')
  assert.ok(await trends.evaluate((el) => el === document.activeElement))
  await trends.click()
  await page.getByRole('region', { name: /X Trends/ }).waitFor()
  assert.equal(await newest.getAttribute('aria-current'), null)
  await page.close()
  console.log('Desktop headline focus')
}

async function unread(open) {
  const { page } = await open({
    width: 1216,
    theme: 'light',
    before: (tab) =>
      tab.route('**/src/data/mock.ts', (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `
        export * from '/src/data/mock.ts?stock'
        import * as stock from '/src/data/mock.ts?stock'
        export const mockBriefings = now => stock.mockBriefings(now).map((edition, i) =>
          i === 3 ? { ...edition, readAt: undefined } : edition)
      `,
        }),
      ),
  })
  await visit(page, /^Briefings/)
  const categories = page.getByRole('combobox', { name: 'Filter editions by category' })
  const feed = page.getByRole('navigation', { name: 'Briefings' })
  await page.getByText(/2 unread · Kept/).waitFor()
  await categories.selectOption('film')
  assert.equal(await feed.getByRole('button').count(), 2)
  assert.equal(await button(feed, /Weekend Box Office.*Unread/).count(), 1)
  await page.getByRole('region', { name: /Evening Edition/ }).waitFor()
  await categories.selectOption('all')
  await capture(page, 'older-unread')
  await button(feed, /Morning Edition.*Unread/).press('Enter')
  await page.getByText(/1 unread · Kept/).waitFor()
  assert.equal(await button(feed, /Morning Edition.*Unread/).count(), 0)
  await page.close()
  console.log('fourth edition unread until opened')
}

async function week(open) {
  for (const width of [900, 1216, 1440]) {
    const { page } = await open({ width, theme: width === 900 ? 'dark' : 'light', hasTouch: true })
    await visit(page, 'Calendar')
    const grid = page.getByRole('region', { name: 'Week' })
    const details = page.getByRole('region', { name: 'Event details' })
    const market = button(grid, /^Farmers market/)
    const trip = button(grid, /^Camping trip.*Fri 3\sPM – Sun 11\sAM/) // one bar over three days
    assert.equal(await button(grid, /^Camping trip/).count(), 1)
    const a = await market.boundingBox()
    const b = await trip.boundingBox()
    assert.ok(b.x < a.x && b.x + b.width > a.x + a.width && b.y + b.height <= a.y, 'trip spans above Saturday')
    for (const [event, title] of [
      [market, 'Farmers market'],
      [trip, 'Camping trip'],
    ]) {
      await event.evaluate((el) => el.scrollIntoView({ block: 'center' }))
      const rect = await event.boundingBox()
      assert.ok(rect.width >= 44 && rect.height >= 44, title + ' ' + JSON.stringify(rect))
      assert.ok(
        await event.evaluate((el) => {
          const box = el.getBoundingClientRect()
          for (let x = -21.5; x < 22; x++) {
            for (let y = -21.5; y < 22; y++) {
              if (!el.contains(document.elementFromPoint(box.x + box.width / 2 + x, box.y + box.height / 2 + y)))
                return false
            }
          }
          return true
        }),
        title + ' full 44px square',
      )
      await page.touchscreen.tap(rect.x + rect.width / 2 + 20, rect.y + rect.height / 2 - 20)
      await details.getByText(title, { exact: true }).waitFor()
      assert.equal(await event.getAttribute('aria-pressed'), 'true')
      assert.equal(await (event === market ? trip : market).getAttribute('aria-pressed'), 'false')
    }
    await capture(page, 'week-' + width)
    await page.close()
    console.log(width, a.width, b.width, 'bar and direct selection')
  }
}

await withDemo('current', async (open) => {
  for (const test of [phone, reader, unread, week]) {
    if (!process.argv[2] || process.argv[2] === test.name) await test(open)
  }
})
