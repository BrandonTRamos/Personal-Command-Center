// The desktop week: opening hours, bars, tasks due each day, calendar switches and event details.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT || '.superpowers/radar/week'
await mkdir(output, { recursive: true })
const button = (root, name) => root.getByRole('button', { name })
const engine = process.env.BROWSER || 'chromium'

async function openWeek(open, options, height = 844) {
  const { page } = await open(options)
  await page.setViewportSize({ width: options.width, height })
  await button(page.getByRole('navigation', { name: 'Main' }), 'Calendar').click()
  const week = page.getByRole('region', { name: 'Week' })
  await week.waitFor()
  await page.mouse.move(0, 0)
  return { page, week, scroller: week.locator('.wk-scroll') }
}
const scrolled = (scroller) => scroller.evaluate((el) => el.scrollTop)
// Hit-tests the middle, so anything covered by the pinned bars or scrolled away fails.
const inView = (locator) =>
  locator.evaluate((el) => {
    const box = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
  })

async function daytime(open) {
  for (const [width, height] of [
    [1440, 900],
    [1000, 844],
  ]) {
    for (const theme of ['light', 'dark']) {
      const { page, week, scroller } = await openWeek(open, { width, theme }, height)
      const standup = button(week, /^Standup/)
      assert.equal(await standup.count(), 5)
      for (let i = 0; i < 5; i++) assert.ok(await inView(standup.nth(i)), `Standup ${i} in view at ${width}`)
      assert.equal(await week.getByText('7 AM', { exact: true }).count(), 1)
      assert.equal(await week.getByText('12 AM', { exact: true }).count(), 0)
      assert.equal(await week.getByText('7 PM', { exact: true }).count(), 0)

      const bars = week.locator('.ad-pill')
      const boxes = await bars.evaluateAll((els) =>
        els.map((el) => ({ name: el.textContent, ...el.getBoundingClientRect().toJSON() })),
      )
      for (const a of boxes) {
        assert.ok(a.height >= 44 && a.width >= 44, JSON.stringify(a))
        for (const b of boxes)
          assert.ok(
            a === b || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top,
            `${a.name} overlaps ${b.name}`,
          )
      }
      assert.equal(await button(week, /^Server migration.*Thu 10\sPM – Fri 2\sAM/).count(), 1)
      const grandma = button(week, /^Grandma/)
      assert.equal(await grandma.count(), 1)
      assert.notEqual(await grandma.getAttribute('data-merged'), null)
      for (const el of [page.getByRole('main'), scroller])
        assert.ok(await el.evaluate((node) => node.scrollWidth <= node.clientWidth), 'nothing scrolls sideways')
      await page.screenshot({ path: `${output}/${engine}-${width}-${theme}.png` })

      // Only a new week moves the grid: not picking events, calendar switches or a passing minute.
      await scroller.evaluate((el) => (el.scrollTop = 40))
      await button(week, /^Camping trip/).click()
      const details = page.getByRole('dialog', { name: 'Camping trip' })
      await details.getByText('Personal calendar').waitFor()
      await page.screenshot({ path: `${output}/${engine}-${width}-${theme}-details.png` })
      await button(details, 'Close').click()
      const personal = page.getByRole('checkbox', { name: 'Personal' })
      await personal.uncheck()
      assert.equal(await button(week, /^Camping trip/).count(), 0)
      await personal.check()
      await page.clock.setFixedTime(new Date('2026-12-11T13:20:00-05:00'))
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
      assert.equal(await scrolled(scroller), 40)
      await button(page, 'Next week').click()
      await button(page, 'Previous week').click()
      assert.notEqual(await scrolled(scroller), 40)

      // Keyboard focus never leaves an event under the pinned bars.
      await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight))
      await standup.first().focus()
      assert.ok(await inView(standup.first()), 'focused event is clear of the bars')
      await page.close()
      console.log(width, theme, 'daytime week')
    }
  }
}

// Extra records: an early flight, a crowded all-day row and a trip that began last week. They arrive after opening.
const extra = `
  export * from '/src/data/mock.ts?stock'
  import * as stock from '/src/data/mock.ts?stock'
  import { toCalendarEvents } from '/src/lib/events.ts'
  const make = (id, title, startsAt, endsAt, allDay = false) =>
    ({ id, title, startsAt, endsAt, allDay, calendar: 'Family' })
  export const mockEvents = now => now.getDate() === 11 ? stock.mockEvents(now) : [
    ...stock.mockEvents(now),
    ...toCalendarEvents([
      make('flight', 'Early flight', '2026-12-08T10:15:00Z', '2026-12-08T11:00:00Z'),
      make('visit', 'Family visit', '2026-12-04T20:00:00Z', '2026-12-08T16:00:00Z'),
      ...[1, 2, 3, 4].map(i => make('day' + i, 'Day event ' + i, '2026-12-12', '2026-12-13', true)),
    ]),
  ]
`
async function lateArrivals(open) {
  const { page, week, scroller } = await openWeek(open, {
    width: 1440,
    theme: 'light',
    before: (tab) =>
      tab.route('**/src/data/mock.ts', (route) => route.fulfill({ contentType: 'text/javascript', body: extra })),
  })
  const offset = () =>
    week
      .getByText('9 AM', { exact: true })
      .evaluate(
        (el) => el.getBoundingClientRect().top - el.closest('.wk-scroll').firstChild.getBoundingClientRect().bottom,
      )
  await scroller.evaluate((el) => (el.scrollTop = 60))
  const before = await offset()
  await page.clock.setFixedTime(new Date('2026-12-12T09:41:00-05:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await button(week, /^Early flight/).waitFor()
  assert.equal(await week.getByText('5 AM', { exact: true }).count(), 1)
  assert.ok(Math.abs((await offset()) - before) < 2, 'the same hours stay in view when earlier ones are added')
  const visit = button(week, /^Family visit.*Fri 3\sPM – Tue 11\sAM/)
  const head = await week.getByText('Mon', { exact: true }).boundingBox()
  assert.ok((await visit.boundingBox()).x < head.x, 'a trip from last week starts at Monday')
  const last = button(week, /^Day event 4/)
  await last.click()
  await page.getByRole('dialog', { name: 'Day event 4' }).waitFor()
  await page.keyboard.press('Escape')
  const pinned = await week.locator('.wk-top').boundingBox()
  assert.ok(pinned.height < (await scroller.boundingBox()).height / 2, 'crowded bars leave room for the hours')
  await page.screenshot({ path: `${output}/${engine}-crowded.png` })
  await page.close()
  console.log('late arrivals and a crowded week')
}

// Demo: 3 due and 2 late today (Friday), and an earlier task still open on its own day.
async function tasksRow(open) {
  for (const width of [1440, 1000]) {
    for (const theme of ['light', 'dark']) {
      const { page, week } = await openWeek(open, { width, theme })
      const main = page.getByRole('main')
      const row = button(week, /Show tasks for/)
      const read = () => row.evaluateAll((els) => els.map((el) => el.textContent))
      const counts = await read()
      const friday = button(week, /^3 due · 2 late Show tasks for Friday, December 11$/)
      assert.equal(await friday.count(), 1)
      assert.equal(counts.filter((text) => /late/.test(text)).length, 1, 'only today counts late tasks')
      const danger = await friday.locator('strong').evaluate((el) => {
        const probe = el.appendChild(document.createElement('i'))
        probe.style.color = 'var(--danger)'
        const colors = [getComputedStyle(el).color, getComputedStyle(probe).color]
        probe.remove()
        return colors
      })
      assert.equal(danger[0], danger[1])

      const targets = [
        ...(await row.all()),
        ...(await page.getByRole('group', { name: 'Calendars' }).locator('label').all()),
        ...(await main.locator('.dt-toolbar button').all()),
      ]
      for (const target of targets) {
        const box = await target.boundingBox()
        assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify(box))
      }
      const card = await week.boundingBox()
      const frame = await main.evaluate((el) => el.clientWidth - 82)
      assert.ok(Math.abs(card.width - frame) < 2, 'the week fills the page')

      // Switches are independent of each other and of the tasks.
      const boxes = page.getByRole('group', { name: 'Calendars' }).getByRole('checkbox')
      assert.equal(await boxes.count(), 5)
      for (const box of await boxes.all()) await box.uncheck()
      assert.equal(await week.locator('.ad-pill, .ev').count(), 0)
      assert.deepEqual(await read(), counts)
      await page.getByRole('checkbox', { name: 'Work' }).check()
      assert.ok((await button(week, /^Standup/).count()) === 5 && (await button(week, /^Camping/).count()) === 0)

      // By keyboard: details open, close with Escape and give focus back. Then a day's tasks open on Today.
      const standup = button(week, /^Standup/).nth(1)
      await standup.press('Enter')
      await page.getByRole('dialog', { name: 'Standup' }).waitFor()
      await page.keyboard.press('Escape')
      assert.ok(await standup.evaluate((el) => el === document.activeElement), 'focus returns to the event')
      assert.equal(await week.getByRole('group', { name: 'Tuesday, December 8' }).count(), 1)
      const saturday = button(week, /Show tasks for Saturday, December 12/)
      const due = parseInt(await saturday.textContent())
      await saturday.press('Enter')
      await main.getByRole('heading', { name: /^Tomorrow/ }).waitFor()
      assert.equal(await main.getByRole('region', { name: 'Tasks' }).getByRole('checkbox').count(), due)
      await button(page.getByRole('navigation', { name: 'Main' }), 'Calendar').click()
      await friday.click()
      await main.getByRole('heading', { name: 'Today', level: 2 }).waitFor()
      await page.close()
      console.log(width, theme, 'tasks, switches and keyboard')
    }
  }
}

// "Same as…" on a trip offers events from any of its days, naming the day, and "Not the same event" undoes it.
async function mergeTrip(open) {
  const { page, week } = await openWeek(open, { width: 1440, theme: 'light' })
  const trip = button(week, /^Camping trip/)
  await trip.click()
  const details = page.getByRole('dialog')
  await button(details, 'Same as…').click()
  await page.screenshot({ path: `${output}/${engine}-same-as.png` })
  await button(details, /^Fri 4 PM\s*Early daycare pickup$/).click()
  assert.equal(await details.count(), 0)
  assert.equal(await button(week, /^Early daycare pickup/).count(), 0)
  assert.equal(await trip.count(), 1)
  await trip.click()
  await details.getByText('Personal + Family').waitFor()
  await button(details, 'Not the same event').click()
  assert.equal(await button(week, /^Early daycare pickup/).count(), 1)
  await page.close()
  console.log('merging a trip')
}

await withDemo('current', async (open) => {
  await daytime(open)
  await tasksRow(open)
  await mergeTrip(open)
  await lateArrivals(open)
})
