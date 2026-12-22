// Ticket 05. Replay demo actions on both apps. Check the new geometry against the
// spec for More and the approved drawer. Permission, cache and service failures use isolated fixtures.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'
import { section } from './07-visit.mjs'

const button = (scope, name) => scope.getByRole('button', { name, exact: true })
const nav = (page) => page.getByRole('navigation', { name: 'Main' })
const hub = (page) => page.getByRole('navigation', { name: 'More' })
const tab = (page, name) => button(nav(page), new RegExp('^' + name + '\\b'))
const row = (page, name) => button(hub(page), new RegExp(name))
const PAGES = ['Notes', 'House', 'Orders', 'Net worth', 'AWS']

// Every row says its words in full, at each width and with larger text, and nothing overlaps or scrolls sideways.
async function rowsFit(open) {
  for (const theme of ['light', 'dark']) {
    const { page } = await open({ width: 375, theme })
    await tab(page, 'More').click()
    await row(page, 'Orders 5 on the way').waitFor()
    for (const width of [375, 390, 899]) {
      await page.setViewportSize({ width, height: 844 })
      for (const size of ['100%', '125%']) {
        const problems = await hub(page).evaluate((list, zoom) => {
          document.documentElement.style.zoom = zoom
          const found = []
          for (const el of list.querySelectorAll('button')) {
            const parts = [...el.children].map((part) => part.getBoundingClientRect())
            const name = el.innerText.replaceAll('\n', ' ')
            if (parts.some((part, i) => i && part.left < parts[i - 1].right)) found.push(name + ' overlaps')
            if ([...el.querySelectorAll('span, strong')].some((part) => part.scrollWidth > part.clientWidth + 1))
              found.push(name + ' is cut off')
          }
          const root = document.scrollingElement
          if (root.scrollWidth > root.clientWidth) found.push('scrolls sideways')
          document.documentElement.style.zoom = ''
          return found
        }, size)
        assert.deepEqual(problems, [], `${theme} ${width}px at ${size}`)
      }
    }
    await page.close()
  }
}

async function geometry(open) {
  const { page } = await open({ width: 390, theme: 'light' })
  await tab(page, 'More').click()
  await row(page, 'Orders 5 on the way').waitFor()
  const rows = await hub(page).getByRole('button').all()
  assert.deepEqual(await Promise.all(rows.map((el) => el.locator('strong').innerText())), PAGES, 'five rows in order')
  const boxes = await Promise.all(rows.map((el) => el.boundingBox()))
  for (const [i, box] of boxes.entries()) {
    assert.deepEqual([box.x, box.width], [boxes[0].x, boxes[0].width], 'rows line up')
    assert.ok(box.height >= 72, 'row height')
    if (i) assert.ok(Math.abs(box.y - boxes[i - 1].y - boxes[i - 1].height) < 1, 'one card, no gaps')
  }
  assert.equal((await button(page, /Calendar sync/).boundingBox()).height, 57)
  await button(page, /^Notifications & Settings/).click()
  const settings = page.getByRole('dialog', { name: 'Settings' })
  assert.deepEqual(
    await settings.evaluate((el) => [
      getComputedStyle(el).borderTopLeftRadius,
      Math.round(el.getBoundingClientRect().height),
    ]),
    ['28px', 760],
  )
  const notifications = settings.getByRole('region', { name: 'Notifications' })
  assert.equal(await notifications.evaluate((el) => getComputedStyle(el).borderRadius), '18px')
  if (process.env.BROWSER !== 'webkit') {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 48 } })
    await page.setViewportSize({ width: 390, height: 480 })
    const done = await button(settings, 'Done').boundingBox()
    assert.ok((await settings.boundingBox()).y >= 59)
    assert.ok(done.y + done.height <= 480 - 48)
  }
  await page.close()
}

const dialog = (page, name) => page.getByRole('dialog', { name, exact: true })
const pressed = async (control) => assert.equal(await control.getAttribute('aria-pressed'), 'true')
const focused = (control) => control.evaluate((el) => el === document.activeElement)

async function settingsWorkflow(page, phone) {
  const launch = button(page, phone ? /^Notifications & Settings/ : 'Settings')
  const sheet = dialog(page, 'Settings')
  const theme = sheet.getByRole('group', { name: 'Appearance' })
  await launch.click()
  await pressed(button(theme, phone ? 'Dark' : 'System'))
  await sheet.getByText('Not available in demo mode.').waitFor()
  assert.equal(await button(sheet, 'Sign out').count(), 0)
  const time = sheet.getByLabel('Morning brief time')
  const lead = sheet.getByLabel('Reminder lead time')
  assert.equal(await time.inputValue(), '07:30')
  assert.equal(await lead.inputValue(), '15')
  assert.equal(await sheet.getByRole('switch').count(), 7)
  for (const name of [
    'Morning brief',
    'Event reminders',
    'New briefings',
    'Order updates',
    'Research and answers',
    'Bookings',
    'Failed builds',
  ]) {
    const toggle = sheet.getByRole('switch', { name })
    await toggle.click()
    assert.equal(await toggle.isChecked(), name === 'New briefings')
    if (name === 'Morning brief' || name === 'Event reminders') {
      assert.ok(await (name === 'Morning brief' ? time : lead).isDisabled())
      await toggle.click()
    }
  }
  await time.fill('08:20')
  await lead.selectOption('30')
  await button(theme, 'Light').click()
  await button(theme, 'System').click()
  assert.equal(await time.inputValue(), '08:20')
  assert.equal(await lead.inputValue(), '30')
  await button(sheet, 'Save').click()
  await sheet.getByText(/^Saved\. Applies/).waitFor()
  assert.ok(await button(sheet, 'Save').isDisabled())
  await button(sheet, 'New key').click()
  const agent = sheet.getByLabel('Agent name')
  await agent.fill('Example')
  await page.emulateMedia({ colorScheme: 'dark' })
  assert.ok(await focused(agent))
  assert.equal(await agent.inputValue(), 'Example')
  await button(sheet, 'Cancel').click()
  await button(sheet, 'Delete revoked keys (1)').click()
  await button(sheet, 'Cancel').click()
  await button(sheet, 'Done').click()
  await sheet.waitFor({ state: 'hidden' })
  // Existing sheets have no general focus restoration. Check where the browser
  // leaves focus, then return by keyboard and reopen through the original entry.
  assert.ok(await page.evaluate(() => document.activeElement === document.body))
  await launch.focus()
  await page.keyboard.press('Enter')
  await sheet.waitFor()
  await page.keyboard.press('Escape')
  await sheet.waitFor({ state: 'hidden' })
  assert.ok(await focused(launch))
  if (phone) await pressed(button(page, 'Auto'))
  const sync = button(page, phone ? /^Calendar sync/ : 'Sync calendars now')
  await sync.click()
  assert.ok(await sync.isDisabled())
  if (phone) await sync.getByText('Syncing…').waitFor()
  else await page.getByRole('status').filter({ hasText: 'Syncing calendars' }).waitFor()
  await sync.click({ trial: true })
  assert.ok(await sync.isEnabled())
}

async function destinations(page, phone, current) {
  if (phone) {
    for (const words of current
      ? [
          '^Notes 5 notes, 1 being researched 1 answer$',
          '^House 27 maintenance jobs to import$',
          '^Orders 5 on the way, 1 today 1 late$',
          '^Net worth Amounts hidden here 1 out of date$',
          '^AWS 2 of 3 up, 1 deploying, \\$14\\.58 so far 1 failed$',
        ]
      : [
          '1 new Notes 5 notes · 1 research ready',
          'House Import 27 maintenance jobs',
          'Orders 5 on the way · 1 arriving today · 1 late',
          '1 stale Net worth 9 accounts · Amounts hidden here',
          'AWS dashboard 2/3 EC2 up · 1 deploy failed',
        ])
      await row(page, words).waitFor()
    assert.doesNotMatch(await row(page, 'Net worth').innerText(), /\$/)
  }
  for (const name of PAGES) {
    const link = phone ? row(page, name) : tab(page, name)
    if (phone) await link.tap()
    else await link.click()
    assert.equal(await tab(page, phone ? 'More' : name).getAttribute('aria-current'), 'page')
    if (name === 'Notes') {
      await button(page, /Winter tires.*New answer/).press('Enter')
      await dialog(page, 'Edit note').waitFor()
      await page.keyboard.press('Escape')
    } else if (name === 'House') {
      await button(page, 'Import 27 maintenance items').click()
      await button(page, current ? 'Maintenance' : 'Checklist').click()
      await page.getByRole('group', { name: current ? 'Maintenance filter' : 'Checklist filter' }).waitFor()
    } else if (name === 'Orders') {
      await button(page, /Running shoes.*Shipped/i).click()
      const edit = dialog(page, 'Edit order')
      const tracking = edit.getByLabel('Tracking link')
      await tracking.fill('invalid')
      await edit
        .getByRole('alert')
        .filter({ hasText: /must start with/ })
        .waitFor()
      assert.ok(await button(edit, 'Save').isDisabled())
      await tracking.fill('')
      await edit.getByRole('textbox', { name: /Notes/i }).fill('Draft')
      await page.emulateMedia({ colorScheme: 'light' })
      assert.equal(await edit.getByRole('textbox', { name: /Notes/i }).inputValue(), 'Draft')
      await button(edit, 'Delete').click()
      const confirm = page.getByRole('alertdialog', { name: 'Delete this order?' })
      await confirm.waitFor()
      assert.ok(await focused(button(confirm, 'Cancel')))
      await button(confirm, 'Cancel').click()
      await button(page, /Running shoes.*Shipped/i).waitFor()
    } else if (name === 'Net worth') {
      await button(page, 'Hide amounts').click()
      await button(page, 'Show amounts').waitFor()
      await button(page, '3 months').click()
      await pressed(button(page, '3 months'))
    } else {
      if (phone) await dialog(page, 'AWS').waitFor()
      await section(page, 'EC2 instances')
      await button(page, /^home-server/).click()
      const instance = dialog(page, 'home-server')
      await button(instance, 'Stop').click()
      const confirm = page.getByRole('alertdialog')
      await confirm.waitFor()
      assert.ok(await focused(button(confirm, 'Cancel')))
      await page.keyboard.press('Escape')
      await confirm.waitFor({ state: 'hidden' })
      await button(instance, 'Stop').waitFor()
      await page.keyboard.press('Escape')
      await instance.waitFor({ state: 'hidden' })
    }
    if (phone) {
      if (name === 'House') await tab(page, 'More').tap()
      else await button(page, name === 'AWS' ? 'Back' : 'Back to More').click()
      // Opening the answer cleared it.
      await row(page, current ? '^Notes 5 notes, 1 being researched$' : '1 researching Notes').waitFor()
      if (name === 'House') await row(page, 'House.*need dates').waitFor()
    }
  }
}

async function swipe(page) {
  const sheet = dialog(page, 'Settings')
  await button(page, /^Notifications & Settings/).tap()
  await sheet.evaluate((el) => {
    for (const [type, dy] of [
      ['touchstart', 0],
      ['touchmove', 160],
      ['touchend', null],
    ]) {
      const touches =
        dy === null
          ? []
          : [new Touch({ identifier: 1, target: el, clientX: 190, clientY: el.getBoundingClientRect().top + 9 + dy })]
      el.dispatchEvent(new TouchEvent(type, { bubbles: true, cancelable: true, touches }))
    }
  })
  await sheet.waitFor({ state: 'hidden' })
  await hub(page).waitFor()
}

async function responsive(open) {
  const { page } = await open({ width: 375, theme: 'dark' })
  const sheet = dialog(page, 'Settings')
  for (const width of [375, 430, 899, 900, 1440]) {
    await page.setViewportSize({ width, height: 844 })
    if (width < 900) {
      await tab(page, 'More').click()
      await row(page, 'Orders 5 on the way').waitFor()
      await button(page, /^Notifications & Settings/).click()
    } else await button(page, 'Settings').click()
    await sheet.waitFor()
    const switches = await sheet.getByRole('switch').all()
    const right = await Promise.all(switches.map(async (control) => (await control.boundingBox()).x))
    assert.ok(right.length === 7 && Math.max(...right) - Math.min(...right) < 1, 'align notification switches')
    const fits = await sheet.getByLabel('Reminder lead time').evaluate((el) => {
      const natural = el.cloneNode(true)
      natural.style.width = 'max-content'
      natural.style.position = 'absolute'
      natural.style.visibility = 'hidden'
      el.after(natural)
      const enough = el.offsetWidth >= natural.offsetWidth
      natural.remove()
      return enough
    })
    assert.ok(fits, 'show the entire lead time including the unit')
    const bounds = await sheet.boundingBox()
    if (width >= 900) assert.ok(Math.abs(bounds.y * 2 + bounds.height - 844) < 1)
    const zoom = await page.addStyleTag({ content: 'html { zoom: 1.15 }' })
    await button(sheet, 'New key').click()
    const name = sheet.getByLabel('Agent name')
    await name.fill('Draft')
    await page.setViewportSize({ width, height: 480 })
    await name.scrollIntoViewIfNeeded()
    const box = await name.boundingBox()
    assert.ok(box.y >= 0 && box.y + box.height <= (await button(sheet, 'Done').boundingBox()).y)
    assert.equal(await name.inputValue(), 'Draft')
    assert.ok(await sheet.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await button(sheet, 'Cancel').click()
    await button(sheet, 'Delete revoked keys (1)').click()
    await button(sheet, 'Cancel').click()
    await button(sheet, 'Done').click()
    await zoom.evaluate((el) => el.remove())
  }
  await page.close()
}

async function capture(open, version) {
  for (const width of [390, 1216]) {
    for (const theme of ['light', 'dark']) {
      const phone = width === 390
      for (const state of phone ? ['More', 'Settings', 'Calendar sync'] : ['Settings', 'Calendar sync']) {
        const reference = version === 'prototype'
        const { page, surface } = await open({ width, theme, prototype: reference ? state : undefined })
        if (!reference) {
          if (phone) {
            await tab(page, 'More').click()
            await row(page, 'Orders 5 on the way').waitFor()
          }
          if (state === 'Settings') {
            await button(page, phone ? /^Notifications & Settings/ : 'Settings').click()
            await dialog(page, 'Settings').getByRole('switch').first().waitFor()
          }
          if (state === 'Calendar sync') {
            const sync = button(page, phone ? /^Calendar sync/ : 'Sync calendars now')
            await sync.hover()
            await sync.click()
            await page
              .getByText(/Syncing/)
              .first()
              .waitFor({ state: 'attached' })
          }
        }
        if (state !== 'Calendar sync' || phone) await page.mouse.move(0, 0)
        const name = state.toLowerCase().replace(' ', '-')
        const path = process.env.RADAR_OUTPUT + '/' + [name, width, theme, version].join('-') + '.png'
        await page.evaluate(async () => {
          await document.fonts.ready
        })
        await surface.screenshot({ path, animations: 'disabled' })
        await page.close()
      }
    }
  }
}

if (process.env.RADAR_OUTPUT) {
  await withDemo('baseline', (open) => capture(open, 'baseline'))
  await withDemo('current', async (open) => {
    await capture(open, 'current')
    await capture(open, 'prototype')
  })
  process.exit(0)
}

// Both apps at the same time, each with its own server and browser.
const replay = (version) =>
  withDemo(version, async (open) => {
    if (version === 'current') {
      await geometry(open)
      await rowsFit(open)
      await responsive(open)
    }
    for (const width of [390, 1216]) {
      const phone = width < 900
      const { page } = await open({ width, theme: 'light' })
      page.setDefaultTimeout(20000)
      if (phone) {
        await tab(page, 'More').tap()
        for (const name of ['Auto', 'Light', 'Dark']) {
          await button(page, name).tap()
          await pressed(button(page, name))
        }
      }
      await settingsWorkflow(page, phone)
      console.log(version, width, 'settings and sync')
      await destinations(page, phone, version === 'current')
      if (phone && process.env.BROWSER !== 'webkit') await swipe(page)
      console.log(version, width, 'destinations, confirmation and return')
      await page.close()
    }
  })
await Promise.all(['baseline', 'current'].map(replay))
