// Run against VITE_DEMO=1 npm run dev. Uses in-memory demo data; makes no backend writes.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'

const base = process.env.HOUSE_TEST_URL ?? 'http://127.0.0.1:5173/'
const output = process.env.HOUSE_TEST_OUTPUT ?? '.superpowers/sdd/2026-11-08-home-maintenance/browser'
await mkdir(output, { recursive: true })
const browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch({ headless: true })
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  timezoneId: 'America/New_York',
  colorScheme: 'light',
})
const page = await context.newPage()
const errors = []
page.on('pageerror', (error) => errors.push(error.message))
// The rail reads out what's waiting after the page's name ("Tasks, 2 late"), so match the name it starts with.
const nav = (name) =>
  page.getByRole('navigation', { name: 'Main', exact: true }).getByRole('button', { name: new RegExp(`^${name}\\b`) })
// On the phone House is reached through More (which stays selected); desktop has it in the sidebar.
const openHouse = async () => {
  if (page.viewportSize().width >= 900) return nav('House').click()
  await nav('More').click()
  await page.locator('.more-link').filter({ hasText: 'House' }).click()
  assert.equal(await nav('More').getAttribute('aria-current'), 'page', 'More stays selected on House')
}
const tab = (name) => page.getByRole('group', { name: 'Maintenance view' }).getByRole('button', { name, exact: true })
// Maintenance filters carry a live count ("Active 27"), so they're matched by their label alone.
const chip = (label) =>
  page
    .getByRole('group', { name: 'Maintenance filter' })
    .getByRole('button', { name: new RegExp(`^${label}\\s*\\d*$`) })
const row = (title) => page.locator('.house-row').filter({ has: page.getByText(title, { exact: true }) })
const expand = async (name) => {
  const summary = page.locator('.maintenance-section > summary').filter({ hasText: name })
  await summary.click()
}
const tagInput = () => page.getByRole('textbox', { name: /^Tags$/i })
const removeTag = (tag) => page.getByRole('button', { name: `Remove tag ${tag}`, exact: true })
const longTag = 'Outside'.repeat(7)
const checkColumns = async (width) => {
  const tables = page.locator('.house-agenda')
  assert.ok((await tables.count()) >= 2)
  for (const table of await tables.all()) {
    assert.deepEqual(await table.getByRole('columnheader').allTextContents(), [
      'Description',
      'Tags',
      'DIY/Pro',
      'Due date',
    ])
    const fits = await table.evaluate((el, desktop) => {
      const headers = [...el.querySelectorAll('[role=columnheader]')]
      return [...el.querySelectorAll('[role=cell]')].every((cell) => {
        if (cell.scrollWidth > cell.clientWidth + 1) return false
        const label = cell.querySelector('.house-cell-label')
        if (label && label.offsetHeight > parseFloat(getComputedStyle(label).fontSize) * 2) return false
        const header = headers.find((h) => h.dataset.column === cell.dataset.column)
        const a = header.getBoundingClientRect()
        const b = cell.getBoundingClientRect()
        // A four-column grid can fit inside the phone shell by wrapping titles a letter at a time.
        if (cell.dataset.column === 'description') {
          if (a.width < 140 || b.width < 140 || a.height > 2 * parseFloat(getComputedStyle(header).fontSize))
            return false
        }
        return (
          (!desktop && cell.dataset.column !== 'description') ||
          (Math.abs(a.left - b.left) < 1 && Math.abs(a.right - b.right) < 1)
        )
      })
    }, width >= 900)
    assert.ok(fits, `Readable descriptions, aligned columns and no clipped content at ${width}px`)
  }
}
const alarm = 'Test smoke and carbon monoxide alarms'
const chimney = 'Chimney check (if you have a fireplace)'
const dryer = 'Clean the dryer vent line all the way outside'
const booking = () => page.getByRole('region', { name: 'Booking', exact: true })
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date())
// Seasonal jobs first come due on the next April 1 / October 1 on or after today.
const nextAnchor = (monthDay) =>
  `${today.slice(5) <= monthDay ? today.slice(0, 4) : Number(today.slice(0, 4)) + 1}-${monthDay}`
// A row's date: "Dec 9", with the year only when it isn't this year's.
const rowDate = (iso) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' }),
  })
const plusDays = (days) => new Date(Date.parse(today + 'T12:00:00Z') + days * 86_400_000).toISOString().slice(0, 10)
const noOverflow = async () =>
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false)
// Desktop Tasks shows a row's buttons while the pointer is on the row.
const rowTool = async (name, title) => {
  await page.getByRole('button', { name: title }).first().hover()
  await page.getByRole('button', { name: `${name}: ${title}`, exact: true }).click()
}
const closeSheet = async () => page.getByRole('dialog', { name: 'Maintenance details' }).waitFor({ state: 'hidden' })
const factRow = (label) =>
  page.locator('.house-fact').filter({ has: page.locator('.house-fact-label').getByText(label, { exact: true }) })
// A field's name includes the text in it (the label wraps it), so match the label's start.
const fillFact = async (sheet, { label, value, area }) => {
  if (label !== undefined) await sheet.getByLabel(/^Label/).fill(label)
  if (value !== undefined) await sheet.getByLabel(/^Value/).fill(value)
  if (area !== undefined) await sheet.getByLabel(/^Area/).fill(area)
}
const usualVendor = () => page.getByLabel(/^Usual vendor/)
// Service details fields: on the completion form of an open job, or the editor on a completed entry.
const serviceWho = () => page.getByLabel(/^Who did it/)
const serviceCost = () => page.getByLabel(/^Cost/)
const serviceNotes = () => page.getByLabel(/^Visit notes/)
const vendorItem = (name) =>
  page.locator('.house-vendor').filter({ has: page.locator('strong').getByText(name, { exact: true }) })
const fillVendor = async (sheet, fields) => {
  for (const [label, value] of Object.entries(fields)) await sheet.getByLabel(new RegExp(`^${label}`)).fill(value)
}
// Adds a Vendor with a phone and email, checks the call and email links, then removes it (confirmed).
const addAndRemoveVendor = async (name, shot) => {
  await tab('Home').click()
  await page.getByRole('button', { name: 'Add vendor', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'New vendor' })
  await fillVendor(sheet, {
    Name: name,
    Phone: '555-010-2030 x4',
    Email: 'desk@gutters.example.com',
    'What they do': 'Gutter cleaning',
  })
  await sheet.getByRole('button', { name: 'Add vendor', exact: true }).click()
  await sheet.waitFor({ state: 'hidden' })
  assert.equal(
    await vendorItem(name)
      .getByRole('link', { name: /^Call / })
      .getAttribute('href'),
    'tel:5550102030,4',
  )
  assert.equal(
    await vendorItem(name)
      .getByRole('link', { name: /^Email / })
      .getAttribute('href'),
    'mailto:desk@gutters.example.com',
  )
  await noOverflow()
  if (shot) await page.screenshot({ path: shot, fullPage: true })
  await vendorItem(name).getByRole('button', { name, exact: true }).click()
  await page.getByRole('dialog', { name: 'Edit vendor' }).getByRole('button', { name: 'Remove', exact: true }).click()
  const confirm = page.getByRole('alertdialog', { name: 'Remove this vendor?' })
  await confirm.getByRole('button', { name: 'Remove', exact: true }).click()
  await confirm.waitFor({ state: 'hidden' })
  await vendorItem(name).waitFor({ state: 'detached' })
}
// Adds a Home fact with the area typed in the wrong case, checks it's filed under the Job area's spelling, then removes it (confirmed).
const addAndRemoveFact = async (label, shot) => {
  await tab('Home').click()
  await page.getByRole('button', { name: 'Add fact', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'New home fact' })
  await fillFact(sheet, { label, value: 'Ecobee3 lite', area: 'heating & COOLING' })
  await sheet.getByRole('button', { name: 'Add fact', exact: true }).click()
  await sheet.waitFor({ state: 'hidden' })
  await page
    .getByRole('region', { name: 'Heating & cooling', exact: true })
    .locator('.house-fact-label')
    .getByText(label, { exact: true })
    .waitFor()
  await noOverflow()
  if (shot) await page.screenshot({ path: shot })
  await factRow(label).click()
  await page
    .getByRole('dialog', { name: 'Edit home fact' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  const confirm = page.getByRole('alertdialog', { name: 'Remove this home fact?' })
  await confirm.getByRole('button', { name: 'Remove', exact: true }).click()
  await confirm.waitFor({ state: 'hidden' })
  await factRow(label).waitFor({ state: 'detached' })
}

try {
  await page.goto(base)
  await openHouse()
  await page.getByRole('button', { name: 'Import 27 maintenance items', exact: true }).click()
  await tab('Maintenance').waitFor()
  assert.deepEqual(await page.locator('.house-tabs button').allInnerTexts(), ['Home', 'Maintenance', 'History'])
  assert.equal(await tab('Maintenance').getAttribute('aria-pressed'), 'true')
  assert.equal(await chip('Active').getAttribute('aria-pressed'), 'true')
  assert.match(await chip('Active').innerText(), /27/)
  const later = page.getByRole('heading').getByRole('button', { name: /^Later/ })
  const openLater = async () => {
    if ((await later.getAttribute('aria-expanded')) === 'false') await later.click()
  }
  const undated = page.getByRole('heading').getByRole('button', { name: /^Needs dates/ })
  assert.equal(await undated.getAttribute('aria-expanded'), 'false')
  assert.match(await undated.innerText(), /17/)
  assert.equal(await page.locator('.maintenance-details, .house-home, .house-hero').count(), 0)
  assert.doesNotMatch(await page.locator('.house-feed').innerText(), /(?:Fall|Spring) upkeep|Schedule coverage/)
  assert.equal(await page.getByRole('button', { name: 'Schedule', exact: true }).count(), 0)
  assert.equal(await later.getAttribute('aria-expanded'), 'false')
  assert.equal(await page.locator('.house-month').count(), 0)
  const soon = page.locator('.house-group').filter({ has: page.getByRole('heading', { name: 'Next 14 days' }) })
  assert.equal(await soon.getByText(chimney, { exact: true }).count(), 1)
  const laterDates = ['04-01', '10-01']
    .map(nextAnchor)
    .filter((date) => date > plusDays(14))
    .sort()
  const monthName = (iso) =>
    new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })
  await later.click()
  assert.deepEqual(await page.locator('.house-month h3').allInnerTexts(), laterDates.map(monthName))
  assert.equal(await undated.getAttribute('aria-expanded'), 'false')
  const rows = await page.locator('.house-row').allInnerTexts()
  assert.equal(rows.length, 10, 'The 10 Spring and Fall jobs are scheduled on import')
  // The demo books one Fall job three days from now. The AC service keeps its Spring date.
  const unbooked = rows.filter((text) => !text.includes('Booked ·'))
  const anchorDate = (md) => (nextAnchor(md) === today ? 'Today' : rowDate(nextAnchor(md)))
  assert.equal(unbooked.filter((text) => text.includes(anchorDate('04-01'))).length, 5)
  assert.equal(unbooked.filter((text) => text.includes(anchorDate('10-01'))).length, 4)
  assert.match(await row(chimney).innerText(), /Booked · 9 AM/)
  assert.equal(await row(chimney).locator('a.house-call-btn').getAttribute('href'), 'tel:5557721200,3')
  assert.equal(
    await row(chimney).locator('a.house-call-btn').getAttribute('aria-label'),
    'Call Chimney Sweeps of Maine, (555) 772-1200 ext. 3',
  )
  assert.equal(await row(chimney).locator('button a').count(), 0, 'The Call link is never inside the row button')
  assert.match(await row('Air conditioning service').innerText(), /House agent booking/)
  assert.equal(
    await row('Air conditioning service').locator('.house-call-btn').count(),
    0,
    'No Call button while an agent is arranging it',
  )
  // Add multiple tags without submitting the schedule on Enter. Save includes a pending last tag.
  await row(chimney).getByRole('button').press('Enter')
  await expand('Schedule & job settings')
  await tagInput().fill('  Annual  check ')
  await tagInput().press('Enter')
  await tagInput().fill('annual check')
  await page.getByRole('button', { name: 'Add tag', exact: true }).click()
  assert.equal(await removeTag('Annual check').count(), 1)
  await tagInput().fill(longTag)
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  assert.deepEqual(await row(chimney).locator('.job-tags .tag').allTextContents(), ['Annual check', longTag])
  assert.match(await row(chimney).innerText(), /Booked · 9 AM/)
  await row(chimney).click()
  await expand('Schedule & job settings')
  await page.setViewportSize({ width: 320, height: 844 })
  assert.ok(
    await removeTag(longTag).evaluate(
      (el) => el.scrollWidth <= el.clientWidth && el.getBoundingClientRect().right <= innerWidth,
    ),
  )
  await removeTag(longTag).click()
  await page.setViewportSize({ width: 390, height: 844 })
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  assert.deepEqual(await row(chimney).locator('.job-tags .tag').allTextContents(), ['Annual check'])
  // Facts live in the sheet, keeping dates aligned on the list.
  await undated.click()
  assert.equal(await undated.getAttribute('aria-expanded'), 'true')
  const titles = await page.locator('.house-job strong').allInnerTexts()
  assert.equal(titles.length, 27)
  assert.equal(new Set(titles).size, 27, 'Every active job appears once')
  await row('Check the heating/cooling air filter').click()
  assert.match(await page.locator('.maintenance-home-facts').innerText(), /Furnace filter size\s+16×25×1/)
  await page.keyboard.press('Escape')
  await closeSheet()
  await undated.click()
  assert.equal(await page.locator('.house-job').count(), 10)

  assert.equal(await page.locator('.house-date[data-status=overdue]').count(), 0)
  const tops = await page
    .locator('.house-tabs button')
    .evaluateAll((items) => items.map((el) => el.getBoundingClientRect().top))
  assert.equal(new Set(tops).size, 1, 'Phone view tabs must fit on one row')
  await noOverflow()

  // Home view: the demo's facts grouped by area; adding, editing, refusing and removing facts; a Job's details list its area's facts.
  await tab('Home').click()
  assert.match(await factRow('Furnace filter size').innerText(), /Heating & cooling[\s\S]*16×25×1/)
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
  assert.match(await factRow('Thermostat').innerText(), /Heating & cooling[\s\S]*Ecobee3 lite/)
  await page.screenshot({ path: `${output}/phone-home.png` })
  await tab('Maintenance').click()
  await row('Furnace or heat pump service').click()
  assert.match(await page.locator('.maintenance-home-facts').innerText(), /Thermostat\s+Ecobee3 lite/)
  assert.match(await page.locator('.maintenance-home-facts').innerText(), /Furnace filter size\s+16×25×1/)
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await row('Look at the roof from the ground').click()
  assert.equal(await page.locator('.maintenance-home-facts').count(), 0, 'A job whose area has no facts lists none')
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await tab('Home').click()
  await factRow('Thermostat').click()
  await page
    .getByRole('dialog', { name: 'Edit home fact' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await page
    .getByRole('alertdialog', { name: 'Remove this home fact?' })
    .getByRole('button', { name: 'Cancel', exact: true })
    .click()
  assert.equal(await factRow('Thermostat').count(), 1, 'Cancelling the confirmation keeps the fact')
  await factRow('Thermostat').click()
  await page
    .getByRole('dialog', { name: 'Edit home fact' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await page
    .getByRole('alertdialog', { name: 'Remove this home fact?' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await factRow('Thermostat').waitFor({ state: 'detached' })

  // Vendors under the facts: the demo's list by name, tap to call or email, add / refuse / edit / remove (confirmed).
  assert.deepEqual(await page.locator('.house-vendor strong').allInnerTexts(), [
    'Chimney Sweeps of Maine',
    'Lawn Doctor',
    'Pine State Heating & Air',
  ])
  assert.equal(
    await vendorItem('Lawn Doctor')
      .getByRole('link', { name: /^Call / })
      .getAttribute('href'),
    'tel:5552014410',
  )
  assert.equal(
    await vendorItem('Lawn Doctor')
      .getByRole('link', { name: /^Email / })
      .getAttribute('href'),
    'mailto:service@lawndoctor.example.com',
  )
  assert.equal(
    await vendorItem('Chimney Sweeps of Maine')
      .getByRole('link', { name: /^Call / })
      .getAttribute('href'),
    'tel:5557721200,3',
  )
  assert.match(await vendorItem('Chimney Sweeps of Maine').innerText(), /Added by House agent/)
  await page.getByRole('button', { name: 'Add vendor', exact: true }).click()
  let vendorSheet = page.getByRole('dialog', { name: 'New vendor' })
  await fillVendor(vendorSheet, { Phone: '(555) 444-1212' })
  await vendorSheet.getByRole('button', { name: 'Add vendor', exact: true }).click()
  assert.equal(await vendorSheet.getByRole('alert').innerText(), 'Name is required')
  await fillVendor(vendorSheet, { Name: 'lawn DOCTOR' })
  assert.equal(await vendorSheet.getByRole('alert').innerText(), 'Lawn Doctor is already in your Vendors')
  await fillVendor(vendorSheet, { Name: 'Ace Gutters', Email: 'ace gutters.com' })
  assert.equal(await vendorSheet.getByRole('alert').innerText(), 'Email should look like name@example.com')
  await fillVendor(vendorSheet, { Email: 'hello@acegutters.example.com', 'What they do': 'Gutter cleaning' })
  await vendorSheet.getByRole('button', { name: 'Add vendor', exact: true }).click()
  await vendorSheet.waitFor({ state: 'hidden' })
  assert.equal(await page.locator('.house-vendor strong').first().innerText(), 'Ace Gutters')
  await vendorItem('Ace Gutters').getByRole('button', { name: 'Ace Gutters', exact: true }).click()
  vendorSheet = page.getByRole('dialog', { name: 'Edit vendor' })
  await fillVendor(vendorSheet, { Phone: '', Notes: 'Twice a year' })
  await vendorSheet.getByRole('button', { name: 'Save', exact: true }).click()
  await vendorSheet.waitFor({ state: 'hidden' })
  assert.equal(
    await vendorItem('Ace Gutters')
      .getByRole('link', { name: /^Call / })
      .count(),
    0,
    'A cleared phone number is gone',
  )
  assert.match(await vendorItem('Ace Gutters').innerText(), /Twice a year/)
  await page.screenshot({ path: `${output}/phone-vendors.png`, fullPage: true })

  // A job's usual vendor: picked in the job sheet, shown in its details with call and email, listed under the vendor.
  const gutters = 'Clean the gutters after the leaves fall'
  const furnace = 'Furnace or heat pump service'
  await tab('Maintenance').click()
  await row(gutters).click()
  await expand('Schedule & job settings')
  assert.equal(await usualVendor().inputValue(), '')
  assert.deepEqual(await usualVendor().locator('option').allInnerTexts(), [
    'None',
    'Ace Gutters',
    'Chimney Sweeps of Maine',
    'Lawn Doctor',
    'Pine State Heating & Air',
  ])
  await usualVendor().selectOption({ label: 'Ace Gutters' })
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  await row(furnace).click()
  await expand('Schedule & job settings')
  await usualVendor().selectOption({ label: 'Pine State Heating & Air' })
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  await row(furnace).click()
  await expand('Schedule & job settings')
  assert.match(await page.locator('.maintenance-vendor').innerText(), /Pine State Heating & Air/)
  assert.equal(
    await page
      .locator('.maintenance-vendor')
      .getByRole('link', { name: /^Call / })
      .getAttribute('href'),
    'tel:5553180099',
  )
  assert.equal(
    await page
      .locator('.maintenance-vendor')
      .getByRole('link', { name: /^Email / })
      .getAttribute('href'),
    'mailto:office@pinestatehvac.example.com',
  )
  assert.equal(await usualVendor().inputValue(), 'v2')
  await noOverflow()
  await page.screenshot({ path: `${output}/phone-usual-vendor.png`, fullPage: true })
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await tab('Home').click()
  assert.deepEqual(
    await page.getByRole('group', { name: 'Jobs that use Ace Gutters' }).getByRole('button').allInnerTexts(),
    [gutters],
  )
  assert.equal(
    await page.getByRole('group', { name: 'Jobs that use Lawn Doctor' }).count(),
    0,
    'A vendor no job uses lists none',
  )
  await page
    .getByRole('group', { name: 'Jobs that use Pine State Heating & Air' })
    .getByRole('button', { name: furnace })
    .click()
  assert.equal(
    await page.getByRole('dialog', { name: 'Maintenance details' }).locator('h2').first().innerText(),
    furnace,
  )
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await vendorItem('Ace Gutters').getByRole('button', { name: 'Ace Gutters', exact: true }).click()
  await page.getByRole('dialog', { name: 'Edit vendor' }).getByRole('button', { name: 'Remove', exact: true }).click()
  assert.match(
    await page.getByRole('alertdialog', { name: 'Remove this vendor?' }).innerText(),
    /1 job uses it and will have no usual vendor/,
  )
  await page
    .getByRole('alertdialog', { name: 'Remove this vendor?' })
    .getByRole('button', { name: 'Cancel', exact: true })
    .click()
  assert.equal(await vendorItem('Ace Gutters').count(), 1, 'Cancelling the confirmation keeps the vendor')
  await vendorItem('Ace Gutters').getByRole('button', { name: 'Ace Gutters', exact: true }).click()
  await page.getByRole('dialog', { name: 'Edit vendor' }).getByRole('button', { name: 'Remove', exact: true }).click()
  await page
    .getByRole('alertdialog', { name: 'Remove this vendor?' })
    .getByRole('button', { name: 'Remove', exact: true })
    .click()
  await vendorItem('Ace Gutters').waitFor({ state: 'detached' })
  await tab('Maintenance').click()
  await row(gutters).click()
  await expand('Schedule & job settings')
  assert.equal(
    await page.locator('.maintenance-vendor').count(),
    0,
    'A removed vendor leaves its jobs with no usual vendor',
  )
  assert.equal(await usualVendor().inputValue(), '')
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()

  // Clearing a seasonal job's due date brings it back to its anchor instead of Needs scheduling.
  // Pick a job on the Spring anchor without an agent booking.
  const seasonal = await page
    .locator('.house-row')
    .filter({ hasText: anchorDate('04-01') })
    .filter({ hasNotText: /booking|Booked/ })
    .first()
    .locator('strong')
    .innerText()
  await row(seasonal).click()
  await expand('Schedule & job settings')
  assert.equal(await page.getByLabel('Annual spring anchor', { exact: false }).inputValue(), nextAnchor('04-01'))
  await page.getByLabel('Next due', { exact: true }).fill('')
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  assert.match(await row(seasonal).innerText(), new RegExp(anchorDate('04-01')))

  await chip('Needs dates').click()
  assert.equal(await chip('Needs dates').getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.house-row').count(), 17)
  assert.equal(await page.locator('.house-group h2').first().innerText(), 'Needs dates')
  await row(alarm).click()
  await page.getByText('Reuse tags', { exact: true }).click()
  await page.getByRole('button', { name: 'Annual check', exact: true }).click()
  await tagInput().fill(longTag)
  await tagInput().press('Enter')
  await page.getByLabel('Next due', { exact: true }).fill(today)
  await usualVendor().selectOption({ label: 'Lawn Doctor' })
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  assert.equal(await row(alarm).count(), 0, 'Scheduling removes the job from Needs dates')
  assert.match(await chip('Needs dates').innerText(), /16/)
  await chip('Active').click()
  assert.equal(await row(alarm).count(), 1)
  assert.equal(await page.locator('.house-group h2').first().innerText(), 'Needs attention')
  assert.equal(await row(alarm).locator('.house-date').innerText(), 'Today')
  await page.screenshot({ path: `${output}/phone-due.png` })

  await nav('Today').click()
  await page.getByText(alarm, { exact: true }).waitFor()
  await nav('Tasks').click()
  await page.getByText(alarm, { exact: true }).click()
  await page.getByRole('dialog', { name: 'Maintenance details' }).waitFor()
  assert.match(await page.locator('.maintenance-instructions').first().innerText(), /Press the test button/)
  assert.equal(await page.locator('.maintenance-status').innerText(), 'Due today')
  await page.getByRole('button', { name: 'Close maintenance details' }).click()

  // Postpone: 1 week, 2 weeks and Pick a date move the due date later without recording it as done.
  await openHouse()
  await row(alarm).click()
  await page.getByRole('button', { name: 'Reschedule', exact: true }).click()
  const postpone = page.getByRole('group', { name: 'Postpone', exact: true })
  await postpone.getByRole('button', { name: '1 week', exact: true }).click()
  await page.getByText(/^Postponed to /).waitFor()
  assert.equal(await page.getByLabel('Next due', { exact: true }).inputValue(), plusDays(7))
  await postpone.getByRole('button', { name: '2 weeks', exact: true }).click()
  await page.waitForFunction(
    (due) => document.querySelector('.maintenance-details input[type=date]')?.value === due,
    plusDays(21),
  )
  await postpone.getByRole('button', { name: 'Pick a date', exact: true }).click()
  await postpone.getByLabel('New due date', { exact: true }).fill(plusDays(14))
  assert.match(await postpone.getByRole('alert').innerText(), /later than/)
  assert.equal(await postpone.getByRole('button', { name: 'Postpone', exact: true }).isDisabled(), true)
  await postpone.getByLabel('New due date', { exact: true }).fill(plusDays(25))
  await page.screenshot({ path: `${output}/phone-postpone.png` })
  await postpone.getByRole('button', { name: 'Postpone', exact: true }).click()
  await page.waitForFunction(
    (due) => document.querySelector('.maintenance-details input[type=date]')?.value === due,
    plusDays(25),
  )
  await expand('History & archive')
  await page.getByText('No completions recorded yet.', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  assert.equal(await row(alarm).count(), 0, 'A postponed job more than 14 days away leaves the visible list')
  await openLater()
  assert.equal(
    await page
      .locator('.house-month')
      .filter({ has: row(alarm) })
      .locator('h3')
      .innerText(),
    monthName(plusDays(25)),
  )
  assert.match(await row(alarm).innerText(), new RegExp(rowDate(plusDays(25))))
  await tab('History').click()
  assert.equal(await page.locator('.house-row').count(), 0, 'A postponed job is not added to service history')
  await tab('Maintenance').click()
  await nav('Today').click()
  await page.locator('.screen').first().waitFor()
  assert.equal(await page.getByText(alarm, { exact: true }).count(), 0, 'A postponed job leaves today')
  await nav('Tasks').click()
  await page.getByText(alarm, { exact: true }).waitFor()
  await page.getByText(alarm, { exact: true }).click()
  assert.equal(await page.getByLabel('Next due', { exact: true }).inputValue(), plusDays(25))
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await openHouse()
  await chip('Needs dates').click()
  await row('Check fire extinguisher gauges').click()
  assert.equal(
    await page.getByRole('group', { name: 'Postpone', exact: true }).count(),
    0,
    'Postpone is offered only on a dated occurrence',
  )
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await chip('Active').click()

  // Booking: a DIY job marked To book with a vendor, then Booked (date and time become its due date and time), shown
  // on its row and in Tasks; a past date is refused; Postpone warns first and clears it; Clear booking keeps the date.
  await openHouse()
  await chip('Needs dates').click()
  await row(dryer).click()
  await expand('Booking & waiting')
  await booking().getByRole('button', { name: 'Book a pro', exact: true }).click()
  await booking()
    .getByLabel(/^Vendor/)
    .selectOption({ label: 'Lawn Doctor' })
  await booking().getByRole('group', { name: 'Booker' }).getByRole('button', { name: 'Agent', exact: true }).click()
  await booking().getByRole('button', { name: 'Mark to book', exact: true }).click()
  await page.getByText('Marked to book.', { exact: true }).waitFor()
  assert.match(await booking().innerText(), /Status\s+To book[\s\S]*Vendor\s+Lawn Doctor[\s\S]*Booker\s+Agent/)
  assert.match(await page.locator('.maintenance-tags').innerText(), /To book/)
  await booking().getByRole('button', { name: 'Mark booked', exact: true }).click()
  assert.equal(
    await booking()
      .getByLabel(/^Vendor/)
      .inputValue(),
    'v1',
    'Mark booked keeps the To book vendor',
  )
  await booking()
    .getByLabel(/^Appointment date/)
    .fill(plusDays(-1))
  await booking().getByLabel(/^Time/).fill('09:30')
  assert.match(await booking().getByRole('alert').innerText(), /past/)
  await booking()
    .getByLabel(/^Appointment date/)
    .fill(plusDays(1))
  await booking().getByRole('button', { name: 'Save appointment', exact: true }).click()
  await page.getByText(/^Booked for /).waitFor()
  assert.equal(await page.getByLabel('Next due', { exact: true }).inputValue(), plusDays(1))
  assert.match(await booking().innerText(), /Status\s+Booked[\s\S]*Appointment\s+.*9:30 AM/)
  await noOverflow()
  await page.screenshot({ path: `${output}/phone-booked.png`, fullPage: true })
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await chip('Active').click()
  assert.match(await row(dryer).innerText(), /Booked · 9:30 AM/)
  await page.screenshot({ path: `${output}/phone-booked-rows.png` })
  await nav('Tasks').click()
  assert.match(await page.locator('.task-row').filter({ hasText: dryer }).innerText(), /9:30 AM/)
  await openHouse()
  await row(chimney).click()
  await expand('Booking & waiting')
  await expand('Service details')
  await expand('Schedule & job settings')
  assert.equal(await serviceWho().inputValue(), 'vendor:v3', 'Completing a Booked job defaults to the booked vendor')
  // Pick a date on a Booked job: the picker stays open (with the picked date) until the question is answered.
  const postponeGroup = page.getByRole('group', { name: 'Postpone', exact: true })
  await postponeGroup.getByRole('button', { name: 'Pick a date', exact: true }).click()
  await postponeGroup.getByLabel('New due date', { exact: true }).fill(plusDays(20))
  await postponeGroup.getByRole('button', { name: 'Postpone', exact: true }).click()
  let confirmBooking = page.getByRole('alertdialog', { name: 'Clear the booking?' })
  await confirmBooking.waitFor()
  assert.equal(
    await postponeGroup.getByLabel('New due date', { exact: true }).inputValue(),
    plusDays(20),
    'The date picker waits for the booking question',
  )
  await confirmBooking.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.equal(
    await postponeGroup.getByLabel('New due date', { exact: true }).inputValue(),
    plusDays(20),
    'Cancel keeps the picked date',
  )
  await postponeGroup.getByRole('button', { name: 'Pick a date', exact: true }).click()
  await page
    .getByRole('group', { name: 'Postpone', exact: true })
    .getByRole('button', { name: '1 week', exact: true })
    .click()
  assert.match(await confirmBooking.innerText(), /is booked for .* with Chimney Sweeps of Maine/)
  await confirmBooking.getByRole('button', { name: 'Cancel', exact: true }).click()
  assert.match(await booking().innerText(), /Status\s+Booked/, 'Cancelling keeps the booking')
  await page
    .getByRole('group', { name: 'Postpone', exact: true })
    .getByRole('button', { name: '1 week', exact: true })
    .click()
  await confirmBooking.getByRole('button', { name: 'Postpone', exact: true }).click()
  await page.getByText(/^Postponed to /).waitFor()
  assert.equal(await page.getByLabel('Next due', { exact: true }).inputValue(), plusDays(10))
  assert.match(await booking().innerText(), /Getting someone in\?/, 'Postponing a Booked job clears the booking')
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await openLater()
  await row('Air conditioning service').click()
  await expand('Booking & waiting')
  await booking().getByRole('button', { name: 'Clear booking', exact: true }).click()
  await page.getByText('Booking cleared.', { exact: true }).waitFor()
  assert.equal(
    await page.getByLabel('Next due', { exact: true }).inputValue(),
    nextAnchor('04-01'),
    'Clearing a booking keeps the date',
  )
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()

  // Waiting on someone: the shared waiting fields put the (postponed, unbooked) chimney check in waiting; its row and
  // details say who and for how long; it leaves Tasks' Upcoming for the Waiting tab and stays in House; marking it
  // Booked ends the waiting.
  const waitingRegion = () => page.getByRole('region', { name: 'Waiting on', exact: true })
  await row(chimney).click()
  await expand('Booking & waiting')
  await waitingRegion().getByRole('button', { name: 'Waiting on someone', exact: true }).click()
  await waitingRegion()
    .getByLabel(/^Waiting on/)
    .fill('Chimney Sweeps of Maine')
  await waitingRegion().getByLabel('Follow up', { exact: true }).fill(plusDays(2))
  await waitingRegion().getByRole('button', { name: 'Move to Waiting', exact: true }).click()
  await page.getByText('Moved to Waiting.', { exact: true }).waitFor()
  assert.match(await page.locator('.maintenance-tags').innerText(), /Waiting on Chimney Sweeps of Maine · since today/)
  assert.match(await waitingRegion().innerText(), /Waiting on Chimney Sweeps of Maine · since today\s+Follow up/)
  await noOverflow()
  await page.screenshot({ path: `${output}/phone-waiting.png`, fullPage: true })
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  assert.match(await row(chimney).innerText(), /Waiting on Chimney Sweeps of Maine · since today[\s\S]*Follow up /)
  assert.equal(await row(chimney).locator('.house-date').innerText(), rowDate(plusDays(10)))
  await nav('Tasks').click()
  assert.equal(await page.locator('.task-row').filter({ hasText: chimney }).count(), 0, 'A waiting job leaves Upcoming')
  await page
    .getByRole('group', { name: 'Filter' })
    .getByRole('button', { name: /^Waiting/ })
    .click()
  assert.match(
    await page.locator('.task-row').filter({ hasText: chimney }).innerText(),
    /Waiting on Chimney Sweeps of Maine/,
  )
  await page.locator('.task-row').filter({ hasText: chimney }).click()
  await booking().getByRole('button', { name: 'Mark booked', exact: true }).click()
  await booking()
    .getByLabel(/^Appointment date/)
    .fill(plusDays(3))
  await booking().getByLabel(/^Time/).fill('10:00')
  await booking().getByRole('button', { name: 'Save appointment', exact: true }).click()
  await page.getByText(/^Booked for /).waitFor()
  assert.match(await waitingRegion().innerText(), /Booked, so it isn’t waiting/, 'Marking it Booked ends the waiting')
  assert.doesNotMatch(await page.locator('.maintenance-tags').innerText(), /Waiting/)
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  assert.equal(await page.locator('.task-row').filter({ hasText: chimney }).count(), 0, 'No longer on the Waiting tab')
  await page
    .getByRole('group', { name: 'Filter' })
    .getByRole('button', { name: /^Upcoming\b/ })
    .click()
  assert.match(await page.locator('.task-row').filter({ hasText: chimney }).innerText(), /· 10 AM/)

  await openHouse()
  await openLater()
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
  assert.match(await row(alarm).innerText(), /DIY · You/, 'A DIY job done from its sheet defaults to you')

  // Service details on a history entry: added later, refused when the cost breaks the rules, shown in History and the job's details.
  await row(alarm).click()
  assert.equal(await serviceWho().inputValue(), '')
  await serviceWho().selectOption({ label: 'Lawn Doctor' })
  await serviceCost().fill('-5')
  assert.equal(
    await page.getByRole('form', { name: 'Service details' }).getByRole('alert').innerText(),
    'The cost can’t be negative.',
  )
  assert.equal(await page.getByRole('button', { name: 'Save service details', exact: true }).isDisabled(), true)
  await serviceCost().fill('12.345')
  assert.match(
    await page.getByRole('form', { name: 'Service details' }).getByRole('alert').innerText(),
    /two decimal places/,
  )
  await serviceCost().fill('2,000,000')
  assert.match(
    await page.getByRole('form', { name: 'Service details' }).getByRole('alert').innerText(),
    /at most \$1,000,000/,
  )
  await serviceCost().fill('$85.50')
  await serviceNotes().fill('Replaced both batteries.')
  await page.getByRole('button', { name: 'Save service details', exact: true }).click()
  await page.getByText('Service details saved.', { exact: true }).waitFor()
  assert.match(
    await page.locator('.maintenance-facts').first().innerText(),
    /Done by\s+Lawn Doctor[\s\S]*Cost\s+\$85\.50/,
  )
  await expand('History & archive')
  assert.match(await page.locator('.maintenance-history-small').innerText(), /Lawn Doctor · \$85\.50/)
  await noOverflow()
  await page.screenshot({ path: `${output}/phone-service-details.png`, fullPage: true })
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  assert.match(await row(alarm).innerText(), /Lawn Doctor · \$85\.50/)
  await page.emulateMedia({ colorScheme: 'dark' })
  await row(alarm).click()
  assert.equal(await serviceNotes().inputValue(), 'Replaced both batteries.')
  await page.screenshot({ path: `${output}/phone-service-details-dark.png`, fullPage: true })
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await page.emulateMedia({ colorScheme: 'light' })

  // A Pro job's completion defaults who did it to its usual vendor; a typed name records a one-off hire.
  await tab('Maintenance').click()
  await row(furnace).click()
  await expand('Schedule & job settings')
  await tagInput().fill('Heating') // Mark done should include this even without pressing Add tag.
  await expand('Service details')
  assert.equal(await serviceWho().inputValue(), 'vendor:v2', 'A Pro job defaults to its usual vendor')
  await serviceWho().selectOption({ label: 'Someone else…' })
  await page.getByLabel(/^Name/).fill('Joe from next door')
  await serviceCost().fill('40')
  await page.getByRole('button', { name: 'Mark done', exact: true }).click()
  await closeSheet()
  await tab('History').click()
  assert.match(await row(furnace).innerText(), /Joe from next door · \$40\.00/)
  assert.equal(await page.locator('.house-row').count(), 2)
  await row(furnace).click()
  const savedTags = page.getByRole('group', { name: 'Saved tags' })
  assert.equal(await savedTags.innerText(), 'Heating')
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  assert.equal(await savedTags.innerText(), 'Heating')
  await expand('Service details')
  assert.equal(await serviceCost().inputValue(), '', 'The next occurrence starts with no service details')
  assert.equal(await serviceWho().inputValue(), 'vendor:v2')
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  const whoChoice = (name) => page.getByRole('group', { name: 'DIY or Pro' }).getByRole('button', { name, exact: true })
  await row(alarm).click()
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  await expand('Schedule & job settings')
  assert.equal(await whoChoice('DIY').getAttribute('aria-pressed'), 'true')
  assert.match(
    await page.locator('.maintenance-vendor').innerText(),
    /Lawn Doctor/,
    'The next occurrence keeps the usual vendor',
  )
  assert.equal(await removeTag('Annual check').count(), 1, 'The next occurrence keeps tags')
  await removeTag('Annual check').click()
  await whoChoice('Pro').click()
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  assert.match(await row(alarm).innerText(), /· DIY/, 'A completion keeps the label it had')
  await row(alarm).click()
  assert.deepEqual(await page.getByRole('group', { name: 'Saved tags' }).locator('.tag').allTextContents(), [
    'Annual check',
    longTag,
  ])
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  await expand('Schedule & job settings')
  assert.equal(await removeTag('Annual check').count(), 0)
  assert.equal(await removeTag(longTag).count(), 1)
  assert.equal(await whoChoice('Pro').getAttribute('aria-pressed'), 'true')
  await expand('History & archive')
  await page.getByRole('button', { name: 'Archive item', exact: true }).click()
  await closeSheet()
  await tab('Maintenance').click()
  await chip('Archived').click()
  await row(alarm).click()
  await expand('Schedule & job settings')
  assert.equal(await whoChoice('DIY').isDisabled(), true, "An archived job's label is locked until it is restored")
  assert.equal(await usualVendor().isDisabled(), true, "An archived job's usual vendor is locked until it is restored")
  assert.match(await page.locator('.maintenance-vendor').innerText(), /Lawn Doctor/)
  await expand('History & archive')
  await page.getByRole('button', { name: 'Restore item', exact: true }).click()
  await closeSheet()
  await chip('Active').click()
  assert.equal(await row(alarm).count(), 1, 'Restoring returns the job to Active')
  await undated.click()
  const heater = 'Flush the water heater and test its pressure-relief valve'
  assert.match(await row(heater).innerText(), /DIY or Pro/, 'Mixed imported labels show as they are')
  await row(heater).click()
  assert.equal(await page.locator('.maintenance-who [aria-pressed=true]').count(), 0)
  await page.getByText('Imported as “DIY or Pro”', { exact: false }).waitFor()
  await page.screenshot({ path: `${output}/phone-who-mixed.png` })
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await undated.click()
  await chip('Needs dates').click()
  const wholeHouse = 'Full professional home inspection'
  await row(wholeHouse).click()
  assert.equal(await page.getByLabel('Repeat interval', { exact: true }).inputValue(), '')
  assert.equal(await page.locator('.maintenance-status').innerText(), 'Needs scheduling')
  await page.getByLabel('Repeat interval', { exact: true }).fill('3')
  await page.getByLabel('Last done (optional)', { exact: false }).fill('2024-10-01')
  await page.getByRole('button', { name: 'Save schedule', exact: true }).click()
  await closeSheet()
  await chip('Active').click()
  assert.match(await row(wholeHouse).innerText(), /2027/)
  await row(wholeHouse).click()
  assert.match(await page.locator('.maintenance-status').innerText(), /^Later · in \d+ days$/)
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await closeSheet()
  await tab('History').click()
  await row(wholeHouse).click()
  assert.equal(
    await page.getByRole('button', { name: 'Undo completion', exact: true }).count(),
    0,
    'Recorded last-done snapshots must not reopen beside the current item',
  )
  await page.getByRole('button', { name: 'Current item', exact: true }).click()
  await page.getByRole('button', { name: 'Close maintenance details' }).click()
  await tab('Maintenance').click()

  for (const width of [320, 390, 768, 899, 900, 1000, 1440]) {
    await page.setViewportSize({ width, height: 950 })
    await page.locator(width >= 900 ? '.house-desktop' : '.screen.house').waitFor()
    for (const theme of ['light', 'dark']) {
      await page.emulateMedia({ colorScheme: theme })
      assert.equal(await tab('Maintenance').getAttribute('aria-pressed'), 'true')
      assert.equal(await chip('Active').getAttribute('aria-pressed'), 'true')
      await openLater()
      await undated.click()
      assert.equal(await page.locator('.house-job').count(), 27)
      assert.equal(await row(alarm).locator('.job-tags').innerText(), longTag)
      await checkColumns(width)
      await undated.click()
      await later.click()
      assert.equal(await page.locator('.house-month').count(), 0)
      await noOverflow()
      assert.equal(await page.locator('.house-drawer').count(), 0, 'No automatic selection')
      if (width === 1440) {
        // The desktop panel opens a history entry with its service details, in both themes.
        await tab('History').click()
        await row(alarm).click()
        await page
          .locator('.maintenance-sheet')
          .evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished)))
        const drawer = await page.locator('.maintenance-sheet').boundingBox()
        assert.equal(Math.round(drawer.x + drawer.width), width)
        assert.equal(await page.locator('.maintenance-sheet').getByLabel(/^Cost/).inputValue(), '85.50')
        await noOverflow()
        await page.screenshot({ path: `${output}/${width}-${theme}-service.png` })
        await page.locator('.maintenance-sheet').getByRole('button', { name: 'Current item', exact: true }).click()
        await page.getByRole('button', { name: 'Close maintenance details' }).click()
        await tab('Maintenance').click()
      }
      if (width === 1440 && theme === 'light') {
        // Desktop Tasks: the Later button on a Booked House job asks before clearing the booking.
        await nav('Tasks').click()
        await rowTool('Move to the next day', dryer)
        const confirmMove = page.getByRole('alertdialog', { name: 'Clear the booking?' })
        assert.match(await confirmMove.innerText(), /is booked for .* with Lawn Doctor/)
        await page.screenshot({ path: `${output}/${width}-later-booked.png` })
        await confirmMove.getByRole('button', { name: 'Cancel', exact: true }).click()
        // Desktop Tasks: a Booked Job's row has no stopwatch; a Job that isn't Booked still moves to Waiting (through
        // the House waiting action) and back to open.
        const roof = 'Look at the roof from the ground'
        assert.equal(
          await page.getByRole('button', { name: `Move to Waiting: ${dryer}` }).count(),
          0,
          'No stopwatch on a Booked Job',
        )
        assert.equal(
          await page.getByRole('button', { name: `Waiting details: ${dryer}` }).count(),
          0,
          'No stopwatch on a Booked Job',
        )
        await rowTool('Move to Waiting', roof)
        const waitSheet = page.getByRole('dialog', { name: `Waiting: ${roof}` })
        await waitSheet.getByLabel(/^Waiting on/).fill('Roofer')
        await waitSheet.getByRole('button', { name: 'Move to Waiting', exact: true }).click()
        await waitSheet.waitFor({ state: 'hidden' })
        await page
          .getByRole('group', { name: 'Filter' })
          .getByRole('button', { name: /^Waiting/ })
          .click()
        await page.getByRole('button', { name: `Waiting details: ${roof}` }).waitFor()
        await nav('House').click()
        await openLater()
        assert.match(await row(roof).innerText(), /Waiting on Roofer · since today/, 'The Job is waiting')
        await nav('Tasks').click()
        await page
          .getByRole('group', { name: 'Filter' })
          .getByRole('button', { name: /^Waiting/ })
          .click()
        await rowTool('Waiting details', roof)
        await page
          .getByRole('dialog', { name: `Waiting: ${roof}` })
          .getByRole('button', { name: 'Back to open', exact: true })
          .click()
        await page.getByRole('button', { name: `Waiting details: ${roof}` }).waitFor({ state: 'detached' })
        await page
          .getByRole('group', { name: 'Filter' })
          .getByRole('button', { name: /^Upcoming\b/ })
          .click()
        await nav('House').click()
        await openLater()
        assert.doesNotMatch(await row(roof).innerText(), /Waiting/, 'Back to open')
        assert.match(await row(dryer).innerText(), /Booked · /, 'Cancelling keeps the booking')
      }
      if (width === 390 || width === 1440) {
        await page.screenshot({ path: `${output}/${width}-${theme}.png` })
        await addAndRemoveFact(`Thermostat ${width} ${theme}`, `${output}/${width}-${theme}-home.png`)
        await addAndRemoveVendor(`Gutter Pros ${width} ${theme}`, `${output}/${width}-${theme}-vendors.png`)
        await tab('Maintenance').click()
      }
    }
  }
  await openLater()
  await row(alarm).click()
  await page.locator('.maintenance-sheet').getByRole('button', { name: 'Mark done', exact: true }).click()
  await tab('History').click()
  assert.equal(
    await page.locator('.house-row').count(),
    4,
    'The phone and desktop completions plus recorded last done must remain in history; the undone completion must not',
  )

  // A booked push tapped while the app is open: the service worker posts its URL, and House opens on that Job.
  const tapPush = (url) =>
    page.evaluate(
      (targetUrl) =>
        navigator.serviceWorker.dispatchEvent(new MessageEvent('message', { data: { type: 'open', url: targetUrl } })),
      url,
    )
  const chimneyId = 'home-maintenance-v1-row-18'
  await nav('Today').click()
  await tapPush(`/?house=${chimneyId}`)
  await page.locator('.maintenance-sheet').getByText(chimney, { exact: true }).first().waitFor()
  await page.screenshot({ path: `${output}/1440-push-open.png` })
  await page.keyboard.press('Escape')
  await nav('Today').click()
  await page.setViewportSize({ width: 390, height: 844 })
  await nav('Today').click()
  await tapPush(`/?house=${chimneyId}`)
  const pushed = page.getByRole('dialog', { name: 'Maintenance details' })
  await pushed.getByText(chimney, { exact: true }).first().waitFor()
  assert.match(await pushed.innerText(), /Booked · /)
  await page.screenshot({ path: `${output}/390-push-open.png` })
  // Opened from a push, House sits under More, and Back to More returns to the hub.
  assert.equal(await nav('More').getAttribute('aria-current'), 'page', 'More stays selected on a pushed House')
  await page.keyboard.press('Escape')
  await pushed.waitFor({ state: 'hidden' })
  await page.getByRole('button', { name: 'Back to More', exact: true }).click()
  await page.locator('.more-link').filter({ hasText: 'House' }).waitFor()

  // Cold launch from the push: House opens, and the Job's details once its list has loaded (here, after the demo import).
  const cold = await context.newPage()
  cold.on('pageerror', (error) => errors.push(error.message))
  await cold.goto(`${base}?house=${chimneyId}`)
  await cold.getByRole('button', { name: 'Import 27 maintenance items' }).click()
  const coldSheet = cold.getByRole('dialog', { name: 'Maintenance details' })
  await coldSheet.getByText(chimney, { exact: true }).first().waitFor()
  assert.equal(
    new URL(cold.url()).search,
    '',
    'The push target is dropped from the address so a reload doesn’t reopen it',
  )
  await cold.waitForTimeout(500)
  await cold.screenshot({ path: `${output}/390-push-cold.png` })
  await cold.close()
  assert.deepEqual(errors, [])
  console.log(
    'PASS: agenda column alignment, tag editing, reuse and recurrence, 27-row import, seasonal default anchors (10 scheduled, 17 to set up), cleared seasonal due back on its anchor, setup, Home facts (add, edit, refuse, area spelling, remove with confirmation, job details), Vendors (list, call and email links, add, refuse, edit, clear a field, remove with confirmation), job rows (booking, date, DIY / Pro, Home facts in details, a Call link beside the row button but not while an agent arranges it), booking (demo To book and Booked jobs, no desktop stopwatch on a Booked job while a job not Booked still moves to Waiting from its desktop row, To book then Booked with refusals, row and details, on Tasks with its time, booked-vendor default, Postpone and the Later button ask first, Pick a date waits for the answer, Postpone clears it, Clear booking keeps the date), waiting on someone (fields, row and details, off Upcoming onto the Waiting tab, still in House, Booked ends it), usual vendor (pick, details with call and email, listed under the vendor, kept by the next occurrence, locked while archived, cleared with the vendor), shared Today/Tasks details, Postpone (1 week, 2 weeks, picked date, not in history, off Today, on Tasks), completion/Undo, Service details (DIY and Pro defaults, a typed name, edited on a history entry with cost refusals, shown in History and the details, not carried on; desktop panel in both themes), permanent history, archive/restore, DIY / Pro changes (history keeps its label, locked while archived, mixed labels as-is), multi-year scheduling, status in the details, a booked push opening the Job (app open on desktop and phone, cold launch); 320/390/768/899/900/1000/1440px and both themes; no browser errors.',
  )
} finally {
  await browser.close()
}
