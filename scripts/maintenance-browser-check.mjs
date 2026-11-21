// Run against VITE_DEMO=1 npm run dev. Uses in-memory demo data; makes no backend writes.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = process.env.HOUSE_TEST_URL ?? 'http://127.0.0.1:5173/'
const output = process.env.HOUSE_TEST_OUTPUT ?? '.superpowers/sdd/2026-11-08-home-maintenance/browser'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true })
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'America/New_York', colorScheme: 'light' })
const page = await context.newPage()
const errors = []
page.on('pageerror', error => errors.push(error.message))
const nav = name => page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('button', { name, exact: true })
const tab = name => page.getByRole('group', { name: 'Maintenance view' }).getByRole('button', { name, exact: true })
const row = title => page.locator('.house-row').filter({ has: page.getByText(title, { exact: true }) })
// The phone opens House from More.
const openHouse = async () => { await nav('More').click(); await page.getByRole('navigation', { name: 'More', exact: true }).getByRole('button', { name: /^House/ }).click() }
const alarm = 'Test smoke and carbon monoxide alarms'
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
const noOverflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
const closeSheet = async () => page.getByRole('dialog', { name: 'Maintenance details' }).waitFor({ state: 'hidden' })

try {
  await page.goto(base)
  await openHouse()
  await page.getByRole('button', { name: 'Import 27 maintenance items', exact: true }).click()
  await page.locator('.house-setup').filter({ hasText: '27' }).waitFor()
  assert.match(await page.locator('.house-hero').innerText(), /first date/)
  assert.equal(await page.locator('.house-row').count(), 0)
  const tops = await page.locator('.house-tabs button').evaluateAll(items => items.map(el => el.getBoundingClientRect().top))
  assert.equal(new Set(tops).size, 1, 'Phone view tabs must fit on one row')
  await noOverflow()

  await page.locator('.house-setup').click()
  assert.equal(await page.locator('.house-row').count(), 27)
  await row(alarm).click()
  await page.getByLabel('Next due', { exact: true }).fill(today)
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  await tab('Upcoming').click()
  assert.equal(await row(alarm).count(), 1)
  await page.screenshot({ path: `${output}/phone-due.png` })

  await nav('Today').click()
  await page.getByText(alarm, { exact: true }).waitFor()
  await nav('Tasks').click()
  await page.getByText(alarm, { exact: true }).click()
  await page.getByRole('dialog', { name: 'Maintenance details' }).waitFor()
  assert.match(await page.locator('.maintenance-instructions').first().innerText(), /Press the test button/)
  await page.getByRole('button', { name: 'Close maintenance details' }).click()

  await openHouse()
  await row(alarm).click()
  await page.getByRole('button', { name: 'Mark done', exact: true }).click()
  await closeSheet()
  await page.locator('.task-undo').getByRole('button', { name: 'Undo', exact: true }).click()
  await page.locator('.task-undo').waitFor({ state: 'hidden' })
  await row(alarm).click()
  await page.getByRole('button', { name: 'Mark done', exact: true }).click()
  await closeSheet()
  await tab('History').click()
  assert.equal(await page.locator('.house-row').count(), 1)
  assert.match(await row(alarm).innerText(), /· DIY/)
  const whoChoice = name => page.getByRole('group', { name: 'DIY or Pro' }).getByRole('button', { name, exact: true })
  await row(alarm).click()
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  assert.equal(await whoChoice('DIY').getAttribute('aria-pressed'), 'true')
  await whoChoice('Pro').click()
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  assert.match(await row(alarm).innerText(), /· DIY/, 'A completion keeps the label it had')
  await row(alarm).click()
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  assert.equal(await whoChoice('Pro').getAttribute('aria-pressed'), 'true')
  await page.getByRole('button', { name: 'Archive item', exact: true }).click()
  await closeSheet()
  await tab('Checklist').click()
  await page.getByRole('button', { name: 'Archived', exact: true }).click()
  await row(alarm).click()
  assert.equal(await whoChoice('DIY').isDisabled(), true, 'An archived job\'s label is locked until it is restored')
  await page.getByRole('button', { name: 'Restore item', exact: true }).click()
  await closeSheet()
  await page.getByRole('button', { name: 'All active', exact: true }).click()
  const heater = 'Flush the water heater and test its pressure-relief valve'
  assert.match(await row(heater).innerText(), /· DIY or Pro/, 'Mixed imported labels show as they are')
  await row(heater).click()
  assert.equal(await page.locator('.maintenance-who [aria-pressed=true]').count(), 0)
  await page.getByText('Imported as “DIY or Pro”', { exact: false }).waitFor()
  await page.screenshot({ path: `${output}/phone-who-mixed.png` })
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await page.getByRole('button', { name: 'Needs scheduling', exact: true }).click()
  const wholeHouse = 'Full professional home inspection'
  await row(wholeHouse).click()
  assert.equal(await page.getByLabel('Repeat interval', { exact: true }).inputValue(), '')
  await page.getByLabel('Repeat interval', { exact: true }).fill('3')
  await page.getByLabel('Last done (optional)', { exact: false }).fill('2024-10-01')
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  await tab('Upcoming').click()
  assert.match(await row(wholeHouse).innerText(), /2027/)
  await tab('History').click()
  await row(wholeHouse).click()
  assert.equal(await page.getByRole('button', { name: 'Undo completion', exact: true }).count(), 0, 'Recorded last-done snapshots must not reopen beside the current item')
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await tab('Upcoming').click()

  for (const width of [320, 390, 1000, 1440]) {
    await page.setViewportSize({ width, height: 950 })
    await page.locator(width >= 900 ? '.house-desktop' : '.screen.house').waitFor()
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme })
      await noOverflow()
      if (width >= 900) assert.equal(await page.locator('.house-detail-panel').count(), 1)
      if (width === 390 || width === 1440) await page.screenshot({ path: `${output}/${width}-${theme}.png` })
    }
  }
  await page.locator('.house-detail-panel').getByRole('button', { name: 'Mark done', exact: true }).click()
  await tab('History').click()
  assert.equal(await page.locator('.house-row').count(), 3, 'Both phone and desktop completions plus recorded last done must remain in history; the undone completion must not')
  assert.deepEqual(errors, [])
  console.log('PASS: 27-row import, blank dates, setup, shared Today/Tasks details, completion/Undo, permanent history, archive/restore, DIY / Pro changes (history keeps its label, locked while archived, mixed labels as-is), multi-year scheduling; 320/390/1000/1440px and both themes; no browser errors.')
} finally {
  await browser.close()
}
