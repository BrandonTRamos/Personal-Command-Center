// Your brief on the phone keeps one item open and folds the rest. Desktop keeps every item open. Fictional data only.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT ?? '.superpowers/brief-fold'
await mkdir(output, { recursive: true })

const items = ['Daycare pickup', '3 emails', 'Which inspection', 'Spending is', 'Car registration']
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

await withDemo('current', async (open) => {
  for (const theme of ['light', 'dark']) {
    const { page } = await open({ width: 390, theme })
    const { brief, rows } = parts(page)
    const button = (name) => brief.getByRole('button', { name, exact: true })
    assert.equal(await rows.count(), 5)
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
    await isOpen(page, items[3])
    await button('Snooze').tap()
    await button('For an hour').tap()
    await isOpen(page, items[4])
    await brief.getByRole('checkbox').tap()
    // Nothing is below the last item, so the oldest one left opens.
    await isOpen(page, items[0])
    await brief.getByRole('checkbox').tap()
    await isOpen(page, items[1])
    await brief.getByRole('checkbox').tap()
    await brief.getByText('All clear').waitFor()
    await button('Undo').tap()
    await isOpen(page, items[1])
    await page.close()

    const second = await open({ width: 390, theme })
    await row(second.page, items[2]).tap()
    await parts(second.page).brief.getByRole('button', { name: 'Dismiss', exact: true }).tap()
    await isOpen(second.page, items[3])
    await second.page.close()

    for (const width of [900, 1440]) {
      const desktop = await open({ width, theme })
      const card = parts(desktop.page).brief
      assert.equal(await card.locator('.brief-row').count(), 0)
      assert.equal(await card.getByRole('button', { name: 'Make task' }).count(), 4)
      assert.equal(await card.getByRole('group', { name: 'Choices' }).count(), 1)
      await desktop.page.screenshot({ path: `${output}/desktop-${width}-${theme}.png` })
      await desktop.page.close()
    }
    console.log(theme, 'one open item on the phone, every item open on desktop')
  }
})
