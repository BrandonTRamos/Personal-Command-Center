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
  assert.ok(size.width >= 106 && size.width <= 120 && size.height === 38)
}

async function phoneLayout(open) {
  const { page } = await open({ width: 390, theme: 'light' })
  const title = page.getByRole('heading', { level: 1 })
  assert.equal(await title.innerText(), 'Today')
  const next = await box(button(page, /Now .*Standup/i))
  assert.ok((await box(button(page, 'Add task').first())).y < next.y)
  const brief = await box(region(page, 'Your brief'))
  assert.equal(brief.x, 18)
  assert.equal(brief.y - next.y - next.height, 13)
  const views = page.getByRole('group', { name: 'Day view' })
  const tasks = region(page, 'Tasks today')
  const schedule = region(page, 'Events today')
  assert.ok((await box(views)).y < (await box(tasks)).y)
  assert.equal(await schedule.count(), 0)
  assert.equal(await button(views, 'Tasks 5').getAttribute('aria-pressed'), 'true')
  await lowerCard(page, tasks, 'phone-tasks')
  await button(views, 'Schedule').click()
  assert.equal(await tasks.count(), 0)
  assert.ok((await box(views)).y < (await box(schedule)).y)
  assert.ok((await box(schedule)).y < (await box(button(page, 'Answer ready'))).y)
  assert.ok(await button(schedule, 'Calendar').isVisible())
  await lowerCard(page, schedule, 'phone-schedule')
  await button(views, /^Tasks/).click()
  assert.ok(await tasks.isVisible())
  await button(page, '3 events').click()
  assert.equal(await button(page, /^Friday 11/).getAttribute('aria-pressed'), 'true')
  const main = page.getByRole('navigation', { name: 'Main' })
  await button(main, /^Today/).click()
  await button(page, '1 overdue').click()
  await page.getByRole('heading', { name: 'Tasks', exact: true }).first().waitFor()
  await page.close()
}

async function desktopLayout(open) {
  const { page } = await open({ width: 1216, theme: 'dark' })
  const queue = region(page, 'Tasks')
  const brief = region(page, 'Your brief')
  const contacts = brief.locator('.dial-contact')
  const views = page.getByRole('group', { name: 'Day view' })
  assert.equal(await button(views, 'Tasks · 5').getAttribute('aria-pressed'), 'true')
  assert.equal(await region(page, 'Events today').count(), 0)
  assert.equal(await page.locator('.today-dial').count(), 1)
  assert.equal(await contacts.count(), 3)
  assert.match(await brief.innerText(), /3 need you · 2 updates/)
  assert.equal(await button(brief, 'Make task').count(), 2)
  assert.equal(await button(brief, 'Snooze').count(), 2)
  assert.match(await queue.innerText(), /1 of 6 done/)
  await queue.getByRole('checkbox', { name: 'Complete Reply to inbox flags' }).click()
  assert.match(await queue.innerText(), /2 of 6 done/)
  assert.ok(await button(views, 'Tasks · 4').isVisible())
  assert.equal(await contacts.count(), 3)
  await button(queue, 'Undo').click()
  assert.match(await queue.innerText(), /1 of 6 done/)
  await button(page, 'Next day').click()
  assert.match(await queue.innerText(), /0 of 2 done/)
  assert.ok(await button(page, /Now .*Standup/i).isVisible())
  assert.match(await brief.innerText(), /3 need you · 2 updates/)
  assert.equal(await contacts.count(), 3)
  await brief.getByRole('checkbox').first().click()
  assert.equal(await contacts.count(), 2)
  assert.match(await brief.innerText(), /2 need you · 2 updates.*1 done/s)
  assert.match(await queue.innerText(), /0 of 2 done/)
  await button(brief, 'Undo').click()
  assert.equal(await contacts.count(), 3)
  assert.ok(await button(views, 'Tasks · 2').isVisible())
  await button(views, /^Schedule/).click()
  assert.equal(await queue.count(), 0)
  assert.match(await region(page, 'Events tomorrow').innerText(), /Farmers market/)
  await button(page, 'Back to today').click()
  assert.equal(await button(views, 'Schedule · 5').getAttribute('aria-pressed'), 'true')
  await lowerCard(page, region(page, 'Events today'), 'desktop-schedule')
  await meetingPill(page)
  await page.close()
}

async function responsive(open) {
  const { page } = await open({ width: 375, theme: 'light' })
  for (const width of [375, 430, 899, 900, 1199, 1200, 1216, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const phone = width < 900
    const target = region(page, phone ? 'Tasks today' : 'Tasks')
    await target.waitFor()
    const preview = region(page, 'Briefings')
    assert.ok(await preview.isVisible(), 'The unread preview has a separate Briefings heading')
    const views = page.getByRole('group', { name: 'Day view' })
    const schedule = button(views, /^Schedule/)
    if (!phone) {
      const queue = await box(target)
      const brief = await box(region(page, 'Your brief'))
      const meeting = await box(button(page, /Now .*Standup/i))
      const controls = await box(views)
      const next = await box(button(page, 'Next day'))
      assert.ok(brief.width <= 770)
      assert.equal(brief.x, meeting.x)
      assert.equal(brief.x, queue.x)
      assert.equal(brief.width, queue.width)
      assert.equal(brief.y, meeting.y + meeting.height + 16)
      assert.ok(controls.y >= brief.y + brief.height)
      assert.ok(next.x < controls.x && next.y + next.height <= controls.y + controls.height)
      assert.ok(queue.y >= controls.y + controls.height)
      assert.ok((await box(preview)).y >= queue.y + queue.height)
    }
    assert.equal(await schedule.evaluate((el) => getComputedStyle(el).borderTopWidth), '0px')
    await schedule.focus()
    await page.keyboard.press('Enter')
    assert.equal(await schedule.getAttribute('aria-pressed'), 'true')
    assert.ok(await schedule.evaluate((el) => document.activeElement === el))
    assert.equal(await target.count(), 0)
    assert.ok(await region(page, 'Events today').isVisible())
    await button(views, /^Tasks/).click()
    for (const area of [target, preview, region(page, 'Your brief')]) {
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
    if (name === 'Events today') await button(page.getByRole('group', { name: 'Day view' }), 'Schedule').click()
    assert.ok(await region(page, name).evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'Zoomed ' + name)
  }
  await zoom.evaluate((el) => el.remove())
  await meetingPill(page)
  await page.close()
}

await withDemo('current', async (open) => {
  const load = (options) => open({ ...options, before: (page) => page.setDefaultTimeout(90000) })
  await responsive(load)
  await phoneLayout(load)
  await desktopLayout(load)
})
