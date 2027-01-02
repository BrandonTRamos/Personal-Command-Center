// Calendar, Briefings and compact desktop regressions. Exercise the rendered controls with fictional records.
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

function busyDay(page, meetings = false) {
  const extras = Array.from({ length: meetings ? 3 : 7 }, (_, i) =>
    meetings
      ? {
          id: 'meeting-' + i,
          date: '2026-12-10',
          time: '9 AM',
          start: 540,
          end: 560,
          title: 'Workshop ' + i + ' with a very long title',
          where: '',
          calendar: 'Work',
        }
      : {
          id: 'day-' + i,
          date: '2026-12-11',
          time: 'All day',
          start: 0,
          end: 0,
          title: 'Day event ' + (i + 1),
          where: '',
          calendar: 'Family',
          allDay: true,
        },
  )
  return page.route('**/src/data/mock.ts', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
      export * from '/src/data/mock.ts?stock'
      import * as stock from '/src/data/mock.ts?stock'
      export const mockEvents = now => [
        ...stock.mockEvents(now),
        ...${JSON.stringify(extras)},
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
    const sync = button(page, /\bsync(?:ed)?\b/i)
    assert.equal(await sync.count(), 1, 'the phone calendar has one sync action')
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

async function briefingPills(open) {
  const { page } = await open({
    width: 375,
    theme: 'dark',
    before: (target) =>
      target.route('**/src/data/mock.ts', (route) =>
        route.fulfill({
          contentType: 'text/javascript',
          body: `
            export * from '/src/data/mock.ts?stock'
            import * as stock from '/src/data/mock.ts?stock'
            export const mockBriefings = now => stock.mockBriefings(now).map(b =>
              b.category === 'social' ? { ...b, readAt: undefined } : b)
          `,
        }),
      ),
  })
  await visit(page, /^Briefings/)
  const strip = page.getByRole('group', { name: 'Category' })
  const social = button(strip, /^Social/)
  const news = button(strip, /^News/)
  const fill = (pill) => pill.evaluate((el) => getComputedStyle(el).backgroundColor)
  await news.tap()
  const selected = await fill(news)
  const plain = await fill(social)
  assert.notEqual(selected, plain)
  const width = (await social.boundingBox()).width
  await social.tap()
  await page.getByRole('heading', { name: /^Social/ }).waitFor()
  assert.equal(await strip.locator('[aria-pressed=true]').innerText(), 'Social')
  assert.equal(await fill(social), selected)
  assert.equal(await fill(news), plain)
  assert.equal(await social.locator('.new-dot').count(), 0)
  assert.equal((await social.boundingBox()).width, width, 'hiding the unread dot keeps the pill steady')
  await news.tap()
  await button(strip, /Social.*1 unread/).waitFor()
  await page.close()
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

async function compactDesktop(open) {
  const { page } = await open({ width: 900, theme: 'light', hasTouch: true })
  const rail = page.getByRole('complementary', { name: 'Command Center' })
  const mark = await rail.locator('.rail-mark svg').first().boundingBox()
  const search = await button(rail, /^Search$/).boundingBox()
  assert.ok(mark.y + mark.height <= search.y, 'the logo clears Search on the compact rail')
  await visit(page, /^Tasks/)
  const add = page.getByRole('textbox', { name: 'New task' })
  await add.waitFor()
  const controls = [add, button(page, /^Added by/)]
  for (const control of controls) {
    const box = await control.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= 900 && box.width > 0, 'task toolbar fits beside the narrow rail')
  }
  const remove = button(page, 'Delete Order groceries')
  await remove.waitFor()
  // Playwright scrolls a target into view before tapping. Check the original position first.
  const rightEdge = await remove.evaluate((el) => {
    const list = el.closest('.task-list').getBoundingClientRect()
    return el.getBoundingClientRect().right <= Math.min(innerWidth, list.right)
  })
  assert.ok(rightEdge, 'the delete control must fit without sideways scrolling')
  await remove.evaluate((el) => el.scrollIntoView({ block: 'center', inline: 'nearest' }))
  const hit = await remove.evaluate((el) => {
    const { x, y, width, height, right } = el.getBoundingClientRect()
    return right <= innerWidth && el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
  })
  assert.ok(hit, 'the delete control fits and takes a tap at the desktop breakpoint')
  await remove.tap()
  await page.getByRole('alertdialog').waitFor()
  await page.keyboard.press('Escape')
  await page.getByRole('alertdialog').waitFor({ state: 'hidden' })
  await page.close()
}

async function week(open) {
  for (const width of [900, 1216, 1440]) {
    const { page } = await open({
      width,
      theme: width === 900 ? 'dark' : 'light',
      hasTouch: true,
      before: (tab) => busyDay(tab, true),
    })
    await visit(page, 'Calendar')
    const grid = page.getByRole('region', { name: 'Week' })
    const details = page.getByRole('dialog')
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
      await button(details, 'Close').click()
      assert.equal(await details.count(), 0)
    }
    const meetings = button(grid, /^Workshop /)
    assert.equal(await meetings.count(), 3)
    const boxes = await meetings.evaluateAll((items) =>
      items
        .map((el) => {
          const { left, right, width: w, height } = el.getBoundingClientRect()
          const title = el.firstElementChild
          const style = getComputedStyle(title)
          return {
            left,
            right,
            width: w,
            height,
            clipped: title.scrollWidth <= title.clientWidth || style.overflowX === 'hidden',
            lines: title.scrollHeight / parseFloat(style.lineHeight),
          }
        })
        .sort((first, second) => first.left - second.left),
    )
    for (const [i, box] of boxes.entries()) {
      assert.ok(box.width >= 44 && box.height >= 44, 'short simultaneous meetings stay tappable')
      if (i) assert.ok(box.left >= boxes[i - 1].right, 'each meeting has its own lane')
      assert.ok(box.clipped && box.lines < 1.1, 'a short meeting title must fit one line inside its lane')
    }
    await capture(page, 'week-' + width)
    await page.close()
    console.log(width, a.width, b.width, 'bar and direct selection')
  }
}

await withDemo('current', async (open) => {
  const cases = [phone, reader, briefingPills, unread, week, compactDesktop]
  const selected = process.argv[2] ? cases.filter((test) => test.name === process.argv[2]) : cases
  assert.ok(selected.length, 'Unknown review scenario: ' + process.argv[2])
  for (const test of selected) await test(open)
})
