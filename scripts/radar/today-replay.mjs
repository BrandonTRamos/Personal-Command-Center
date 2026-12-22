// The same fictional day, controls and outcomes on both sides of the redesign.
import assert from 'node:assert/strict'
import { checkOffBrief, openInBrief, openUpdates, withDemo } from './demo.mjs'

const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' })
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true })
const region = (page, name) => page.getByRole('region', { name, exact: true })
const brief = (page) => region(page, 'Your brief')
const checks = (page) => brief(page).getByRole('checkbox')
const undo = (page) => button(brief(page), 'Undo')
const view = (page, name) => button(page.getByRole('group', { name: 'Day view' }), name)
const today = (page, phone, current) =>
  phone && !current ? button(page.getByRole('group', { name: 'Choose day' }), 'Today') : button(page, /back to today/i)

async function at(page, local) {
  await page.clock.setFixedTime(new Date('2026-12-' + local + ':00-05:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

async function swipe(target, dx, dy = 0) {
  await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  const { x, y, width, height } = await target.boundingBox()
  const start = { clientX: x + width / 2, clientY: y + height / 2, identifier: 1 }
  await target.dispatchEvent('touchstart', { touches: [start] })
  if (dy) await target.page().waitForTimeout(500)
  await target.dispatchEvent('touchmove', {
    touches: [{ ...start, clientX: start.clientX + dx, clientY: start.clientY + dy }],
  })
  await target.dispatchEvent('touchend', { touches: [] })
}

async function briefActions(page, phone, current) {
  const card = brief(page)
  const inline = phone || current
  const rows = phone && current // One item open at a time.
  const actions = inline ? card : dialog(page, 'Brief item')
  const snooze = async () => {
    await button(card, inline ? 'Snooze' : /^More for:/)
      .first()
      .click()
    await button(actions, 'For an hour').waitFor()
  }
  if (rows) assert.equal(await card.locator('.brief-row').count(), 3)
  else await openUpdates(card)
  assert.equal(await checks(page).count(), rows ? 1 : 4)
  assert.doesNotMatch(await card.innerText(), /Evening Edition|Renew car registration/)
  assert.equal(await card.getByRole('link').count(), rows ? 0 : current ? 4 : 2)
  await snooze()
  await button(actions, 'Until this evening (6 PM)').waitFor()
  if (inline && !rows) {
    await button(card, 'Snooze').first().click()
    assert.equal(await card.getByRole('group', { name: /^Snooze:/ }).count(), 1)
  }
  await button(actions, inline ? 'Cancel snooze' : 'Cancel').click()
  await button(page, 'Next day').click()
  if (!inline) await button(card, /^More for: 3 emails/).click()
  if (rows) await openInBrief(card.getByRole('listitem').filter({ hasText: '3 emails' }))
  await (inline ? button(card, 'Make task').nth(rows ? 0 : 1) : button(actions, /^Make it a task/)).click()
  if (!rows) assert.equal(await checks(page).count(), 3)
  assert.match(await card.innerText(), /1 done/i)
  assert.equal(await button(page, /^3 emails flagged/).count(), 0)
  await today(page, phone, current).click()
  const made = button(page, /^3 emails flagged/)
  assert.equal(await made.count(), 1)
  await made.click()
  const edit = dialog(page, 'Task details')
  assert.match(await edit.innerText(), /inbox agent/i)
  assert.equal(await edit.getByLabel('Due', { exact: true }).inputValue(), '2026-12-11')
  assert.equal(
    await edit.getByPlaceholder('Details, links, anything worth remembering').inputValue(),
    'Open inbox: https://mail.google.com\nOldest one: https://mail.google.com/#search/is:starred',
  )
  await button(edit, 'Cancel').click()
  await undo(page).click()
  assert.equal(await made.count(), 0)
  if (!rows) assert.equal(await checks(page).count(), 4)
  for (let left = 3; left >= 0; left--) {
    await checkOffBrief(card, 1)
    if (!rows) assert.equal(await checks(page).count(), left)
    assert.match(await card.innerText(), new RegExp(4 - left + ' done', 'i'))
  }
  if (current) assert.match(await card.textContent(), /1 needs you/)
  else assert.match(await card.innerText(), /all clear/i)
  await undo(page).click()
  assert.equal(await checks(page).count(), 1)
  await snooze()
  await button(actions, 'Until tomorrow morning (8 AM)').click()
  assert.match(await card.innerText(), /3 done/i)
  await at(page, '12T07:59')
  assert.equal(await checks(page).count(), 0)
  await at(page, '12T08:00')
  await checks(page).first().waitFor()
  await snooze()
  await button(actions, 'For an hour').click()
  assert.equal(await checks(page).count(), 0)
  await undo(page).click()
  assert.equal(await checks(page).count(), 1)
  await checks(page).first().click()
  await undo(page).waitFor()
  await undo(page).waitFor({ state: 'hidden', timeout: 9500 })
  assert.ok((await card.boundingBox()).height < 102)
}

async function day(page, phone, current) {
  const tasks = region(page, phone ? 'Tasks today' : 'Tasks')
  if (phone && current) {
    // The phone's row marks its notes, and they open with the task.
    assert.match(await button(tasks, /^Order groceries/).innerText(), /Has notes/)
    assert.equal(await button(tasks, /^Notes: /).count(), 0)
  } else {
    await button(tasks, 'Notes: Order groceries').click()
    const notes = dialog(page, 'Notes: Order groceries')
    assert.equal(await notes.getByRole('link').getAttribute('href'), 'https://example.com/groceries')
    await button(notes, 'Close').click()
  }
  const groceries = button(tasks, /^Order groceries/)
  const fence = button(tasks, /^Get quote for fence repair/)
  if (phone) {
    await swipe(groceries, 0, -180)
    assert.ok((await groceries.boundingBox()).y < (await button(tasks, /^Take vitamins/).boundingBox()).y)
    await swipe(groceries, 110)
  } else await tasks.getByRole('checkbox', { name: 'Complete Order groceries' }).click()
  await button(tasks, 'Undo').click()
  assert.ok(await groceries.isVisible())
  if (phone) {
    await swipe(fence, -105)
    await swipe(groceries, -105)
    assert.equal(await fence.count(), 0)
    assert.equal(await groceries.count(), 0)
    if (current) await view(page, /^Schedule/).click()
    await swipe(region(page, 'Events today'), -100)
    if (current) {
      await region(page, 'Events tomorrow').waitFor()
      await view(page, /^Tasks \d+$/).click()
    }
  } else {
    await button(tasks, 'Move to tomorrow: Get quote for fence repair').click()
    await button(tasks, 'Move to tomorrow: Order groceries').click()
    await button(page, 'Next day').click()
  }
  const tomorrow = region(page, phone ? 'Tasks tomorrow' : 'Tasks')
  assert.ok(await button(tomorrow, /^Get quote for fence repair/).isVisible())
  assert.ok(await button(tomorrow, /^Order groceries/).isVisible())
  if (phone && current) await view(page, /^Schedule/).click()
  const schedule = region(page, 'Events tomorrow')
  assert.match(await schedule.innerText(), /Farmers market/)
  if (!phone && current) {
    await button(schedule, /Farmers market/).click()
    await button(dialog(page, 'Farmers market'), 'Close').click()
  }
  await button(page, /^Add task/)
    .first()
    .click()
  const sheet = dialog(page, 'Add task')
  const due = sheet.getByLabel('Due', { exact: true })
  assert.equal(await due.inputValue(), '2026-12-12')
  await at(page, '12T00:01')
  assert.equal(await due.inputValue(), '2026-12-12')
  await button(sheet, 'Cancel').click()
  await button(page, /^Add task/)
    .first()
    .click()
  assert.equal(await due.inputValue(), '2026-12-13')
  await button(sheet, 'Cancel').click()
  if (phone) {
    await button(schedule, 'Calendar').click()
    assert.equal(await button(page, /^Sunday 13/).getAttribute('aria-pressed'), 'true')
  } else {
    if (current) {
      await button(schedule, 'Calendar').waitFor()
    } else {
      assert.equal(
        await schedule.getByRole('link', { name: 'Open in Google Calendar' }).getAttribute('href'),
        'https://calendar.google.com',
      )
    }
    await today(page, false).click()
    await button(tasks, 'All tasks').click()
    await page.getByRole('heading', { name: 'Tasks', exact: true }).first().waitFor()
  }
}

async function meetings(page, phone, current) {
  const now = button(page, /Now .*ends in 4 min.*Standup/i)
  assert.match(await now.innerText(), current ? /Camping trip\s+at 3 PM/ : /Work · Zoom/)
  assert.equal(await page.getByRole('link', { name: /^Join/ }).count(), 0)
  await now.click()
  await button(dialog(page, 'Standup'), 'Close').click()
  await at(page, '08T13:50')
  const join = page.getByRole('link', { name: 'Join Zoom: Sprint planning' })
  assert.equal(await join.getAttribute('href'), 'https://zoom.us/j/5551234567')
  await button(page, /Up next .*in 10 min.*Sprint planning/i).click()
  await button(dialog(page, 'Sprint planning'), 'Close').click()
  await at(page, '08T14:05')
  await button(page, /Now .*ends in 40 min.*Sprint planning/i).waitFor()
  await at(page, '09T16:35')
  await button(page, /Now .*Kickoff/i).click()
  await button(page.getByRole('dialog'), 'Close').click()
  await at(page, '12T10:15')
  await button(page, /Now .*Farmers market/i).click()
  assert.match(await dialog(page, 'Farmers market').innerText(), /Family \+ Personal|Personal \+ Family/i)
  await button(dialog(page, 'Farmers market'), 'Close').click()
  await at(page, '07T16:10')
  await page.getByText(current ? /^Standup\s+tomorrow, 9:30 AM$/ : /Tomorrow starts with Standup/).waitFor()
}

async function shortcuts(page, phone) {
  const preview = button(page, /2 new briefings.*Evening Edition/i)
  await preview.click()
  await page.getByTitle('News Briefing — Evening Edition').first().waitFor()
  if (phone) await button(page, 'Back').click()
  const main = page.getByRole('navigation', { name: 'Main' })
  await button(main, /^Today/).click()
  await button(page, /New briefing.*Weekend Box Office Preview/i).click()
  await page.getByTitle('Weekend Box Office Preview').first().waitFor()
  if (phone) await button(page, 'Back').click()
  await button(main, /^Today/).click()
  assert.equal(await button(page, /new briefing/i).count(), 0)
  await button(page, 'Answer ready').click()
  assert.equal(await dialog(page, 'Edit note').getByLabel('Title', { exact: true }).inputValue(), 'Winter tires')
}

// Only the local demo data module changes here. No subscription or product code changes.
async function extraRecords(page) {
  await page.route(/^http:\/\/127\.0\.0\.1:\d+\/src\/data\/mock.ts$/, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
      export * from '/src/data/mock.ts?stock'
      import * as stock from '/src/data/mock.ts?stock'
      export const mockEvents = now => [
        ...stock.mockEvents(now),
        {id:'outlook:ooo', date:'2026-12-11', time:'9:40 – 10 AM', start:580, end:600,
          title:'Work PTO', where:'', calendar:'Work', allDay:false}
      ]
      export const mockNotes = now => stock.mockNotes(now).map(note => note.id === 'n4'
        ? {...note, researchSource:'Research agent', researchedAt:now.toISOString(), findings:'Demo findings'}
        : note)
    `,
    }),
  )
}

async function multiple(page, phone, current) {
  if (phone && current) await view(page, /^Schedule/).click()
  assert.doesNotMatch(await page.locator('body').innerText(), /Work PTO/)
  assert.match(await region(page, 'Events today').innerText(), /Jake.s birthday/i)
  if (phone && !current) await button(page, '3 events').waitFor()
  await button(page, '2 research updates').click()
  await page.getByRole('heading', { name: 'Notes', exact: true }).first().waitFor()
  assert.equal(await dialog(page, 'Edit note').count(), 0)
}

// Supply the Summary data client to the existing observer in this page only. All other data stays local.
// Emit a second synced list during a pending completion, followed by its acknowledgement and Undo.
async function summaryFeed(page) {
  await page.route(/^http:\/\/127\.0\.0\.1:\d+\/src\/lib\/useSummaries.ts$/, async (route) => {
    const response = await route.fetch()
    const js = await response.text()
    const body = js.replace('/src/lib/backend.ts', '/demo-summary-feed.js')
    assert.notEqual(body, js)
    await route.fulfill({ response, body })
  })
  await page.route('**/demo-summary-feed.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
      import { mockSummaries } from '/src/data/mock.ts'
      let items = mockSummaries(new Date()).slice(0, 2)
      let emit
      const Summary = {
        observeQuery: () => ({ subscribe({ next }) {
          emit = () => next({ items, isSynced: true })
          emit()
          return { unsubscribe() { emit = null } }
        }}),
        async update(change) {
          if (change.completedAt) {
            items = [...items, { id:'arrival', date:'2026-12-11', createdAt:new Date().toISOString(),
              source:'Demo agent', text:'New delivery update https://example.com/status' }]
            emit()
            await new Promise(resolve => setTimeout(resolve, 200))
          }
          const data = { ...change, updatedAt:new Date().toISOString() }
          items = items.map(row => row.id === change.id ? { ...row, ...data } : row)
          emit()
          return { data }
        }
      }
      export const backendConfigured = true
      const Decision = { list: async () => ({ data: [] }) }
      export const client = { models: { Summary, Decision } }
    `,
    }),
  )
}

async function arrival(page, phone, current) {
  const card = brief(page)
  if (phone && current) {
    const row = (text) => card.locator('.brief-row').and(button(page, text))
    const isOpen = (text) => row(text).and(card.locator('[aria-expanded="true"]')).waitFor()
    await isOpen(/Daycare pickup/)
    await checks(page).click()
    await row(/New delivery update/).waitFor()
    await isOpen(/3 emails/)
    assert.match(await card.innerText(), /1 done/i)
    await undo(page).click()
    await row(/Daycare pickup/).waitFor()
    await page.waitForTimeout(350)
    await isOpen(/3 emails/)
    assert.equal(await card.locator('.brief-row').count(), 3)
    return
  }
  assert.equal(await checks(page).count(), 2)
  await checks(page).first().click()
  const incoming = brief(page).getByRole('link', { name: 'https://example.com/status' })
  await incoming.waitFor()
  assert.equal(await checks(page).count(), 2)
  assert.match(await brief(page).innerText(), /1 done/i)
  await undo(page).click()
  await page.waitForTimeout(350)
  const rows = await checks(page).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))
  assert.equal(rows.length, 3)
  assert.match(rows.join(' '), /Daycare pickup.*3 emails.*New delivery update/)
  assert.equal(await incoming.count(), 1)
}

for (const version of ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    await Promise.all(
      [390, 1216].map(async (width) => {
        const phone = width === 390
        for (const replay of [shortcuts, multiple, arrival, briefActions, day, meetings]) {
          if (!phone && version === 'baseline' && replay === meetings) continue
          const before = async (page) => {
            page.setDefaultTimeout(90000)
            if (replay === multiple) await extraRecords(page)
            if (replay === arrival) await summaryFeed(page)
          }
          const { page } = await open({ width, theme: 'light', before })
          page.setDefaultTimeout(12000)
          console.log(version, width, replay.name)
          await replay(page, phone, version === 'current').catch((error) => {
            console.error(width, replay.name, error)
            process.exitCode = 1
          })
          await page.close()
        }
      }),
    )
  })
}
