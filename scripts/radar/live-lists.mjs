// A signed-in session with only the auth boundary and data client replaced. No credentials, real data or network.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

async function session(page) {
  await page.route('**/src/lib/backend.ts', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      path: 'scripts/radar/live-backend.mjs',
    }),
  )
  await page.route('**/src/SignedIn.tsx', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
      import { resumeDataCache } from '/src/lib/dataCache.ts'
      import { resumeBriefingCache } from '/src/lib/briefingCache.ts'
      resumeDataCache()
      resumeBriefingCache()
      export { default as SignedIn } from '/src/App.tsx'
    `,
    }),
  )
}
const button = (root, name) => root.getByRole('button', { name, exact: true })
const tab = (page, name) => button(page.getByRole('navigation', { name: 'Main' }), new RegExp('^' + name)).click()
const more = async (page, name) => {
  await tab(page, 'More')
  await button(page.getByRole('navigation', { name: 'More' }), new RegExp('^' + name)).click()
}

async function notes(page) {
  // A push requested a note whose row has not arrived. A different destination cancels that request.
  await page.getByRole('heading', { name: 'Notes', exact: true }).waitFor()
  await tab(page, 'Tasks')
  await page.evaluate(() => {
    window.demo.notes = [{ id: 'later', text: 'The delayed note', createdAt: new Date().toISOString() }]
    window.demo.sendNotes()
  })
  await more(page, 'Notes')
  const note = page.getByRole('article').filter({ hasText: 'The delayed note' })
  await note.waitFor()
  assert.equal(await page.getByRole('dialog').count(), 0, 'leaving Notes cancels a pending open')
  await note.getByRole('button').first().click()
  await page.getByRole('dialog', { name: 'Edit note' }).waitFor()
  await page.keyboard.press('Escape')

  // No live event is sent. Recovery has to come from a fresh subscription after iOS suspension.
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
    document.dispatchEvent(new Event('visibilitychange'))
    window.demo.notes = [{ ...window.demo.notes[0], text: 'Changed while away' }]
  })
  await page.clock.fastForward(31_000)
  await page.evaluate(() => {
    delete document.visibilityState
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.getByText('Changed while away', { exact: true }).waitFor()
  console.log('Delayed note and missed changes on resume')
}

async function briefings(page) {
  await tab(page, 'Briefings')
  const edition = (title) => page.getByText(title, { exact: true })
  await edition('First edition').waitFor()
  await page.evaluate(() => {
    window.demo.edition = 'From the next poll'
  })
  await page.clock.fastForward(60_000)
  await edition('From the next poll').waitFor()
  await page.evaluate(() => {
    window.demo.edition = 'On return'
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await edition('On return').waitFor()
  await page.evaluate(() => {
    window.demo.offline = true
    document.dispatchEvent(new Event('visibilitychange'))
  })
  await page.clock.fastForward(1000)
  assert.ok(await edition('On return').isVisible(), 'a read with errors must keep the last good list')
  await page.evaluate(() => {
    window.demo.offline = false
    window.demo.edition = 'Recovered'
  })
  await page.clock.fastForward(2000)
  await edition('Recovered').waitFor()
  console.log('Briefing missed during disconnect, resume, failed read and automatic retry')
}

async function accounts(page) {
  await more(page, 'Net worth')
  const add = async (name) => {
    await button(page, 'New account').first().click()
    const dialog = page.getByRole('dialog', { name: 'New account' })
    await dialog.getByLabel('Name', { exact: true }).fill(name)
    await dialog.getByRole('radio', { name: 'Cash' }).click()
    await dialog.getByLabel('Balance', { exact: true }).fill('35')
    await button(dialog, 'Add account').click()
  }
  await page.evaluate(() => {
    window.demo.offline = true
  })
  await add('Failed account')
  await page.getByRole('alert').filter({ hasText: 'Failed account' }).waitFor()
  await button(page, 'Dismiss').click()
  await page.evaluate(() => {
    window.demo.offline = false
  })
  await add('Saved account')
  await page.waitForFunction(() => window.demo.writes.some((row) => row.amount === 35))
  const writes = await page.evaluate(() => window.demo.writes)
  assert.equal(writes.length, 3, 'only a saved Account may write a first Balance')
  assert.equal(writes[0].name, 'Failed account')
  assert.equal(writes[1].name, 'Saved account')
  assert.equal(writes[2].accountId, writes[1].id)
  console.log('Account failure and first Balance')
}

async function settings(page) {
  await tab(page, 'More')
  const aws = button(page, /^AWS Instances/)
  await aws.click()
  const dashboard = page.getByRole('dialog', { name: 'AWS' })
  await dashboard.getByRole('heading', { name: 'EC2 instances' }).waitFor()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark')
  const dot = (state) =>
    dashboard
      .locator('.aws-state')
      .filter({ hasText: state })
      .locator('.aws-dot')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
  const running = await dot('Running')
  for (const state of ['Starting', 'Stopping'])
    assert.notEqual(await dot(state), running, state + ' should be distinguishable from Running in Dark')
  await page.clock.fastForward(1000)
  await button(dashboard, 'Back').click()
  await button(page, /^AWS 1 of 3 up/).waitFor()

  await page.evaluate(() => {
    window.demo.offline = true
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.demo.copied = text
        },
      },
    })
  })
  await button(page, /^Notifications & Settings/).click()
  const dialog = page.getByRole('dialog', { name: 'Settings' })
  const retry = button(dialog, 'Try again')
  await retry.waitFor()
  assert.equal(await dialog.getByRole('switch', { name: 'Morning brief' }).count(), 0)
  await page.evaluate(() => {
    window.demo.offline = false
  })
  await retry.click()
  assert.ok(!(await dialog.getByRole('switch', { name: 'Morning brief' }).isChecked()))
  const endpoint = 'https://tools.example.org/mcp'
  assert.equal(await dialog.getByLabel('MCP URL').inputValue(), endpoint)
  await button(dialog, 'Copy').click()
  assert.equal(await page.evaluate(() => window.demo.copied), endpoint)
  const revoke = await button(dialog, 'Revoke').boundingBox()
  assert.ok(revoke.height >= 44 && revoke.width >= 44, 'Revoke has a full touch target')
  await button(dialog, 'Done').click()
  await button(page, /^House .*1 due today/).waitFor()
  await page.clock.fastForward(15 * 60 * 60_000)
  await button(page, /^House .*1 overdue/).waitFor()
  console.log('Returning to More, notification retry and copied endpoint')
}

async function questions(page) {
  const brief = page.getByRole('region', { name: 'Your brief' })
  const first = brief.getByRole('article', { name: 'First visit?' })
  const second = brief.getByRole('article', { name: 'Second visit?' })
  const morning = button(first, 'Morning')
  await morning.waitFor()
  const link = await first.getByRole('link', { name: 'i', exact: true }).boundingBox()
  assert.ok(link.width >= 44 && link.height >= 44, 'short reference link is tappable')
  await first.getByRole('link').focus()
  await page.keyboard.press('Tab')
  assert.ok(
    await button(first, 'Snooze question').evaluate((el) => document.activeElement === el),
    'Snooze precedes Dismiss',
  )

  // A quota failure must stop the first submission. Losing a reply must lock only its question.
  await page.evaluate(() => {
    window.demo.canSave = false
    const set = Storage.prototype.setItem
    Storage.prototype.setItem = function (key, value) {
      if (!window.demo.canSave) throw new DOMException('Storage full', 'QuotaExceededError')
      set.call(this, key, value)
    }
  })
  await morning.click()
  await brief
    .getByRole('alert')
    .filter({ hasText: /nothing was sent/i })
    .waitFor()
  assert.deepEqual(await page.evaluate(() => window.demo.answers), [])
  await page.evaluate(() => {
    window.demo.canSave = true
  })
  await morning.click()
  await brief
    .getByRole('alert')
    .filter({ hasText: /answer unconfirmed/i })
    .waitFor()
  assert.ok(await morning.isDisabled())
  await page.setViewportSize({ width: 1000, height: 460 })
  const afternoon = button(second, 'Afternoon')
  await afternoon.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  assert.ok((await first.boundingBox()).y < 0, 'the brief has scrolled')
  await afternoon.click()
  const saved = brief.getByRole('status').filter({ hasText: 'Answer saved · Afternoon' })
  await saved.waitFor()
  assert.ok(
    await saved.evaluate((el) => {
      const r = el.getBoundingClientRect()
      return (
        r.top >= 0 &&
        r.bottom <= innerHeight &&
        el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
      )
    }),
    'the answer stays visible after scrolling',
  )
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  assert.ok(await morning.isDisabled())
  assert.deepEqual(await page.evaluate(() => window.demo.answers), ['0', '1'])
  console.log('Storage failure, independent answers and no replay on reconnect')
}

async function tasks(page) {
  await tab(page, 'Tasks')
  const job = page.getByText('Booked inspection', { exact: true })
  await job.waitFor()
  assert.equal(await button(page, 'Move to Waiting: Booked inspection').count(), 0)
  await job.click()
  const details = page.getByRole('dialog', { name: 'Maintenance details' })
  const postpone = details.getByRole('group', { name: 'Postpone', exact: true })
  await button(postpone, 'Pick a date').click()
  const day = postpone.getByLabel('New due date')
  await day.fill('2026-12-20')
  await button(postpone, 'Postpone').click()
  const confirm = page.getByRole('alertdialog', { name: 'Clear the booking?' })
  await confirm.waitFor()
  await page.keyboard.press('Escape')
  await confirm.waitFor({ state: 'detached' })
  assert.equal(await day.inputValue(), '2026-12-20', 'Escape cancels only the confirmation and keeps the date')
  await page.keyboard.press('Escape')
  await details.waitFor({ state: 'detached' })

  const input = page.getByRole('textbox', { name: 'New task' })
  await input.fill('After midnight')
  await page.clock.fastForward(15 * 60 * 60_000)
  await input.press('Enter')
  await page.waitForFunction(() => window.demo.writes.length > 0)
  const [added] = await page.evaluate(() => window.demo.writes)
  assert.equal(added.due, '2026-12-12')
  await button(page, 'Move to Waiting: After midnight').waitFor({ state: 'attached' })
  console.log('Booked job, Escape and Quick add across midnight')
}

await withDemo('current', async (open) => {
  const { page } = await open({ width: 390, path: '?note=later', before: session, advanceClock: true })
  page.setDefaultTimeout(6000)
  await notes(page)
  await briefings(page)
  await settings(page)
  await accounts(page)
  await page.close()
  const { page: desktop } = await open({ width: 1000, before: session, advanceClock: true })
  desktop.setDefaultTimeout(6000)
  await questions(desktop)
  await desktop.setViewportSize({ width: 1000, height: 844 })
  await tasks(desktop)
  await desktop.close()
})
