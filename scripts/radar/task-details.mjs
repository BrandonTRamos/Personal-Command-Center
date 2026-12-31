// Desktop Tasks: quiet rows, row actions, Move to today, and the details beside the list (or as a sheet when narrow).
// Runs in Light and Dark at 1000 and 1440px. Screenshots go to RADAR_OUTPUT or .superpowers/task-details.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const engine = process.env.BROWSER || 'chromium'
const out = process.env.RADAR_OUTPUT || '.superpowers/task-details'
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' })
const visible = (locator) => locator.waitFor({ state: 'visible' })
const gone = (locator) => locator.waitFor({ state: 'hidden' })
const field = (root, name) =>
  name === 'Notes' ? root.getByRole('textbox', { name, exact: true }) : root.getByLabel(name, { exact: true })
const heading = (page, name) => page.getByRole('heading', { name, exact: true })
const list = (page) => page.getByRole('region', { name: 'Task list' })
const panel = (page) => page.getByRole('region', { name: 'Task details' })
const sheet = (page) => page.getByRole('dialog', { name: 'Task details' })
const open = (page, title) => button(list(page), new RegExp('^' + title))
const row = (page, title) =>
  list(page)
    .locator('.tb-row')
    .filter({ has: button(page, new RegExp('^' + title)) })
const focused = (locator) => locator.evaluate((el) => el === document.activeElement)
const opacity = (page, title) =>
  row(page, title)
    .locator('.row-actions')
    .evaluate((el) => getComputedStyle(el).opacity)
const tab = (page, name) => button(page.getByRole('navigation', { name: 'Main' }), new RegExp('^' + name)).click()

async function fits(page, name) {
  assert.ok(
    await page.getByRole('main').evaluate((el) => {
      const side = document.querySelector('.sheet-panel .sheet, .sheet')
      return el.scrollWidth <= el.clientWidth && (!side || side.scrollWidth <= side.clientWidth)
    }),
    `${name} scrolls sideways`,
  )
}

async function targets(root, name) {
  const small = await root.locator('button, input:not([type="checkbox"]), select, .check').evaluateAll((els) =>
    els
      .map((el) => [el.getAttribute('aria-label') || el.textContent || el.id, el.getBoundingClientRect()])
      .filter(([, box]) => box.width < 44 || box.height < 44)
      .map(([label, box]) => `${label} ${box.width}×${box.height}`),
  )
  assert.deepEqual(small, [], name)
}

async function rows(page) {
  const text = (title) => row(page, title).innerText()
  const car = await text('Renew car registration')
  for (const words of ['High', 'Errands', 'Renew online through the DMV site']) assert.ok(car.includes(words), words)
  assert.doesNotMatch(car, /Reminder letter|Added|You/)
  const inbox = await text('Reply to inbox flags')
  for (const words of [/High/, /3 emails/, /from\s*Inbox agent/, /Today/]) assert.match(inbox, words)
  // Repeats and reminders show here as on the phone. Who added it waits in the details.
  const vitamins = await text('Take vitamins')
  for (const words of [/Health/, /Every day/, /At\s*7:45 AM/]) assert.match(vitamins, words)
  assert.doesNotMatch(vitamins, /Added/i)

  // Without hover the actions always show. With it, only on hover and keyboard focus.
  const hovers = await page.evaluate(() => matchMedia('(hover: hover)').matches)
  await page.mouse.move(2, 2)
  assert.equal(await opacity(page, 'Book oil change'), hovers ? '0' : '1')
  if (hovers) {
    await open(page, 'Book oil change').hover()
    assert.equal(await opacity(page, 'Book oil change'), '1')
    await page.mouse.move(2, 2)
  }
  await open(page, 'Book oil change').focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  for (const name of ['Move to the next day', 'Move to Waiting', 'Delete']) {
    await page.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab')
    assert.ok(await focused(button(list(page), new RegExp(`^${name}:? Book oil change`))), name)
    assert.equal(await opacity(page, 'Book oil change'), '1')
  }
  await page.evaluate(() => document.activeElement.blur())
}

// With room, repeats, category and Added by have columns under their headings. Without it, the row's words hold them.
// Either way each shows once, and every row is one line.
async function columns(page, headings) {
  const found = await list(page).evaluate((el) => {
    const seen = (node) => node?.getClientRects().length > 0
    const left = (node) => Math.round(node.getBoundingClientRect().left)
    const cell = (root, name) => [...root.querySelectorAll(`.tb-${name}`)].filter(seen)
    const all = [...el.querySelectorAll('.tb-row')]
    const names = ['due', 'repeat', 'category', 'source']
    return {
      headings: names.filter((name) => cell(el.querySelector('.tb-head'), name).length),
      offLine: names.flatMap((name) =>
        cell(el.querySelector('.tb-head'), name).flatMap((head) =>
          all.flatMap((line) =>
            cell(line, name)
              .filter((part) => left(part) !== left(head))
              .map(() => name),
          ),
        ),
      ),
      twice: all.flatMap((line) =>
        names
          .slice(1)
          .filter((name) => cell(line, name).length && seen(line.querySelector(`.row-details > .row-${name}`))),
      ),
      tall: all.map((line) => line.getBoundingClientRect().height).filter((height) => height > 46),
      cells: names.slice(1).map((name) => all.flatMap((line) => cell(line, name)).length > 0),
    }
  })
  assert.deepEqual(found, {
    headings,
    offLine: [],
    twice: [],
    tall: [],
    cells: ['repeat', 'category', 'source'].map((name) => headings.includes(name)),
  })
}

const NARROW = ['due']
const WIDE = ['due', 'repeat', 'category', 'source']

// The buttons share their column with Added by, so press them where it has words, and press along the rest of the line.
async function wholeLine(page) {
  const inbox = row(page, 'Reply to inbox flags')
  await open(page, 'Reply to inbox flags').hover()
  for (const name of ['Move to tomorrow', 'Move to Waiting', 'Delete']) {
    const hit = await button(inbox, new RegExp(`^${name}`)).evaluate((el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(x + width / 2, y + height / 2))
    })
    assert.ok(hit, `${name} takes the press`)
  }
  await button(inbox, /^Move to tomorrow/).click()
  await visible(heading(page, 'Tomorrow · 3'))
  assert.equal(await panel(page).count(), 0)
  await page.reload()
  await tab(page, 'Tasks')

  await row(page, 'Renew car registration').locator('.tb-category').click()
  await visible(panel(page))
  await page.keyboard.press('Escape')
  await gone(panel(page))
  // Completed rows have one button. The space left of it opens the task.
  await button(page, /^Completed/).click()
  await visible(list(page).locator('.tb-head').getByText('Completed'))
  const actions = list(page).locator('.row-actions').first()
  await actions.hover({ position: { x: 20, y: 22 }, force: true })
  const box = await actions.boundingBox()
  await page.mouse.click(box.x + 20, box.y + box.height / 2)
  await visible(panel(page))
  await page.keyboard.press('Escape')
  await button(page, /^Waiting \d/).click()
  await visible(list(page).locator('.tb-head').getByText('Follow up'))
  await button(page, /^Upcoming/).click()
}

// A title that fills its column sends its details to a second line, whole.
async function longTitle(page) {
  const title = 'Compare the three quotes for the new back fence and pick a day for the work with everyone'
  await field(page, 'New task').fill(`${title} #Garden`)
  await field(page, 'New task').press('Enter')
  const line = row(page, 'Compare the three quotes')
  const category = line.locator('.row-category')
  await visible(category)
  const [words, details] = [await line.locator('.tb-title').boundingBox(), await category.boundingBox()]
  assert.ok(details.y >= words.y + words.height - 1 && details.width > 40, 'details sit whole below a long title')
}

// Save is on screen as soon as the panel opens.
async function saveInView(page) {
  const box = await button(panel(page), 'Save').boundingBox()
  assert.ok(box.y + box.height <= page.viewportSize().height, `Save ends at ${box.y + box.height}`)
}

// Small text on the selected row, against the row's own highlight.
async function readable(page, title) {
  const ratio = await row(page, title).evaluate((el) => {
    const context = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d')
    const luminance = (color) => {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) => {
        const c = v / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const [low, high] = [getComputedStyle(el.querySelector('.row-details')).color, getComputedStyle(el).backgroundColor]
      .map(luminance)
      .sort((a, b) => a - b)
    return (high + 0.05) / (low + 0.05)
  })
  assert.ok(ratio >= 4.5, `selected row contrast ${ratio.toFixed(2)}`)
}

async function moveToToday(page) {
  const move = button(list(page), 'Move to today')
  await move.click()
  await visible(heading(page, 'Late · 1'))
  await visible(heading(page, 'Today · 3'))
  assert.equal(await move.count(), 0)
  await button(list(page), 'Undo').click()
  await visible(heading(page, 'Late · 2'))
  await visible(move)
}

async function beside(page, shot) {
  const details = panel(page)
  const full = (await list(page).boundingBox()).width

  // Keyboard: Enter opens and moves into the panel, Escape closes it and comes back.
  const car = open(page, 'Renew car registration')
  await car.focus()
  await page.keyboard.press('Enter')
  await visible(details)
  assert.ok(await focused(details))
  assert.equal(await car.getAttribute('aria-current'), 'true')
  await visible(details.getByText('Added Dec 6, 9:15 AM by you'))
  const [left, right] = [await list(page).boundingBox(), await details.boundingBox()]
  assert.ok(left.width < full && left.x + left.width <= right.x, 'the panel sits beside the list')
  await columns(page, NARROW)
  await fits(page, 'open panel')
  await saveInView(page)
  await readable(page, 'Renew car registration')
  await targets(details, 'panel')
  await targets(row(page, 'Renew car registration'), 'row')
  await shot('open')
  await page.keyboard.press('Escape')
  await gone(details)
  assert.ok(await focused(car))
  assert.equal((await list(page).boundingBox()).width, full)

  // Edits are dropped, as in the sheet, when another task is selected or the panel closes.
  await car.click()
  await field(details, 'Title').fill('Not saved')
  await open(page, 'Reply to inbox flags').click()
  assert.equal(await field(details, 'Title').inputValue(), 'Reply to inbox flags')
  await visible(details.getByText('Added Today, 8:42 AM by Inbox agent'))
  await car.click()
  assert.equal(await field(details, 'Title').inputValue(), 'Renew car registration')
  await field(details, 'Title').fill('Not saved')
  await button(details, 'Close task details').click()
  await gone(details)
  assert.equal(await list(page).getByText('Not saved').count(), 0)

  // Saving keeps the panel on the task.
  await car.click()
  await field(details, 'Title').fill('Renew both cars ')
  await field(details, 'Category').fill('Car')
  await button(details, 'Save').click()
  await visible(button(details, 'Saved'))
  const cars = open(page, 'Renew both cars')
  await visible(cars)
  assert.equal(await field(details, 'Title').inputValue(), 'Renew both cars')

  // A change from the list shows in the panel and leaves what's being typed alone.
  await field(details, 'Notes').fill('Bring the card')
  await visible(button(details, 'Save'))
  await button(list(page), 'Move to today').click()
  assert.equal(await field(details, 'Due').inputValue(), '2026-12-11')
  assert.equal(await field(details, 'Notes').inputValue(), 'Bring the card')
  await button(list(page), 'Undo').click()
  assert.equal(await field(details, 'Due').inputValue(), '2026-12-09')
  await cars.hover()
  await button(list(page), 'Move to tomorrow: Renew both cars').click()
  assert.equal(await field(details, 'Due').inputValue(), '2026-12-12')
  await button(details, 'Save').click()
  await visible(row(page, 'Renew both cars').getByText('Bring the card'))
  assert.match(await row(page, 'Renew both cars').innerText(), /Sat, Dec 12/)

  // Completing keeps the details, where Mark not done takes it back.
  await button(details, 'Mark done').click()
  await gone(cars)
  await button(details, 'Mark not done').click()
  await visible(cars)
  await row(page, 'Renew both cars').getByRole('checkbox').click()
  await gone(cars)
  await visible(button(details, 'Mark not done'))

  // The other tabs, search and Added by leave the panel alone.
  await button(page, /^Completed/).click()
  await visible(cars)
  assert.equal(await cars.getAttribute('aria-current'), 'true')
  await button(details, 'Mark not done').click()
  await gone(cars)
  await button(page, /^Waiting \d/).click()
  await open(page, 'Expense report approval').click()
  assert.equal(await details.getByPlaceholder(/^Who or what/).inputValue(), 'Dana')
  await visible(row(page, 'Expense report approval').getByText(/^Waiting on Dana/))
  await shot('waiting')
  await button(details, 'Open').click()
  await button(details, 'Save').click()
  await gone(open(page, 'Expense report approval'))
  await button(page, /^Upcoming/).click()
  await visible(open(page, 'Expense report approval'))
  await field(page, 'Search tasks').fill('groceries')
  await gone(open(page, 'Expense report approval'))
  assert.equal(await field(details, 'Title').inputValue(), 'Expense report approval')
  await open(page, 'Order groceries').click()
  assert.equal(await field(details, 'Time').inputValue(), '18:00')
  await field(page, 'Search tasks').press('Escape')
  await visible(details)
  await button(page, 'Added by').click()
  await page.getByRole('checkbox', { name: /^You/ }).uncheck()
  await gone(open(page, 'Order groceries'))
  await visible(details)
  await button(page, 'Show all').click()
  await page.locator('h1').click()

  // Deleting asks first. A repeating task moves on, and its panel closes too.
  await open(page, 'Take vitamins').click()
  await button(details, 'Delete').click()
  await button(page.getByRole('alertdialog'), 'Cancel').click()
  await visible(details)
  await button(details, 'Delete').click()
  await button(page.getByRole('alertdialog'), 'Delete').click()
  await gone(details)
  await visible(open(page, 'Take vitamins'))

  // Narrowing the window turns the panel into the sheet without losing an edit.
  await open(page, 'Order groceries').click()
  await field(details, 'Title').fill('Order more groceries')
  const { width, height } = page.viewportSize()
  await page.setViewportSize({ width: 1000, height })
  await visible(sheet(page))
  assert.equal(await field(sheet(page), 'Title').inputValue(), 'Order more groceries')
  await page.setViewportSize({ width, height })
  await visible(details)
  assert.equal(await field(details, 'Title').inputValue(), 'Order more groceries')

  // Leaving Tasks closes the details for good.
  await tab(page, 'Today')
  assert.equal(await page.getByRole('dialog').count(), 0)
  await tab(page, 'Tasks')
  await visible(list(page))
  assert.equal(await details.count(), 0)
}

async function narrow(page, shot) {
  const full = (await list(page).boundingBox()).width
  const car = open(page, 'Renew car registration')
  await car.focus()
  await page.keyboard.press('Enter')
  await visible(sheet(page))
  assert.equal(await panel(page).count(), 0)
  assert.equal((await list(page).boundingBox()).width, full)
  await fits(page, 'open sheet')
  await shot('open')
  await page.keyboard.press('Escape')
  await gone(sheet(page))
  assert.ok(await focused(car))
  await car.click()
  await field(sheet(page), 'Title').fill('Renew both cars')
  await button(sheet(page), 'Save').click()
  await gone(sheet(page))
  await visible(open(page, 'Renew both cars'))
  await open(page, 'Renew both cars').click()
  await button(sheet(page), 'Mark done').click()
  await gone(sheet(page))
  await gone(open(page, 'Renew both cars'))
}

// The demo's own saves can't fail, so this one shows the change, waits for `settleSave`, then undoes it.
const failingSaves = (page) =>
  page.route('**/src/lib/useTasks.ts', async (route) => {
    const response = await route.fetch()
    const served = await response.text()
    const body = served.replace('commit((prev) => next === null', 'const before = taskRef.current; $&').replace(
      'return Promise.resolve(true)',
      `return new Promise((resolve) => {
          window.settleSave = (ok) => {
            if (!ok) commit(before)
            resolve(ok)
          }
        })`,
    )
    assert.match(body, /const before = taskRef[\s\S]*settleSave/, 'the demo save was replaced')
    await route.fulfill({ response, body })
  })

async function failedSave(start) {
  const { page } = await start({ width: 1440, theme: 'light', before: failingSaves })
  page.setDefaultTimeout(8000)
  await tab(page, 'Tasks')
  const details = panel(page)
  await open(page, 'Renew car registration').click()
  await field(details, 'Title').fill('Renew both cars')
  await button(details, 'Save').click()
  await visible(open(page, 'Renew both cars'))
  await visible(button(details, 'Saving…'))
  assert.equal(await button(details, 'Saved').count(), 0)
  await page.evaluate(() => window.settleSave(false))
  await visible(open(page, 'Renew car registration'))
  await visible(button(details, 'Save'))
  assert.equal(await field(details, 'Title').inputValue(), 'Renew both cars')
  await page.screenshot({ path: `${out}/${engine}-failed-save.png` })

  // The same edits can be sent again, and only then read as saved.
  await button(details, 'Save').click()
  await visible(button(details, 'Saving…'))
  await page.evaluate(() => window.settleSave(true))
  await visible(button(details, 'Saved'))
  await visible(open(page, 'Renew both cars'))
  await page.close()
  console.log(engine, 'failed save OK')
}

await mkdir(out, { recursive: true })
await withDemo('current', async (start) => {
  for (const width of [1000, 1440])
    for (const theme of ['light', 'dark']) {
      const { page } = await start({ width, theme })
      page.setDefaultTimeout(8000)
      if (width === 1440) await page.setViewportSize({ width, height: 900 })
      const shot = (name) => page.screenshot({ path: `${out}/${engine}-${name}-${width}-${theme}.png` })
      await tab(page, 'Tasks')
      await visible(heading(page, 'Late · 2'))
      await fits(page, 'list')
      await rows(page)
      await columns(page, width === 1440 ? WIDE : NARROW)
      if (width === 1440 && theme === 'light') await wholeLine(page)
      await targets(row(page, 'Renew car registration'), 'row')
      await shot('list')
      await moveToToday(page)
      await (width >= 1200 ? beside : narrow)(page, shot)
      if (width === 1000) await longTitle(page)
      await page.close()
      console.log(engine, width, theme, 'task details OK')
    }
  await failedSave(start)
  // A tablet has no hover, so the actions are always there.
  const { page } = await start({ width: 1200, theme: 'light', isMobile: true, hasTouch: true })
  assert.equal(await page.evaluate(() => matchMedia('(hover: none)').matches), true)
  await tab(page, 'Tasks')
  assert.equal(await opacity(page, 'Book oil change'), '1')
  await open(page, 'Order groceries').tap()
  await visible(panel(page))
  await fits(page, 'tablet')
  await saveInView(page)
  await page.screenshot({ path: `${out}/${engine}-tablet.png` })
  // With room for columns the buttons still need Added by's place, so it stays in the row's words.
  await button(panel(page), 'Close task details').tap()
  await page.setViewportSize({ width: 1440, height: 900 })
  await columns(page, ['due', 'repeat', 'category'])
  await visible(row(page, 'Reply to inbox flags').locator('.row-source'))
  await page.close()
  console.log(engine, 'no hover OK')
})
