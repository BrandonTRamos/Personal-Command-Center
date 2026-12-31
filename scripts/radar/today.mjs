// The approved Today layout and actions through the rendered demo. See evidence/02.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' })
const region = (scope, name) => scope.getByRole('region', { name, exact: true })
const box = async (locator) => {
  const rect = await locator.boundingBox()
  assert.ok(rect, locator.toString())
  return rect
}

async function lowerCard(page, card, name) {
  if (!process.env.RADAR_OUTPUT) return
  await mkdir(process.env.RADAR_OUTPUT, { recursive: true })
  await card.evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: process.env.RADAR_OUTPUT + '/' + name + '.png', animations: 'disabled' })
}

async function meetingPill(page) {
  await page.clock.setFixedTime(new Date('2026-12-08T13:50:00-05:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  const join = page.getByRole('link', { name: 'Join Zoom: Sprint planning' })
  assert.equal((await join.innerText()).trim(), 'Join Zoom')
  const size = await box(join)
  assert.ok(size.width >= 106 && size.width <= 120 && size.height === 38, `Join is ${size.width}x${size.height}`)
  const missed = await join.evaluate((el) => {
    el.scrollIntoView({ block: 'center' })
    const { x, y, width, height } = el.getBoundingClientRect()
    const hits = (dy) => el.contains(document.elementFromPoint(x + width / 2, y + height / 2 + dy))
    return [-21.5, 0, 21.5].filter((dy) => !hits(dy))
  })
  assert.deepEqual(missed, [], 'Join takes a tap anywhere in 44px')
}

async function phoneLayout(open) {
  const { page } = await open({ width: 390, theme: 'light' })
  const title = page.getByRole('heading', { level: 1 })
  assert.equal(await title.innerText(), 'Today')
  const next = await box(button(page, /Now .*Standup/i))
  assert.ok((await box(button(page, 'Add task').first())).y < next.y)
  const brief = await box(region(page, 'Your brief'))
  assert.equal(brief.x, 18)
  assert.equal(brief.y, next.y + next.height)
  assert.equal(await title.locator('..').innerText(), 'Today\nFri, Dec 11\n3 tasks due\n2 late')
  assert.equal(await button(page, 'Settings').count(), 0)
  const views = page.getByRole('group', { name: 'Day view' })
  const tasks = region(page, 'Tasks today')
  const schedule = region(page, 'Events today')
  assert.ok((await box(views)).y < (await box(tasks)).y)
  assert.equal(await schedule.count(), 0)
  assert.equal(await button(views, 'Tasks 5').getAttribute('aria-pressed'), 'true')
  await lowerCard(page, tasks, 'phone-tasks')
  await button(views, 'Schedule 4').click()
  assert.equal(await tasks.count(), 0)
  assert.ok((await box(views)).y < (await box(schedule)).y)
  assert.ok((await box(schedule)).y < (await box(button(page, 'Answer ready'))).y)
  assert.ok(await button(schedule, 'Calendar').isVisible())
  await lowerCard(page, schedule, 'phone-schedule')
  await button(views, /^Tasks/).click()
  assert.ok(await tasks.isVisible())
  await button(page, '2 late').click()
  await page.getByRole('heading', { name: 'Tasks', exact: true }).first().waitFor()
  await page.close()
}

/** With three things that need Brandon, the first two tasks are fully in view. */
async function firstTasks(open, theme) {
  const { page } = await open({ width: 390, theme })
  const row = page.locator('.home-list .row').nth(1)
  await row.getByText('Reply to inbox flags', { exact: true }).waitFor()
  const task = await box(row)
  const tabs = await box(page.getByRole('navigation', { name: 'Main' }))
  const name = process.env.BROWSER || 'chromium'
  console.log(name, theme, 'second task ends', tabs.y - task.y - task.height, 'px above the tab bar')
  assert.ok(task.y + task.height <= tabs.y, 'The second task clears the tab bar')
  const output = process.env.RADAR_OUTPUT || '.superpowers/today'
  await mkdir(output, { recursive: true })
  await page.screenshot({ path: `${output}/phone-${theme}-${name}.png` })
  await page.close()
}

async function phoneDays(open) {
  const { page } = await open({ width: 390, theme: 'light' })
  const days = page.getByRole('group', { name: 'Choose day' })
  const added = async (due) => {
    await button(page, /^Add task/).click()
    const sheet = page.getByRole('dialog', { name: 'Add task' })
    assert.equal(await sheet.getByLabel('Due', { exact: true }).inputValue(), due)
    await button(sheet, 'Cancel').click()
  }
  const arrows = async () => [await box(button(days, 'Previous day')), await box(button(days, 'Next day'))]
  const start = await arrows()
  await button(days, 'Next day').click()
  await region(page, 'Tasks tomorrow').waitFor()
  await button(days, 'Next day').click()
  await region(page, 'Tasks on Sun, Dec 13').waitFor()
  assert.deepEqual(await arrows(), start, 'The arrows stay put')
  await added('2026-12-13')
  // The header, Up next and the brief stay on today.
  await button(page, '2 late').waitFor()
  await button(page, /Now .*Standup/i).waitFor()
  await button(days, 'Sun, Dec 13, back to today').click()
  await region(page, 'Tasks today').waitFor()
  await button(days, 'Previous day').click()
  await region(page, 'Tasks yesterday').waitFor()
  await button(days, 'Yesterday, back to today').click()

  await button(page, /^Schedule/).click()
  const events = region(page, 'Events today')
  const point = { clientX: 300, clientY: 700, identifier: 1 }
  await events.dispatchEvent('touchstart', { touches: [point] })
  await events.dispatchEvent('touchmove', { touches: [{ ...point, clientX: 190 }] })
  await events.dispatchEvent('touchend', { touches: [] })
  await region(page, 'Events tomorrow').waitFor()
  await button(days, 'Tomorrow, back to today').waitFor()
  await page.close()
}

async function phoneMoments(open) {
  const { page } = await open({ width: 390, theme: 'light' })
  const at = async (time) => {
    await page.clock.setFixedTime(new Date(`2026-12-${time}:00-05:00`))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  }
  assert.match(await button(page, /Now .*Standup/i).innerText(), /^Standup\s+ends in 4 min\s+Camping trip\s+at 3 PM$/)
  await at('08T13:50')
  const next = button(page, /Up next .*Sprint planning/i)
  assert.match(await next.innerText(), /^Sprint planning\s+in 10 min\s+1:1 sync\s+at 4:15 PM$/)
  await page.getByText('No tasks due', { exact: true }).waitFor()
  assert.equal(
    await page
      .getByRole('main')
      .getByRole('button', { name: / late$/ })
      .count(),
    0,
  )
  // The last event of the day has nothing after it, so it shows its own details.
  await at('08T17:35')
  await button(page, /Now .*Daycare pickup.*5:30 PM · Family · Daycare/i).waitFor()
  await at('07T18:10')
  await page.getByText('Nothing else today').waitFor()
  await page.getByText(/^Standup\s+tomorrow, 9:30 AM$/).waitFor()

  await page.keyboard.press('/')
  await page.getByRole('combobox', { name: 'Search everything' }).fill('Settings')
  await page.getByRole('option', { name: /^Settings/ }).click()
  await page.getByRole('dialog', { name: 'Settings' }).waitFor()
  await page.close()
}

async function desktopLayout(open, width, theme) {
  const { page } = await open({ width, theme })
  const height = width === 1440 ? 900 : 844
  await page.setViewportSize({ width, height })
  const queue = region(page, 'Tasks')
  const schedule = region(page, 'Events today')
  const brief = region(page, 'Your brief')
  const contacts = brief.locator('.dial-contact')
  assert.match(
    await page.locator('.dt-head').innerText(),
    /^Good morning, Brandon\s+Friday, December 11\s+4 events\s+3 tasks due\s+2 late\s+Answer ready\s+Add task/,
  )
  const shortcut = button(page, 'Add task').locator('kbd')
  assert.equal(await shortcut.innerText(), 'N')
  assert.ok(await shortcut.evaluate((key) => parseFloat(getComputedStyle(key).borderTopWidth) > 0))
  const shot = async (name) => {
    const output = process.env.RADAR_OUTPUT || '.superpowers/today'
    await mkdir(output, { recursive: true })
    const engine = process.env.BROWSER || 'chromium'
    await page.screenshot({ path: `${output}/desktop-${name}-${width}-${theme}-${engine}.png` })
  }
  await shot('today')

  // Two equal columns from 1200px. One column in the same order below.
  const cards = [button(page, /Now .*Standup/i), brief, queue, schedule, region(page, 'Briefings')]
  const [next, briefBox, tasks, events, news] = await Promise.all(cards.map(box))
  const below = (lower, upper) => assert.ok(lower.x === upper.x && lower.y >= upper.y + upper.height)
  below(briefBox, next)
  below(events, tasks)
  below(news, events)
  if (width < 1200) below(tasks, briefBox)
  else {
    assert.ok(tasks.x >= briefBox.x + briefBox.width && tasks.y === next.y)
    assert.equal(briefBox.width, tasks.width, 'Equal columns')
    const first = await box(queue.getByRole('checkbox', { name: 'Complete Renew car registration' }))
    assert.ok(first.y + first.height < height, 'First task in view')
  }

  // Every item that needs Brandon is open, and both cards show with no switch between them.
  assert.equal(await page.getByRole('group', { name: 'Day view' }).count(), 0)
  assert.equal(await contacts.count(), 3)
  assert.match(await brief.innerText(), /3 need you[\s\S]*2 updates, nothing to do/)
  assert.equal(await button(brief, 'Make task').count(), 2)
  assert.equal(await button(brief, 'Snooze').count(), 2)
  assert.equal(await brief.getByRole('group', { name: 'Choices' }).count(), 1)

  // The short list: all-day events first, then times, free time and where each ends.
  assert.match(
    await schedule.innerText(),
    /^Schedule\s+Jake’s birthday\s+Calendar\s+Until\s2\sAM\s+Server migration\s+Remote\s+Free · 7h 30m\s+9:30 AM\s+Standup\s+Now, ends in 4 min\s+Free · 5h 15m\s+3 PM\s+Camping trip\s+Lake George · until Sun 11 AM\s+4 PM\s+Early daycare pickup/,
  )
  for (const title of ['Jake’s birthday', 'Camping trip']) {
    await button(schedule, new RegExp(title)).click()
    await button(page.getByRole('dialog', { name: title }), 'Close').click()
  }

  for (const area of [page.locator('.dt-head'), queue, schedule]) {
    for (const target of await area.getByRole('button').all()) {
      // A task's title has its whole row to tap.
      if (await target.evaluate((el) => el.classList.contains('row-open'))) continue
      const size = await box(target)
      assert.ok(size.width >= 44 && size.height >= 44, `${await target.innerText()} ${size.width}x${size.height}`)
    }
  }

  assert.match(await queue.innerText(), /1 of 6 done/)
  await queue.getByRole('checkbox', { name: 'Complete Reply to inbox flags' }).click()
  assert.match(await queue.innerText(), /2 of 6 done/)
  assert.equal(await contacts.count(), 3)
  await button(queue, 'Undo').click()
  assert.match(await queue.innerText(), /1 of 6 done/)

  // One day switch changes both cards. The header, Up next and the brief stay on today.
  const days = page.getByRole('group', { name: 'Choose day' })
  const arrow = button(days, 'Next day')
  await arrow.focus()
  const place = await box(arrow)
  await page.keyboard.press('Enter')
  assert.ok(await arrow.evaluate((el) => el === document.activeElement), 'The arrow keeps focus')
  assert.equal((await box(arrow)).x, place.x, 'The arrows stay put')
  assert.match(await queue.innerText(), /0 of 2 done[\s\S]*Submit daycare form/)
  assert.equal(await schedule.count(), 0)
  assert.match(
    await region(page, 'Events tomorrow').innerText(),
    /Tomorrow[\s\S]*Camping trip · Until Sun 11:00 AM[\s\S]*Farmers market/,
  )
  await shot('tomorrow')
  await button(page, '2 late').waitFor()
  assert.ok(await button(page, /Now .*Standup/i).isVisible())
  assert.match(await brief.innerText(), /3 need you[\s\S]*2 updates, nothing to do/)
  await button(page, 'Add task').click()
  const sheet = page.getByRole('dialog', { name: 'Add task' })
  assert.equal(await sheet.getByLabel('Due', { exact: true }).inputValue(), '2026-12-12')
  await button(sheet, 'Cancel').click()
  await brief.getByRole('checkbox').first().click()
  assert.equal(await contacts.count(), 2)
  assert.match(await brief.innerText(), /2 need you.*1 done.*2 updates/s)
  assert.match(await queue.innerText(), /0 of 2 done/)
  await button(brief, 'Undo').click()
  assert.equal(await contacts.count(), 3)
  await button(days, 'Tomorrow, back to today').click()
  await schedule.waitFor()
  assert.match(await queue.innerText(), /1 of 6 done/)
  await meetingPill(page)
  await region(page, 'Events today').getByText('Free · 1h 30m').waitFor()

  await button(region(page, 'Events today'), 'Calendar').click()
  await page.getByRole('group', { name: 'Friday, December 11' }).waitFor()
  await button(page.getByRole('navigation', { name: 'Main' }), 'Today').click()

  // It's Tuesday now. From Monday, Calendar opens on next week. The rail's own link goes back to this one.
  for (let i = 0; i < 6; i++) await arrow.click()
  await button(region(page, /^Events /), 'Calendar').click()
  await page.getByRole('group', { name: 'Monday, December 14' }).waitFor()
  await button(page.getByRole('navigation', { name: 'Main' }), 'Today').click()
  await button(page.getByRole('navigation', { name: 'Main' }), 'Calendar').click()
  await page.getByRole('group', { name: 'Friday, December 11' }).waitFor()
  await button(page.getByRole('navigation', { name: 'Main' }), 'Today').click()
  await button(queue, 'All tasks').click()
  await page.getByRole('heading', { name: 'Tasks', exact: true }).first().waitFor()
  await page.close()
}

async function responsive(open) {
  const { page } = await open({ width: 375, theme: 'light' })
  for (const width of [320, 375, 430, 899, 900, 1199, 1200, 1216, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const phone = width < 900
    const target = region(page, phone ? 'Tasks today' : 'Tasks')
    await target.waitFor()
    const preview = region(page, 'Briefings')
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.ok(
      await page.locator('.screen, .dt-main').evaluate((el) => el.scrollWidth <= el.clientWidth),
      'No sideways scroll at ' + width,
    )
    assert.ok(await preview.isVisible(), 'The unread preview has a separate Briefings heading')
    if (phone) {
      const views = page.getByRole('group', { name: 'Day view' })
      const schedule = button(views, /^Schedule/)
      // A clear border only: the switch's track shows through it, never the browser's own button edge.
      assert.equal(await schedule.evaluate((el) => getComputedStyle(el).borderTopColor), 'rgba(0, 0, 0, 0)')
      await schedule.focus()
      await page.keyboard.press('Enter')
      assert.equal(await schedule.getAttribute('aria-pressed'), 'true')
      assert.ok(await schedule.evaluate((el) => document.activeElement === el))
      assert.equal(await target.count(), 0)
      assert.ok(await region(page, 'Events today').isVisible())
      await button(views, /^Tasks/).click()
    }
    const areas = [target, preview, region(page, 'Your brief'), ...(phone ? [] : [region(page, 'Events today')])]
    for (const area of areas) {
      assert.ok(await area.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'No overflow at ' + width)
      const rect = await box(area)
      assert.ok(rect.x >= 0 && rect.x + rect.width <= width)
    }
    await button(preview, /2 new briefings/i).scrollIntoViewIfNeeded()
    if (phone) {
      await preview.evaluate((el) => el.scrollIntoView({ block: 'end' }))
      const last = await box(preview)
      const tabs = await box(page.getByRole('navigation', { name: 'Main' }))
      assert.ok(last.y + last.height <= tabs.y)
    }
  }
  await page.setViewportSize({ width: 375, height: 844 })
  await region(page, 'Tasks today').waitFor()
  const zoom = await page.addStyleTag({ content: 'body { zoom: 1.15 }' })
  for (const name of ['Tasks today', 'Events today', 'Your brief', 'Briefings']) {
    if (name === 'Events today') await button(page.getByRole('group', { name: 'Day view' }), /^Schedule/).click()
    assert.ok(await region(page, name).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Zoomed ' + name)
  }
  await zoom.evaluate((el) => el.remove())
  await meetingPill(page)
  await page.close()
}

await withDemo('current', async (open) => {
  // `short` is the part every pull request must pass (scripts/check-browser.ts): one phone and one desktop width.
  if (process.argv[2] === 'short') {
    await phoneLayout(open)
    for (const theme of ['light', 'dark']) await firstTasks(open, theme)
    await desktopLayout(open, 1440, 'light')
    return
  }
  const load = (options) => open({ ...options, before: (page) => page.setDefaultTimeout(90000) })
  await responsive(load)
  await phoneLayout(load)
  for (const theme of ['light', 'dark']) await firstTasks(load, theme)
  await phoneDays(load)
  await phoneMoments(load)
  for (const theme of ['light', 'dark']) {
    for (const width of [1000, 1200, 1440]) await desktopLayout(load, width, theme)
  }
})
