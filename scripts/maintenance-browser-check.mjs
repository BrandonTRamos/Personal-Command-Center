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
// On the phone House sits under More; on desktop it's in the sidebar.
const openHouse = async () => {
  await nav('More').click()
  await page.getByRole('navigation', { name: 'More', exact: true }).getByRole('button').filter({ hasText: 'House' }).click()
}
const tab = name => page.getByRole('group', { name: 'Maintenance view' }).getByRole('button', { name, exact: true })
const row = title => page.locator('.house-row').filter({ has: page.getByText(title, { exact: true }) })
const alarm = 'Test smoke and carbon monoxide alarms'
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
const noOverflow = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
const closeSheet = async () => page.getByRole('dialog', { name: 'Maintenance details' }).waitFor({ state: 'hidden' })
const factRow = label => page.locator('.house-fact').filter({ has: page.locator('.house-fact-label').getByText(label, { exact: true }) })
// A field's name includes the text in it (the label wraps it), so match the label's start.
const fillFact = async (sheet, { label, value, area }) => {
  if (label !== undefined) await sheet.getByLabel(/^Label/).fill(label)
  if (value !== undefined) await sheet.getByLabel(/^Value/).fill(value)
  if (area !== undefined) await sheet.getByLabel(/^Area/).fill(area)
}
// Adds a Home fact with the area typed in the wrong case, checks it's filed under the Job area's spelling, then removes it (confirmed).
const addAndRemoveFact = async (label, shot) => {
  await tab('Home').click()
  await page.getByRole('button', { name: 'Add fact', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'New home fact' })
  await fillFact(sheet, { label, value: 'Ecobee3 lite', area: 'heating & COOLING' })
  await sheet.getByRole('button', { name: 'Add fact', exact: true }).click()
  await sheet.waitFor({ state: 'hidden' })
  await page.getByRole('region', { name: 'Heating & cooling', exact: true }).locator('.house-fact-label').getByText(label, { exact: true }).waitFor()
  await noOverflow()
  if (shot) await page.screenshot({ path: shot })
  await factRow(label).click()
  await page.getByRole('dialog', { name: 'Edit home fact' }).getByRole('button', { name: 'Remove', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Remove this home fact?' })
  await confirm.getByRole('button', { name: 'Remove', exact: true }).click()
  await confirm.waitFor({ state: 'hidden' })
  await factRow(label).waitFor({ state: 'detached' })
}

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

  // Home view: the demo's facts grouped by area; adding, editing, refusing and removing facts; a Job's details list its area's facts.
  await tab('Home').click()
  assert.match(await page.getByRole('region', { name: 'Heating & cooling', exact: true }).innerText(), /Furnace filter size\s+16×25×1/)
  assert.match(await factRow('Furnace model').innerText(), /Added by House agent/)
  await page.getByRole('button', { name: 'Add fact', exact: true }).click()
  let factSheet = page.getByRole('dialog', { name: 'New home fact' })
  await fillFact(factSheet, { label: 'Thermostat', area: 'Heating & cooling' })
  await factSheet.getByRole('button', { name: 'Add fact', exact: true }).click()
  assert.equal(await factSheet.getByRole('alert').innerText(), 'Value is required')
  await fillFact(factSheet, { label: 'furnace FILTER size', value: '20×25×1' })
  assert.equal(await factSheet.getByRole('alert').innerText(), 'Heating & cooling already has “Furnace filter size”')
  await fillFact(factSheet, { label: 'Thermostat', value: 'Nest', area: 'heating & cooling' })
  await factSheet.getByRole('button', { name: 'Add fact', exact: true }).click()
  await factSheet.waitFor({ state: 'hidden' })
  await factRow('Thermostat').click()
  factSheet = page.getByRole('dialog', { name: 'Edit home fact' })
  await fillFact(factSheet, { value: 'Ecobee3 lite' })
  await factSheet.getByRole('button', { name: 'Save', exact: true }).click()
  await factSheet.waitFor({ state: 'hidden' })
  assert.match(await page.getByRole('region', { name: 'Heating & cooling', exact: true }).innerText(), /Thermostat\s+Ecobee3 lite/)
  await page.screenshot({ path: `${output}/phone-home.png` })
  await tab('Checklist').click()
  await row('Furnace or heat pump service').click()
  assert.match(await page.locator('.maintenance-home-facts').innerText(), /Thermostat\s+Ecobee3 lite/)
  assert.match(await page.locator('.maintenance-home-facts').innerText(), /Furnace filter size\s+16×25×1/)
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await row('Look at the roof from the ground').click()
  assert.equal(await page.locator('.maintenance-home-facts').count(), 0, 'A job whose area has no facts lists none')
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await tab('Home').click()
  await factRow('Thermostat').click()
  await page.getByRole('dialog', { name: 'Edit home fact' }).getByRole('button', { name: 'Remove', exact: true }).click()
  await page.getByRole('alertdialog', { name: 'Remove this home fact?' }).getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(await factRow('Thermostat').count(), 1, 'Cancelling the confirmation keeps the fact')
  await factRow('Thermostat').click()
  await page.getByRole('dialog', { name: 'Edit home fact' }).getByRole('button', { name: 'Remove', exact: true }).click()
  await page.getByRole('alertdialog', { name: 'Remove this home fact?' }).getByRole('button', { name: 'Remove', exact: true }).click()
  await factRow('Thermostat').waitFor({ state: 'detached' })
  await tab('Upcoming').click()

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
  await row(alarm).click()
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  await page.getByRole('button', { name: 'Archive item', exact: true }).click()
  await closeSheet()
  await tab('Checklist').click()
  await page.getByRole('button', { name: 'Archived', exact: true }).click()
  await row(alarm).click()
  await page.getByRole('button', { name: 'Restore item', exact: true }).click()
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
      if (width === 390 || width === 1440) {
        await page.screenshot({ path: `${output}/${width}-${theme}.png` })
        await addAndRemoveFact(`Thermostat ${width} ${theme}`, `${output}/${width}-${theme}-home.png`)
        await tab('Upcoming').click()
      }
    }
  }
  await page.locator('.house-detail-panel').getByRole('button', { name: 'Mark done', exact: true }).click()
  await tab('History').click()
  assert.equal(await page.locator('.house-row').count(), 3, 'Both phone and desktop completions plus recorded last done must remain in history; the undone completion must not')
  assert.deepEqual(errors, [])
  console.log('PASS: 27-row import, blank dates, setup, Home facts (add, edit, refuse, area spelling, remove with confirmation, job details), shared Today/Tasks details, completion/Undo, permanent history, archive/restore, multi-year scheduling; 320/390/1000/1440px and both themes; no browser errors.')
} finally {
  await browser.close()
}
