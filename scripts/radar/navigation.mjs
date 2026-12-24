import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

async function appearance(open) {
  const { page } = await open({
    width: 1216,
    theme: 'dark',
    before: async (demoPage) => {
      await demoPage.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Blocked', 'SecurityError')
          },
        })
        // Inline boot code has run, the deferred app module hasn't.
        document.addEventListener('readystatechange', () => {
          if (document.readyState === 'interactive')
            window.firstBar = document.querySelector('meta[name=theme-color]').content
        })
      })
    },
  })
  assert.equal(await page.evaluate(() => window.firstBar), '#101419')
  await button(page, 'Settings').click()
  const theme = dialog(page, 'Settings').getByRole('group', { name: 'Appearance' })
  for (const [choice, color] of [
    ['Dark', 'rgb(16, 20, 25)'],
    ['Light', 'rgb(243, 246, 248)'],
    ['System', 'rgb(16, 20, 25)'],
  ]) {
    await button(theme, choice).click()
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), color)
  }
  await page.close()
}

const nav = (page) => page.getByRole('navigation', { name: 'Main' })
const tab = (page, name) => nav(page).getByRole('button', { name: new RegExp('^' + name + '\\b') })

async function phoneTabs(open) {
  const { page } = await open({ width: 390, theme: 'light' })
  assert.deepEqual(await nav(page).boundingBox(), { x: 12, y: 750, width: 366, height: 68 })
  const today = tab(page, 'Today')
  assert.equal(await today.evaluate((el) => getComputedStyle(el).color), 'rgb(17, 107, 57)')
  const lens = await nav(page).locator('.tab-lens').boundingBox()
  const button = await today.boundingBox()
  // WebKit rounds a flex share and a calculated fifth to adjacent subpixels.
  for (const key of ['x', 'y', 'width', 'height']) assert.ok(Math.abs(lens[key] - button[key]) < 0.1, key)
  await page.close()
}

async function rail(open) {
  const { page } = await open({ width: 1000, theme: 'dark' })
  assert.equal((await page.getByRole('complementary').first().boundingBox()).width, 84)
  const house = tab(page, 'House')
  await house.hover()
  const visibleLabel = (el) => getComputedStyle(el).opacity === '1'
  const label = page.getByText('House', { exact: true })
  assert.ok(await label.evaluate(visibleLabel))
  await page.mouse.move(500, 5)
  await house.focus()
  assert.ok(await label.evaluate(visibleLabel))
  assert.ok((await label.boundingBox()).x >= 84)
  assert.ok(await house.evaluate((el) => getComputedStyle(el).outlineStyle !== 'none'))
  await house.click()
  assert.equal(await house.getAttribute('aria-current'), 'page')
  assert.equal(await house.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(37, 48, 57)')
  await page.close()
}

async function searchDialog(open) {
  const { page } = await open({ width: 1216, theme: 'light' })
  await page.keyboard.press('/')
  const dialog = page.getByRole('dialog', { name: 'Search' })
  assert.equal((await dialog.boundingBox()).width, 450)
  await dialog.getByRole('heading', { name: 'Search', exact: true }).waitFor()
  await page.close()
}

const button = (page, name) => page.getByRole('button', { name, exact: true })
const dialog = (page, name) => page.getByRole('dialog', { name, exact: true })
const selected = async (page, name) => assert.equal(await tab(page, name).getAttribute('aria-current'), 'page', name)
const bar = (page, color) =>
  page.waitForFunction((expected) => document.querySelector('meta[name=theme-color]').content === expected, color)

async function replay(open, width, version) {
  const phone = width < 900
  const { page } = await open({ width, theme: 'light' })
  const [light, dark] = version === 'baseline' ? ['#F6F6F4', '#111210'] : ['#F3F6F8', '#101419']
  const theme = page.getByRole('combobox', { name: 'Theme' })
  const key = (value) => page.keyboard.press(value)
  const close = () => key('Escape')
  const search = button(page, /^Search\b/)
  const box = page.getByRole('combobox', { name: 'Search everything' })
  const result = (name) => page.getByRole('option', { name })
  await bar(page, light)
  await selected(page, 'Today')
  await button(nav(page), phone || version === 'baseline' ? /Briefings.*new/ : 'Briefings, 2 unread').waitFor()
  if (phone) await button(nav(page), /More.*new/).waitFor()
  if (phone) await search.tap()
  else await search.click()
  await box.waitFor()
  assert.ok(await box.evaluate((el) => document.activeElement === el))
  assert.equal(await page.getByRole('listbox').getByRole('option').count(), 10)
  await box.fill('zzzzzz')
  await page.getByText('Nothing matches “zzzzzz”.').waitFor()
  await close()
  assert.equal(await box.inputValue(), '')
  await close()
  await box.waitFor({ state: 'hidden' })
  await key('Control+k')
  await box.fill('Order groceries')
  await result(/^Order groceries/).waitFor()
  await key('Enter')
  await dialog(page, 'Task details').waitFor()
  await close()
  await key('Meta+k')
  await box.fill('Standup')
  await result(/^Standup Today/).click()
  await dialog(page, 'Standup').waitFor()
  await close()
  await key('/')
  await box.fill('Calendar')
  await result(/^Calendar/)
    .first()
    .waitFor()
  await button(page, 'Clear search').click()
  await key('ArrowDown')
  await key('Enter')
  await selected(page, 'Calendar')
  await key('/')
  await button(page, 'Cancel').click()
  await selected(page, 'Calendar')
  for (const [query, sheet, target] of [
    ['Winter tires', 'Edit note', 'Notes'],
    ['Running shoes', 'Edit order', 'Orders'],
  ]) {
    await key('/')
    await box.fill(query)
    await result(new RegExp('^' + query)).click()
    await dialog(page, sheet).waitFor()
    await selected(page, phone ? 'More' : target)
    await close()
    if (phone) await button(page, 'Back to More').click()
  }
  await key('/')
  await box.fill('Weekend Box Office')
  await result(/^Weekend Box Office/).click()
  await button(page, 'Delete briefing').waitFor()
  if (phone) await button(page, 'Back').click()
  else await selected(page, 'Briefings')
  console.log(version, width, 'search')
  for (const name of ['Calendar', 'Tasks', 'Briefings', 'Today']) {
    await tab(page, name).click()
    await selected(page, name)
  }
  if (phone) await tab(page, 'More').click()
  for (const name of ['Notes', 'House', 'Orders', 'Net worth', 'AWS']) {
    if (phone) {
      await button(page.getByRole('navigation', { name: 'More' }), new RegExp(name)).click()
      await selected(page, 'More')
      await button(page, name === 'AWS' ? 'Back' : 'Back to More').click()
      await page.getByRole('heading', { name: 'More' }).waitFor()
    } else {
      await tab(page, name).click()
      await selected(page, name)
      await page.getByRole('heading', { level: 1 }).first().waitFor()
    }
  }
  if (phone) {
    await button(page, 'Dark').click()
    await tab(page, 'Today').click()
  } else {
    const sync = button(page, 'Sync calendars now')
    await sync.click()
    assert.ok(await sync.isDisabled())
    await page.getByRole('status').filter({ hasText: 'Syncing calendars' }).waitFor()
    if (version === 'baseline') await theme.selectOption('dark')
    else {
      await button(page, 'Settings').click()
      await button(dialog(page, 'Settings'), 'Dark').click()
      await close()
    }
    await tab(page, 'Today').click()
  }
  await bar(page, dark)
  console.log(version, width, 'navigation')
  await page.reload()
  await nav(page).waitFor()
  await bar(page, dark)
  if (phone && version === 'current') {
    await tab(page, 'More').click()
    await button(page, /^Notifications & Settings/).click()
  } else await button(page, 'Settings').click()
  const prefs = dialog(page, 'Settings').getByRole('group', { name: 'Appearance' })
  assert.equal(await button(prefs, 'Dark').getAttribute('aria-pressed'), 'true')
  await button(prefs, 'Light').click()
  await bar(page, light)
  await button(prefs, 'System').click()
  await close()
  if (!phone && version === 'baseline') assert.equal(await theme.inputValue(), 'system')
  if (phone && version === 'current') await tab(page, 'Today').click()
  await button(page, 'Next day').click()
  await button(page, /^Add task/)
    .first()
    .click()
  const draft = dialog(page, 'Add task')
  const title = draft.getByLabel('Title', { exact: true })
  await title.fill('Fictional draft')
  await title.evaluate((el) => el.setSelectionRange(2, 7))
  const date = draft.getByLabel('Due', { exact: true })
  assert.equal(await date.inputValue(), '2026-12-12')
  const before = await draft.evaluate((el) => el.scrollTop)
  await page.emulateMedia({ colorScheme: 'dark' })
  await bar(page, dark)
  assert.deepEqual(
    await title.evaluate((el) => [document.activeElement === el, el.value, el.selectionStart, el.selectionEnd]),
    [true, 'Fictional draft', 2, 7],
  )
  assert.equal(await date.inputValue(), '2026-12-12')
  assert.equal(await draft.evaluate((el) => el.scrollTop), before)
  await button(draft, 'Cancel').click()
  await draft.waitFor({ state: 'hidden' })
  console.log(version, width, 'draft')
  if (phone) {
    await tab(page, 'More').click()
    await button(page.getByRole('navigation', { name: 'More' }), /House/).click()
    await button(page, 'Back to More').waitFor()
    await tab(page, 'More').click()
    await page.getByRole('navigation', { name: 'More' }).waitFor()
  }
  await page.goto(new URL('?page=orders', page.url()).href)
  await page.getByRole('heading', { name: 'Orders', exact: true }).waitFor()
  await selected(page, phone ? 'More' : 'Orders')
  assert.equal(new URL(page.url()).search, '')
  await page.evaluate(() =>
    navigator.serviceWorker.dispatchEvent(
      new MessageEvent('message', {
        data: { type: 'open', url: '/?note=n5' },
      }),
    ),
  )
  await dialog(page, 'Edit note').waitFor()
  await selected(page, phone ? 'More' : 'Notes')
  await page.close()
  console.log(version, width, 'notifications')
}

for (const version of ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    await Promise.all([390, 1216].map((width) => replay(open, width, version)))
    if (version === 'current') await Promise.all([rail(open), phoneTabs(open), appearance(open), searchDialog(open)])
  })
}
