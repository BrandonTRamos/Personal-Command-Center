// Desktop Tasks: adding a task from one typed line, the N shortcut and the Added by menu.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT || '.superpowers/add-line'
const engine = process.env.BROWSER || 'chromium'
await mkdir(output, { recursive: true })

const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' })
const tab = (page, name) =>
  button(page.getByRole('navigation', { name: 'Main' }), new RegExp('^' + name + '\\b')).click()
const field = (root, name) => root.getByLabel(name, { exact: true })
const visible = (locator) => locator.waitFor({ state: 'visible' })
const marks = (page) => page.locator('.add-line mark').allInnerTexts()
const focused = (locator) => locator.evaluate((el) => el === document.activeElement)

async function adds(page) {
  const form = page.getByRole('form', { name: 'Add a task' })
  const input = field(form, 'New task')
  const add = button(form, 'Add')
  const list = page.getByRole('region', { name: 'Task list' })
  assert.ok(await add.isDisabled())

  await input.pressSequentially('Book dentist tomorrow 3pm #health')
  assert.deepEqual(await marks(page), ['tomorrow', '3pm', '#health'])
  await visible(form.getByText('Sat, Dec 12 · 3 PM · Health', { exact: true }))
  await input.press('Enter')
  assert.equal(await input.inputValue(), '')
  assert.ok(await focused(input))
  await button(list, /^Book dentist/).click()
  // Beside the list when it fits, otherwise the sheet.
  const wide = page.viewportSize().width >= 1200
  const details = page.getByRole(wide ? 'region' : 'dialog', { name: 'Task details' })
  assert.equal(await field(details, 'Due').inputValue(), '2026-12-12')
  assert.equal(await field(details, 'Time').inputValue(), '15:00')
  assert.equal(await field(details, 'Category').inputValue(), 'Health')
  await page.keyboard.press('Escape')
  await details.waitFor({ state: 'hidden' })
  const sheet = page.getByRole('dialog')

  // Only recognised parts: nothing to add.
  await input.fill('tomorrow 3pm')
  assert.ok(await add.isDisabled())
  await input.press('Enter')
  assert.equal(await input.inputValue(), 'tomorrow 3pm')

  // Backspace right after a part keeps the words. The next one deletes as usual.
  await input.fill('')
  await input.pressSequentially('Read Friday')
  await input.press('Backspace')
  assert.equal(await input.inputValue(), 'Read Friday')
  assert.deepEqual(await marks(page), [])
  await input.pressSequentially(' Night Lights')
  assert.deepEqual(await marks(page), [])
  await input.press('Enter')
  await visible(button(list, /^Read Friday Night Lights/))
  await input.pressSequentially('Read Friday')
  await input.press('Backspace')
  await input.press('Backspace')
  assert.equal(await input.inputValue(), 'Read Frida')
  await input.pressSequentially('y')
  assert.deepEqual(await marks(page), ['Friday'])

  // Clicking a part does the same, and leaves the others.
  await input.fill('Watch Friday tomorrow 3pm')
  const box = await page.locator('.add-line mark').first().boundingBox()
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  assert.deepEqual(await marks(page), ['Friday', '3pm'])

  // The small word before a part goes with it, and comes back with it.
  await input.fill('')
  await input.pressSequentially('Call mom on Sunday at 3pm')
  assert.deepEqual(await marks(page), ['on Sunday', 'at 3pm'])
  await input.press('Backspace')
  assert.deepEqual(await marks(page), ['on Sunday'])

  // More options carries everything over. Cancel keeps the line and adding clears it.
  await input.fill('Book dentist Dec 25 3pm #Health')
  await button(form, 'More options').click()
  assert.equal(await field(sheet, 'Title').inputValue(), 'Book dentist')
  assert.equal(await field(sheet, 'Due').inputValue(), '2026-12-25')
  assert.equal(await field(sheet, 'Time').inputValue(), '15:00')
  assert.equal(await field(sheet, 'Category').inputValue(), 'Health')
  await button(sheet, 'Cancel').click()
  assert.equal(await input.inputValue(), 'Book dentist Dec 25 3pm #Health')
  await button(form, 'More options').click()
  await field(sheet, 'Title').fill('Book dentist again')
  await button(sheet, 'Add task').click()
  await visible(button(list, /^Book dentist again/))
  assert.equal(await input.inputValue(), '')
}

async function shortcut(page) {
  const input = field(page, 'New task')
  const sheet = page.getByRole('dialog', { name: 'Add task' })
  await page.locator('h1').click()
  await page.keyboard.press('Shift+N')
  await page.keyboard.press('Alt+n')
  assert.ok(!(await focused(input)))
  await page.keyboard.press('n')
  assert.ok(await focused(input))
  assert.equal(await input.inputValue(), '')
  await page.keyboard.press('n')
  assert.equal(await input.inputValue(), 'n')
  await input.fill('')
  await tab(page, 'Calendar')
  await page.keyboard.press('n')
  await visible(sheet)
  await sheet.getByRole('heading').click()
  await page.keyboard.press('n')
  assert.equal(await page.getByRole('dialog').count(), 1)
  await page.keyboard.press('Escape')
  await sheet.waitFor({ state: 'hidden' })
  await tab(page, 'Tasks')
}

async function addedBy(page) {
  const list = page.getByRole('region', { name: 'Task list' })
  await button(page, 'Added by').click()
  const inbox = page.getByRole('checkbox', { name: /^Inbox agent/ })
  await inbox.uncheck()
  await visible(button(page, /^Added by: \d of \d$/))
  assert.equal(await button(list, /^Reply to inbox flags/).count(), 0)
  // The counts line up on the right, quieter than the names.
  const counts = await page.locator('.added-by-list .count').evaluateAll((els) =>
    els.map((el) => {
      const probe = el.appendChild(document.createElement('i'))
      probe.style.color = 'var(--text-2)'
      const quiet = getComputedStyle(probe).color === getComputedStyle(el).color
      probe.remove()
      return [quiet, Math.round(el.parentElement.getBoundingClientRect().right - el.getBoundingClientRect().right)]
    }),
  )
  assert.ok(counts.length > 1)
  for (const count of counts) assert.deepEqual(count, [true, 0])
  await page.screenshot({ path: `${output}/${engine}-added-by-${page.viewportSize().width}.png` })
  // Hiding everyone says so in each tab, rather than that there's nothing to do.
  for (const box of await page.locator('.added-by-list').getByRole('checkbox').all()) await box.uncheck()
  await page.keyboard.press('Escape')
  await inbox.waitFor({ state: 'hidden' })
  for (const name of ['Completed', 'Waiting', 'Upcoming']) {
    await button(page, new RegExp(`^${name}`)).click()
    await visible(list.getByText(new RegExp(`^Added by is hiding (all \\d+|the 1) ${name.toLowerCase()} tasks?\\.$`)))
  }
  await page.screenshot({ path: `${output}/${engine}-all-hidden-${page.viewportSize().width}.png` })
  await button(page, /^Added by: /).click()
  await button(page, 'Show all').click()
  await visible(button(list, /^Reply to inbox flags/))
  await page.locator('h1').click()
  await inbox.waitFor({ state: 'hidden' })
}

async function layout(page, name) {
  const input = field(page, 'New task')
  // The highlighted words must sit exactly over the input's own, even once a long line scrolls.
  const long = 'Ask about the paperwork for the fence and the shed, then call '.repeat(3) + 'tomorrow 3pm #Health'
  await input.fill('')
  await input.pressSequentially(long)
  // WebKit scrolls the input on the next frame.
  await page.waitForFunction(() => {
    const [typed, words] = document.querySelector('.add-line-field').children
    return typed.scrollLeft > 0 && Math.abs(typed.scrollLeft - words.scrollLeft) <= 1
  })
  const [scroll, copy, width, copyWidth] = await page.locator('.add-line-field').evaluate((el) => {
    const [typed, words] = el.children
    return [
      typed.scrollLeft,
      words.scrollLeft,
      typed.scrollWidth - typed.clientWidth,
      words.scrollWidth - words.clientWidth,
    ]
  })
  assert.ok(scroll > 0 && Math.abs(scroll - copy) <= 1, `${name}: highlight scrolled ${copy} for ${scroll}`)
  assert.ok(Math.abs(width - copyWidth) <= 2, `${name}: highlight scrolls ${copyWidth} for ${width}`)
  await page.screenshot({ path: `${output}/${name}-long.png` })
  await input.fill('Book dentist tomorrow 3pm #Health')
  await page.screenshot({ path: `${output}/${name}.png` })
  const main = page.getByRole('main')
  assert.ok(await main.evaluate((el) => el.scrollWidth <= el.clientWidth), `${name}: scrolls sideways`)
  const form = page.getByRole('form', { name: 'Add a task' })
  for (const target of [
    input,
    button(form, 'More options'),
    button(form, 'Add'),
    button(page, 'Added by'),
    button(page, /^Upcoming/),
    field(page, 'Search tasks').locator('..'),
  ]) {
    const box = await target.boundingBox()
    assert.ok(box.height >= 44 && box.width >= 44, `${name}: ${await target.innerText()} is ${box.width}×${box.height}`)
  }
  await input.fill('')
}

await withDemo('current', async (open) => {
  for (const width of [900, 1000, 1440])
    for (const theme of ['light', 'dark']) {
      const { page } = await open({ width, theme })
      page.setDefaultTimeout(8000)
      await tab(page, 'Tasks')
      await layout(page, `${engine}-${width}-${theme}`)
      await addedBy(page)
      await shortcut(page)
      await adds(page)
      await page.close()
      console.log(engine, width, theme, 'OK')
    }
})
