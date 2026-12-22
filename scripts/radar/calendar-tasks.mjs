// Ticket 03. Replay identical inputs on the pre-Radar app and current tree.
import assert from 'node:assert/strict'
import { saveFailure } from '../browser-failure.mjs'
import { withDemo } from './demo.mjs'

const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' })
const click = (root, name) => button(root, name).click()
const tab = (page, name) => click(page.getByRole('navigation', { name: 'Main' }), new RegExp('^' + name + '\\b'))
const heading = (page, name) => page.getByRole('heading', { name, exact: typeof name === 'string' })
const moveToToday = /^Move to today$/i
const visible = (locator) => locator.waitFor({ state: 'visible' })

async function phoneCalendar(page, radar) {
  await tab(page, 'Calendar')
  const friday = button(page, /Friday 11, today/)
  assert.equal(await friday.getAttribute('aria-pressed'), 'true')
  if (radar) {
    assert.equal(await heading(page, 'Calendar').count(), 1)
    assert.equal(await friday.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(19, 34, 45)')
  }
  const standup = button(page, /^Standup/)
  const initial = (await standup.boundingBox()).y
  const allDay = button(page, /Jake’s birthday/)
  const top = await allDay.boundingBox()
  assert.ok(Math.abs(initial - top.y - top.height - 66) < 12, 'opens an hour before now')
  await visible(page.getByText('Free · 5h 15m'))
  assert.equal(await page.getByText(/^\d+ (AM|PM)$/).count(), 24)
  await click(page, 'Work')
  assert.equal(await button(page, /^Camping trip/).count(), 0)
  await tab(page, 'Today')
  await tab(page, 'Calendar')
  await visible(button(page, /Work · 2/))
  await click(page, 'Holidays')
  await click(page, 'Show all')
  await swipe(friday, -90)
  await visible(button(page, 'Friday 18'))
  await click(page, 'Previous week')
  await click(page, 'Next week')
  await click(page.getByRole('main'), 'Today')
  await swipe(standup, -105)
  await visible(heading(page, 'Saturday, Dec 12'))
  await swipe(button(page, /^Farmers market/), 105)
  await click(page, /^Server migration/)
  assert.match(await dialog(page).innerText(), /Thu, Dec 10.*Fri, Dec 11/s)
  await click(dialog(page), 'Close')
  await click(page, /Back to now/)
  await visible(standup)
  await follow(page.getByRole('link', { name: 'Open in Google Calendar' }), 'https://calendar.google.com')
}

async function desktopCalendar(page, radar) {
  await tab(page, 'Calendar')
  const week = page.getByRole('region', { name: 'Week' })
  await visible(week)
  if (radar) {
    await visible(heading(page, /Dec 7 – 13/))
    const fri = await week.getByText('Fri', { exact: true }).boundingBox()
    const date = await week.getByText('11', { exact: true }).boundingBox()
    assert.ok(fri.x < date.x && Math.abs(fri.y - date.y) < 10, 'paired weekday and date')
  }
  const planning = button(week, /^Sprint planning/)
  if (radar) {
    await planning.press('Enter')
    const opened = dialog(page)
    await visible(opened.getByText('Sprint planning'))
    await follow(opened.getByRole('link', { name: 'Join meeting' }), 'https://zoom.us/j/5551234567')
    await page.keyboard.press('Escape')
    await visible(planning)
    assert.equal(await opened.count(), 0)
    const work = page.getByRole('checkbox', { name: 'Work' })
    await work.uncheck()
    assert.equal(await planning.count(), 0)
    await work.check()
    await click(week, /^Veterans Day/)
    await visible(opened.getByText('Public holiday'))
    await click(opened, 'Close')
    await click(page, 'Next week')
    await visible(heading(page, /Dec 14 – 20/))
    await click(page, 'Previous week')
    await visible(planning)
    await click(page, 'Next week')
    await click(page.getByRole('main'), 'Today')
    return visible(planning)
  }
  const eventRegion = page.getByRole('region', { name: 'Event details' })
  await visible(eventRegion.getByText('Camping trip'))
  await planning.press('Enter')
  await visible(eventRegion.getByText('Sprint planning'))
  await follow(eventRegion.getByRole('link', { name: 'Join meeting' }), 'https://zoom.us/j/5551234567')
  assert.equal(await planning.getAttribute('aria-pressed'), 'true')
  const work = page.getByRole('checkbox', { name: /^Work 12/ })
  await work.uncheck()
  assert.equal(await planning.count(), 0)
  await work.check()
  await visible(eventRegion.getByText('Sprint planning'))
  await click(week, 'Veterans Day')
  await visible(eventRegion.getByText('Public holiday'))
  await click(page, 'Next week')
  await visible(eventRegion.getByText('Nothing scheduled this week.'))
  await click(page, 'Previous week')
  await visible(planning)
  await click(page.getByRole('main'), 'Today')
  await visible(eventRegion.getByText('Camping trip'))
}

async function phoneTasks(page, radar) {
  const late = radar ? /Late · 1/ : /Overdue.*1/
  await tab(page, 'Tasks')
  await visible(heading(page, radar ? /Late · 2/ : late))
  if (radar) {
    assert.equal(await button(page, /^Done 2$/).count(), 1)
    const first = await button(page, /^Renew car registration/).boundingBox()
    assert.ok(first.height >= 44)
    // Late, Today and Tomorrow, two tasks each, are in full view without scrolling.
    for (const name of ['Late', 'Today', 'Tomorrow']) await visible(heading(page, `${name} · 2`))
    const row = page.locator('.task-row').filter({ has: button(page, /^Submit daycare form/) })
    const bottom = await row.evaluate((el) => el.getBoundingClientRect().bottom)
    const bar = await page.getByRole('navigation', { name: 'Main' }).boundingBox()
    assert.ok(bottom <= bar.y, `Tomorrow ends at ${bottom}px, under the tab bar at ${bar.y}px`)
  }
  const filters = page.getByRole('group', { name: 'Filter tasks' })
  await click(filters, 'High')
  await visible(heading(page, /Today.*1/))
  await click(filters, 'Home')
  assert.equal(await button(page, moveToToday).count(), 0)
  await click(filters, 'Errands')
  await click(page, moveToToday)
  await visible(heading(page, /Today.*1/))
  await click(page, 'Undo')
  await visible(heading(page, late))
  await click(filters, 'All')
  const first = button(page, /^Reply to inbox/)
  const groceries = button(page, /^Order groceries/)
  if (radar) {
    // A due time stands at the right of its row, with the agent's note in the details.
    assert.match(await groceries.innerText(), /Tonight/)
    assert.doesNotMatch(await groceries.innerText(), /6 PM/)
    const at = await page.getByText('6 PM', { exact: true }).boundingBox()
    assert.ok(at.x + at.width > 340, '6 PM is at the right')
  }
  await swipe(groceries, 0, -200)
  const movedFirst = async () => assert.ok((await groceries.boundingBox()).y < (await first.boundingBox()).y)
  await movedFirst()
  await tab(page, 'Today')
  await movedFirst()
  await swipe(first, 110)
  await click(page, 'Undo')
  await visible(first)
  await swipe(button(page, /^Get quote for fence/), -110)
  await click(page, 'All tasks')
  await click(page, /^Waiting/)
  const fence = button(page, /^Get quote for fence/)
  if (radar) {
    const followUp = fence.getByText('Follow up tomorrow', { exact: true })
    assert.ok(await followUp.evaluate((el) => el.scrollWidth <= el.clientWidth), 'the follow-up day shows in full')
  }
  await fence.click()
  assert.equal(await field(dialog(page), 'Follow up').inputValue(), '2026-12-12')
  assert.equal(await field(dialog(page), 'Due').inputValue(), '')
  await click(dialog(page), 'Cancel')
  await swipe(fence, -110)
  await fence.waitFor({ state: 'hidden' })
  await click(page, /^Upcoming/)
  await visible(fence)
  await swipe(groceries, -105)
  await groceries.click()
  assert.equal(await field(dialog(page), 'Due').inputValue(), '2026-12-12')
  await click(dialog(page), 'Cancel')
  const vitamins = button(page, /^Take vitamins/)
  await swipe(vitamins, 110)
  await vitamins.click()
  assert.equal(await field(dialog(page), 'Due').inputValue(), '2026-12-12')
  await click(dialog(page), 'Cancel')
  await click(page, /^Done\b/)
  await swipe(vitamins, 105)
  await click(page, /^Upcoming/)
  assert.equal(await vitamins.count(), 1)
  await vitamins.click()
  assert.equal(await field(dialog(page), 'Due').inputValue(), '2026-12-11')
  await click(dialog(page), 'Cancel')
  await clearDone(page, /^Done\b/)
}

async function desktopTasks(page, radar) {
  await tab(page, 'Tasks')
  const list = page.getByRole('region', { name: 'Task list' })
  await visible(heading(list, radar ? /Today.*2/ : /Today.*3/))
  if (radar) {
    assert.equal(await button(page, 'Upcoming 11').count(), 1)
    assert.equal(await page.getByRole('form', { name: 'Quick add' }).count(), 0)
  }
  const search = field(page, 'Search tasks')
  await search.fill('inbox high')
  await visible(button(list, /^Reply to inbox/))
  if (radar) await click(page, /^Added by/)
  const inbox = page.getByRole('checkbox', { name: /^Inbox agent/ })
  await inbox.uncheck()
  await visible(list.getByText(radar ? /^Added by is hiding the 1 upcoming task that matches/ : /No tasks match/))
  await inbox.check()
  await search.press('Escape')
  assert.equal(await search.inputValue(), '')
  // Details open beside the list now. The original opens notes and the sheet from their own buttons.
  const groceries = button(list, /^Order groceries/)
  const editor = radar ? page.getByRole('region', { name: 'Task details' }) : dialog(page)
  if (radar) await groceries.click()
  else {
    await click(list, 'Notes: Order groceries')
    await visible(dialog(page).getByText(/Milk, eggs/))
    await click(dialog(page), 'Edit task')
  }
  assert.match(await field(editor, 'Notes').inputValue(), /Milk, eggs/)
  assert.equal(await field(editor, 'Time').inputValue(), '18:00')
  assert.equal(await field(editor, 'Reminder').inputValue(), 'before:30')
  await page.keyboard.press('Escape')
  if (radar) await groceries.hover()
  await click(list, 'Move to tomorrow: Order groceries')
  if (radar) await groceries.click()
  else await click(list, 'Edit Order groceries')
  assert.equal(await field(editor, 'Due').inputValue(), '2026-12-12')
  await click(editor, 'Cancel')
  await groceries.hover()
  await click(list, 'Move to Waiting: Order groceries')
  await field(dialog(page), 'Waiting on').fill('Demo market')
  await field(dialog(page), 'Follow up').fill('2026-12-13')
  await click(dialog(page), 'Move to Waiting')
  await click(page, /^Waiting/)
  await groceries.hover()
  await click(list, 'Waiting details: Order groceries')
  assert.equal(await field(dialog(page), 'Follow up').inputValue(), '2026-12-13')
  await click(dialog(page), 'Back to open')
  await click(page, /^Upcoming/)
  if (radar) {
    await field(page, 'New task').fill('Practice #home')
    await field(page, 'New task').press('Enter')
  } else {
    const form = page.getByRole('form', { name: 'Quick add' })
    await field(form, 'Task').fill('Practice')
    await field(form, 'Category').fill('Home')
    await field(form, 'Task').press('Enter')
  }
  const complete = page.getByRole('checkbox', { name: 'Complete Practice' })
  await complete.click()
  await complete.waitFor({ state: 'hidden' })
  await click(page, /^Completed/)
  assert.ok(await complete.isChecked())
  await complete.click()
  await click(page, /^Upcoming/)
  await button(list, /^Practice/).hover()
  await click(list, 'Delete Practice')
  await click(page.getByRole('alertdialog'), 'Cancel')
  await button(list, /^Practice/).hover()
  await click(list, 'Delete Practice')
  await click(page.getByRole('alertdialog'), 'Delete')
  await complete.waitFor({ state: 'hidden' })
  await clearDone(page, /^Completed/)
}

async function phoneEvent(page, radar) {
  await tab(page, 'Calendar')
  await click(page, 'Tuesday 8')
  await click(page, /^Sprint planning/)
  const eventDialog = page.getByRole('dialog', { name: 'Sprint planning' })
  const join = eventDialog.getByRole('link', { name: 'Join meeting' })
  await visible(join)
  if (radar) assert.equal(await join.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(77, 88, 187)')
  await follow(join, 'https://zoom.us/j/5551234567')
  await follow(
    eventDialog.getByRole('link', { name: /docs.google/ }),
    'https://docs.google.com/document/d/sprint-agenda',
  )
  assert.equal(await eventDialog.getByRole('link', { name: 'Open in Google Calendar' }).count(), 0)
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.copied = text
        },
      },
    })
  })
  await click(eventDialog, 'Copy')
  await visible(button(eventDialog, 'Copied'))
  assert.equal(
    await page.evaluate(() => window.copied),
    'Agenda: https://docs.google.com/document/d/sprint-agenda\nBring the vendor questions.',
  )
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw new Error('Denied')
    }
  })
  await click(eventDialog, 'Copied')
  await visible(eventDialog.getByText(/Couldn’t copy/))
  await click(eventDialog, 'Close')
  await click(page, 'Wednesday 9')
  const harbor = button(page, /^Harbor Project Kickoff/)
  const copy = button(page, /^Brandon Kickoff/)
  await harbor.click()
  await visible(dialog(page).getByText(/Family calendar/))
  await click(dialog(page), 'Not the same event')
  const [a, b] = await Promise.all([harbor.boundingBox(), copy.boundingBox()])
  assert.ok(Math.abs(a.y - b.y) < 1 && Math.abs(a.x - b.x) >= a.width)
  await harbor.click()
  await click(dialog(page), 'Same as…')
  await click(dialog(page), 'Cancel')
  await click(dialog(page), 'Same as…')
  await click(dialog(page), /Brandon Kickoff/)
  await copy.waitFor({ state: 'hidden' })
  await harbor.click()
  await visible(dialog(page).getByText(/Family calendar/))
  await click(dialog(page), 'Not the same event')
  await visible(copy)
  await click(page, 'Saturday 12')
  assert.equal(await button(page, /^Farmers market/).count(), 1)
  await click(page, /^Farmers market/)
  await visible(button(dialog(page), 'Not the same event'))
  await follow(dialog(page).getByRole('link', { name: 'Open in Google Calendar' }), 'https://calendar.google.com')
  await page.keyboard.press('Escape')
}

const field = (root, name) =>
  name === 'Notes' ? root.getByRole('textbox', { name, exact: true }) : root.getByLabel(name, { exact: true })
const dialog = (page) => page.getByRole('dialog')

async function phoneEditor(page, radar) {
  await tab(page, 'Tasks')
  await click(page, 'Add task')
  const sheet = dialog(page)
  const due = field(sheet, 'Due')
  assert.equal(await due.inputValue(), '2026-12-11')
  assert.ok(await due.evaluate((el) => el === document.activeElement))
  if (radar) assert.equal(await heading(sheet, 'New task').evaluate((el) => getComputedStyle(el).fontSize), '20px')
  await field(sheet, 'Title').fill('   ')
  assert.ok(await button(sheet, 'Add task').isDisabled())
  await field(sheet, 'Title').fill('Check fan')
  await field(sheet, 'Notes').fill('Clean filter')
  await field(sheet, 'Time').fill('14:30')
  await field(sheet, 'Reminder').selectOption('before:30')
  await field(sheet, 'Category').fill('Home')
  await click(sheet, 'High')
  await field(sheet, 'Repeat').selectOption('custom')
  await field(sheet, 'Ends').selectOption('until')
  await visible(sheet.getByRole('alert'))
  assert.ok(await button(sheet, 'Add task').isDisabled())
  await field(sheet, 'Repeat').selectOption('daily')
  await page.emulateMedia({ colorScheme: 'dark' })
  await click(sheet, 'Add task')
  await click(page, /^Check fan/)
  for (const [label, value] of Object.entries({
    Title: 'Check fan',
    Notes: 'Clean filter',
    Time: '14:30',
    Reminder: 'before:30',
    Repeat: 'daily',
    Category: 'Home',
  }))
    assert.equal(await field(sheet, label).inputValue(), value)
  assert.equal(await button(sheet, 'High').getAttribute('aria-pressed'), 'true')
  await field(sheet, 'Title').fill('Edited fan')
  await field(sheet, 'Reminder').selectOption('at')
  await field(sheet, 'Reminder time').fill('10:20')
  await click(sheet, 'Save')
  await click(page, /^Edited fan/)
  assert.equal(await field(sheet, 'Reminder time').inputValue(), '10:20')
  await click(sheet, 'Cancel')
  await button(page, /^Reply to inbox/).press('Enter')
  await visible(sheet.getByText('Inbox agent'))
  await click(sheet, 'Cancel')
  await click(page, /^Order groceries/)
  await follow(sheet.getByRole('link').first(), 'https://example.com/groceries')
  await click(sheet, 'Delete')
  await click(page.getByRole('alertdialog'), 'Cancel')
  await visible(button(page, /^Order groceries/))
}

async function changeDay(page, day) {
  await page.clock.setFixedTime(new Date(`2026-12-${day}T00:01:00-05:00`))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

async function phoneMidnight(page, current) {
  await click(page, 'Next day')
  if (current) await click(page.getByRole('group', { name: 'Day view' }), /^Schedule/)
  await click(page.getByRole('main'), 'Calendar')
  await visible(heading(page, 'Saturday, Dec 12'))
  await tab(page, 'Today')
  await click(page, 'All tasks')
  const last = button(page, /^Plan holiday travel/)
  await last.evaluate((el) => el.scrollIntoView({ block: 'end' }))
  const floating = button(page, 'Add task').last()
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('button')).some(
      (el) =>
        el.getAttribute('aria-label') === 'Add task' &&
        el.getAttribute('aria-hidden') !== 'true' &&
        el.getBoundingClientRect().top > 300,
    ),
  )
  await floating.tap()
  const due = field(dialog(page), 'Due')
  assert.equal(await due.inputValue(), '2026-12-11')
  await changeDay(page, 12)
  assert.equal(await due.inputValue(), '2026-12-11')
  await click(dialog(page), 'Cancel')
  await floating.tap()
  assert.equal(await due.inputValue(), '2026-12-12')
}

async function desktopMidnight(page, radar) {
  await tab(page, 'Tasks')
  if (radar) {
    const line = page.getByRole('form', { name: 'Add a task' })
    const input = field(line, 'New task')
    await input.fill('Call mom')
    await visible(line.getByText('Fri, Dec 11', { exact: true }))
    await changeDay(page, 12)
    await visible(line.getByText('Sat, Dec 12', { exact: true }))
    await input.fill('Call mom Dec 14')
    await changeDay(page, 13)
    await visible(line.getByText('Mon, Dec 14', { exact: true }))
    return
  }
  const form = page.getByRole('form', { name: 'Quick add' })
  const due = field(form, 'Due')
  assert.equal(await due.inputValue(), '2026-12-11')
  await changeDay(page, 12)
  assert.equal(await due.inputValue(), '2026-12-12')
}

async function phoneBooked(page, radar) {
  await tab(page, 'More')
  await click(page, /^House/)
  await click(page, 'Import 27 maintenance items')
  await visible(radar ? button(page, 'Needs dates 17').first() : page.getByText(/17 jobs need a first date/).first())
  await tab(page, 'Tasks')
  const chimney = button(page, /^Chimney check/)
  await changeDay(page, 15)
  await click(page, moveToToday)
  await visible(heading(page, radar ? /Late · 1/ : /Overdue · 1/))
  await swipe(chimney, -105)
  const confirm = page.getByRole('alertdialog', { name: 'Clear the booking?' })
  await click(confirm, 'Cancel')
  await swipe(chimney, -105)
  await click(confirm, 'Move it')
  await heading(page, radar ? /^Late ·/ : /^Overdue/).waitFor({ state: 'hidden' })
}

// Observe the real click and destination, cancelling before the browser leaves the demo.
async function follow(link, expected) {
  await link.evaluate((el) =>
    el.addEventListener(
      'click',
      (event) => {
        event.preventDefault()
        window.destination = [el.getAttribute('href'), el.target]
      },
      { once: true },
    ),
  )
  await link.click()
  assert.deepEqual(await link.evaluate(() => window.destination), [expected, '_blank'])
}

// Playwright supports tap but not a cross-engine touchscreen drag.
async function swipe(target, dx, dy = 0) {
  await target.scrollIntoViewIfNeeded()
  await target.evaluate(
    async (el, { dx: deltaX, dy: deltaY }) => {
      const box = el.getBoundingClientRect()
      const dispatch = (type, x, y) => {
        const touch = { clientX: box.left + box.width / 2 + x, clientY: box.top + box.height / 2 + y }
        const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
          touches: type === 'touchend' ? [] : [touch],
          changedTouches: [touch],
        })
        el.dispatchEvent(event)
      }
      dispatch('touchstart', 0, 0)
      if (deltaY) await new Promise((resolve) => setTimeout(resolve, 475))
      dispatch('touchmove', deltaX, deltaY)
      await new Promise(requestAnimationFrame)
      dispatch('touchend', deltaX, deltaY)
    },
    { dx, dy },
  )
}

async function clearDone(page, segment) {
  await click(page, segment)
  await click(page, 'Delete all completed')
  const confirm = page.getByRole('alertdialog')
  await click(confirm, 'Cancel')
  await visible(button(page, /^Pay water bill/))
  await click(page, 'Delete all completed')
  await click(confirm, 'Delete')
  await visible(page.getByText('Nothing completed yet.'))
}

async function desktopAppearance(page) {
  await page.emulateMedia({ colorScheme: 'dark' })
  await tab(page, 'Calendar')
  const work = button(page, /^Sprint planning/)
  assert.equal(await work.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(220, 233, 252)')
  await tab(page, 'Tasks')
  const form = await page.getByRole('form', { name: 'Add a task' }).boundingBox()
  const list = await page.getByRole('region', { name: 'Task list' }).boundingBox()
  assert.ok(form.y + form.height <= list.y && form.width === list.width, 'the add line sits above the full-width list')
}

async function responsive(open) {
  const { page } = await open({ width: 375, theme: 'dark' })
  const nav = page.getByRole('navigation', { name: 'Main' })
  for (const width of [375, 430, 899, 900, 901, 1216, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    const phone = width < 900
    await visible(button(nav, phone ? /^More/ : 'House'))
    for (const destination of ['Calendar', 'Tasks']) {
      await tab(page, destination)
      await visible(heading(page, phone ? destination : new RegExp('^' + destination)))
      const main = page.getByRole('main')
      assert.ok(
        await main.evaluate(
          (el) => el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth,
        ),
        destination + ' overflow at ' + width,
      )
      if (phone && destination === 'Calendar') {
        const short = button(page, /^Standup/)
        assert.ok(
          await short.evaluate((el) => {
            const box = el.getBoundingClientRect()
            return el.contains(document.elementFromPoint(box.x + 12, box.y + 43))
          }),
          '44px touch target on short meetings',
        )
        await click(page, 'Previous week')
        const day = await button(page, 'Friday 4').boundingBox()
        assert.ok(day.width >= 44 && day.height >= 44)
        await click(main, 'Today')
        await visible(button(page, /Friday 11, today/))
      }
      if (phone && destination === 'Tasks') {
        const last = button(page, /^Plan holiday travel/)
        await last.evaluate((el) => el.scrollIntoView({ block: 'end' }))
        const box = await last.boundingBox()
        assert.ok(box.y + box.height < (await nav.boundingBox()).y)
        await last.tap()
        await field(dialog(page), 'Title').fill('Long title '.repeat(12))
        await click(dialog(page), 'Save')
        await visible(button(page, /^Long title/))
        await tab(page, 'Today')
        await tab(page, 'Tasks')
        await click(page, /^Long title/)
        await field(dialog(page), 'Title').fill('Plan holiday travel')
        await click(dialog(page), 'Save')
      }
    }
  }
  await page.close()
  console.log('current responsive OK')
}

// Optional paired views of controls the prototype abbreviates or omits.
async function details(open, version) {
  const { page } = await open({ width: 390, theme: 'light' })
  const shot = async (name) => {
    await page.mouse.move(0, 0)
    await page.screenshot({
      path: (process.env.RADAR_OUTPUT || '.superpowers/radar') + '/' + name + '-' + version + '.png',
    })
  }
  await tab(page, 'Calendar')
  await click(page, 'Tuesday 8')
  await click(page, /^Sprint planning/)
  await visible(dialog(page))
  await shot('sprint-390-light')
  await click(dialog(page), 'Close')
  await tab(page, 'Tasks')
  await click(page, /^Order groceries/)
  await visible(dialog(page))
  await shot('groceries-390-light')
  await click(dialog(page), 'Cancel')
  await page.emulateMedia({ colorScheme: 'dark' })
  await click(page, /^Waiting/)
  await visible(button(page, /^Get quote for fence/))
  await shot('waiting-390-dark')
  await click(page, /^Done\b/)
  await click(page, 'Delete all completed')
  await visible(page.getByRole('alertdialog'))
  await shot('confirm-390-dark')
  await click(page.getByRole('alertdialog'), 'Cancel')
  await page.setViewportSize({ width: 1216, height: 844 })
  await tab(page, 'Calendar')
  const week = page.getByRole('region', { name: 'Week' })
  await click(week, /^Sprint planning/)
  const event = version === 'baseline' ? page.getByRole('region', { name: 'Event details' }) : dialog(page)
  await visible(event.getByText('Sprint planning'))
  await shot('week-1216-dark')
  await page.close()
}

const checks = {
  desktopAppearance,
  phoneMidnight,
  desktopMidnight,
  phoneBooked,
  phoneEditor,
  phoneEvent,
  desktopTasks,
  phoneTasks,
  desktopCalendar,
  phoneCalendar,
}
for (const version of process.env.CURRENT ? ['current'] : ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    if (process.argv[2] === 'details') return details(open, version)
    if (version === 'current' && (!process.argv[2] || 'responsive'.match(process.argv[2]))) await responsive(open)
    for (const [name, check] of Object.entries(checks)) {
      if (version === 'baseline' && name === 'desktopAppearance') continue
      if (process.argv[2] && !name.match(process.argv[2])) continue
      const { page } = await open({ width: name.startsWith('phone') ? 390 : 1216, theme: 'light' })
      page.setDefaultTimeout(8000)
      try {
        await check(page, version === 'current')
        console.log(version, name, 'OK')
      } catch (error) {
        console.error(name, error)
        await saveFailure(page)
        const outline = page.locator('body').ariaSnapshot()
        console.error(await outline.catch((problem) => `No page outline: ${problem.message}`))
        process.exitCode = 1
      } finally {
        await page.close()
      }
    }
  })
}
