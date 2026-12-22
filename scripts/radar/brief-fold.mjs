// Your brief on the phone keeps one item that needs Brandon open. Desktop keeps them all open. Updates fold into one
// row on both. Fictional data only.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT ?? '.superpowers/brief-fold'
await mkdir(output, { recursive: true })

const items = ['Daycare pickup', '3 emails', 'Which inspection']
const parts = (page) => {
  const brief = page.getByRole('region', { name: 'Your brief' })
  return { brief, rows: brief.locator('.brief-row') }
}
const row = (page, text) => parts(page).rows.and(page.getByRole('button', { name: text }))

/** Exactly one row reports open, and it's this one. */
async function isOpen(page, text) {
  await parts(page).brief.locator('.brief-row[aria-expanded="true"]').and(row(page, text)).waitFor()
  assert.equal(await parts(page).brief.locator('.brief-row[aria-expanded="true"]').count(), 1)
}

async function allClearWithUpdates(brief) {
  await brief.getByText('All clear').waitFor()
  assert.equal(await brief.getByRole('button', { name: '2 updates, nothing to do' }).count(), 1)
  assert.equal(await brief.locator('.dial-contact').count(), 0)
  assert.equal((await brief.locator('.today-dial').boundingBox()).height, 45)
}

/** The same row and actions on both layouts, with 44px targets and nothing cut off. */
async function checkUpdates(page, width, theme) {
  const { brief } = parts(page)
  const toggle = brief.getByRole('button', { name: /updates?, nothing to do/ })
  const count = async (text) => assert.ok((await brief.locator('.brief-count').innerText()).includes(text), text)
  const spending = brief.getByRole('listitem').filter({ hasText: 'Spending is' })
  const car = brief.getByRole('listitem').filter({ hasText: 'Car registration' })
  const press = (item, name) => item.getByRole('button', { name, exact: true }).tap()
  await count('3 need you')
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
  assert.equal(await spending.count(), 0)
  assert.ok((await toggle.boundingBox()).height >= 44)

  await toggle.focus()
  await page.keyboard.press('Enter')
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true')
  assert.ok(await toggle.evaluate((el) => el === document.activeElement))
  assert.ok((await spending.boundingBox()).y < (await car.boundingBox()).y)
  // Opening updates leaves the phone's open item alone.
  if (width < 900) await isOpen(page, items[0])
  for (const at of width < 900 ? [320, 375, 390, 899] : [width]) {
    await page.setViewportSize({ width: at, height: 844 })
    const scroller = brief.locator(
      'xpath=ancestor-or-self::*[contains(@class,"screen") or contains(@class,"dt-main")][1]',
    )
    for (const el of [brief, scroller]) {
      assert.ok(await el.evaluate((node) => node.scrollWidth <= node.clientWidth + 1), 'No overflow at ' + at)
    }
    const check = await spending.locator('.brief-check').boundingBox()
    assert.ok(check.width >= 44 && check.height >= 44 && check.x + check.width <= at)
  }
  await page.setViewportSize({ width, height: 844 })
  await toggle.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await page.screenshot({ path: `${output}/updates-${width}-${theme}.png` })

  await press(spending, 'Snooze')
  await press(spending, 'For an hour')
  assert.match(await toggle.innerText(), /^1 update,/)
  await brief.getByRole('button', { name: 'Undo' }).tap()
  await press(spending, 'Make task')
  assert.match(await toggle.innerText(), /^1 update,/)
  await count('1 done')
  await brief.getByRole('button', { name: 'Undo' }).tap()
  await car.getByRole('checkbox').tap()
  await spending.getByRole('checkbox').tap()
  await toggle.waitFor({ state: 'detached' })
  await count('3 need you')
  await count('2 done')

  // It's folded again each time Today opens.
  await brief.getByRole('button', { name: 'Undo' }).tap()
  await spending.waitFor()
  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('button', { name: /^Tasks/ }).tap()
  await nav.getByRole('button', { name: /^Today/ }).tap()
  await toggle.waitFor()
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false')
}

await withDemo('current', async (open) => {
  for (const theme of ['light', 'dark']) {
    const { page } = await open({ width: 390, theme })
    const { brief, rows } = parts(page)
    const button = (name) => brief.getByRole('button', { name, exact: true })
    assert.equal(await rows.count(), 3)
    const names = await rows.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')))
    items.forEach((text, i) => assert.ok(names[i].includes(text), names[i]))
    await isOpen(page, items[0])
    assert.match(await row(page, items[1]).innerText(), /2 links/)
    assert.match(await row(page, items[2]).innerText(), /by 3:41 PM/)
    assert.equal(await button('Make task').count(), 1)
    assert.equal(await brief.getByRole('group', { name: 'Choices' }).count(), 0)

    for (const width of [320, 390, 899]) {
      await page.setViewportSize({ width, height: 844 })
      assert.ok(await brief.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), 'No overflow at ' + width)
      for (const folded of await brief.locator('.brief-row[aria-expanded="false"]').all()) {
        const box = await folded.boundingBox()
        assert.ok(box.height >= 44 && box.height < 60 && box.x >= 0 && box.x + box.width <= width)
        const [icon, chevron] = await folded.locator('svg').all()
        assert.ok(await icon.isVisible())
        const end = await chevron.boundingBox()
        assert.ok(end.x + end.width <= box.x + box.width + 1)
      }
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await page.screenshot({ path: `${output}/start-${theme}.png` })

    await row(page, items[2]).tap()
    await isOpen(page, items[2])
    await brief.getByRole('group', { name: 'Choices' }).waitFor()
    await page.screenshot({ path: `${output}/question-${theme}.png` })

    // The keyboard opens a row and stays on it. The open row can't be folded by itself.
    await row(page, items[1]).focus()
    await page.keyboard.press('Enter')
    await isOpen(page, items[1])
    assert.ok(await row(page, items[1]).evaluate((el) => el === document.activeElement))
    await page.keyboard.press('Space')
    await isOpen(page, items[1])
    assert.equal(await brief.getByRole('link').count(), 2)

    // A picker left open doesn't come back with its item.
    await button('Snooze').tap()
    await button('For an hour').waitFor()
    await row(page, items[0]).tap()
    await row(page, items[1]).tap()
    assert.equal(await button('For an hour').count(), 0)

    // Each way of finishing the open item opens the next. Undo brings one back without opening it.
    await button('Make task').tap()
    await isOpen(page, items[2])
    await button('Undo').tap()
    await row(page, items[1]).waitFor()
    await isOpen(page, items[2])
    await button('Skip this visit').tap()
    // Nothing is below the last item, so the oldest one left opens.
    await isOpen(page, items[0])
    await button('Snooze').tap()
    await button('For an hour').tap()
    await isOpen(page, items[1])
    await brief.getByRole('checkbox').tap()
    await allClearWithUpdates(brief)
    await page.screenshot({ path: `${output}/clear-${theme}.png` })
    await button('Undo').tap()
    await isOpen(page, items[1])
    await page.close()

    const second = await open({ width: 390, theme })
    await row(second.page, items[2]).tap()
    await parts(second.page).brief.getByRole('button', { name: 'Dismiss', exact: true }).tap()
    await isOpen(second.page, items[0])
    await second.page.close()

    for (const width of [390, 1000, 1440]) {
      const updates = await open({ width, theme, hasTouch: true })
      await checkUpdates(updates.page, width, theme)
      await updates.page.close()
    }

    for (const width of [900, 1440]) {
      const desktop = await open({ width, theme })
      const card = parts(desktop.page).brief
      assert.equal(await card.locator('.brief-row').count(), 0)
      assert.equal(await card.getByRole('button', { name: 'Make task' }).count(), 2)
      assert.equal(await card.getByRole('group', { name: 'Choices' }).count(), 1)
      await desktop.page.screenshot({ path: `${output}/desktop-${width}-${theme}.png` })
      await desktop.page.close()
    }
    console.log(theme, 'one open item on the phone, every item open on desktop, updates folded on both')
  }
})
