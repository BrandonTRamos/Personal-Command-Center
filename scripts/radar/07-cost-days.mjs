// Ticket 07. Exercise the intact plot and the alternative day targets with local demo data.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'
import { button, section } from './07-visit.mjs'

// Measure the actual hit region, including clipping, along both axes and at all four corners.
async function checkTarget(target) {
  const size = await target.evaluate((el) => {
    el.scrollIntoView({ block: 'nearest', inline: 'center' })
    const box = el.getBoundingClientRect()
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    for (let d = -21.5; d <= 21.5; d++) {
      if (!el.contains(document.elementFromPoint(x + d, y)) || !el.contains(document.elementFromPoint(x, y + d)))
        return null
    }
    for (const dx of [-21.5, 21.5]) {
      for (const dy of [-21.5, 21.5]) {
        if (!el.contains(document.elementFromPoint(x + dx, y + dy))) return null
      }
    }
    return [box.width, box.height]
  })
  assert.ok(size && Math.min(...size) >= 44, (await target.getAttribute('aria-label')) + ' needs a 44 × 44 target')
}

async function checkPeriod(page, period, touch, zoom) {
  const chart = page.getByRole('group', { name: 'Cost per day' })
  const bars = chart.getByRole('button')
  const row = page.getByRole('group', { name: 'Select a cost day' })
  const days = row.getByRole('button')
  const month = period === 'Month'
  await button(page.getByRole('group', { name: 'Period' }), period).click()
  await chart.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  assert.equal(await bars.count(), month ? 31 : 7)
  const plot = await chart.boundingBox()
  const cell = await bars.first().boundingBox()
  const narrow = cell.width / zoom < 44
  assert.equal(await row.isVisible(), narrow, 'Only narrow bars need the extra row')
  assert.equal(await days.count(), narrow ? (month ? 11 : 7) : 0)
  if (narrow) {
    assert.ok((await row.boundingBox()).y >= plot.y + plot.height)
    assert.ok(
      await days.evaluateAll((items) =>
        items.every((item, i) => {
          const box = item.getBoundingClientRect()
          return (
            box.y === items[0].getBoundingClientRect().y &&
            (!i || items[i - 1].getBoundingClientRect().right < box.left)
          )
        }),
      ),
      'Single row with space between every date',
    )
  }
  assert.ok(
    await chart.evaluate((el) => {
      for (let n = el; n; n = n.parentElement) {
        if (n.clientWidth && n.scrollWidth > n.clientWidth + 1) return false
      }
      return true
    }),
    'No chart or page overflow',
  )
  const labels = await bars.evaluateAll((items) => items.map((el) => el.getAttribute('aria-label')))
  assert.match(labels[0], month ? /^Tue, Dec 1: \$2\.21$/ : /^Fri, Dec 4: /)
  if (month) assert.match(labels[10], /^Fri, Dec 11: .* so far$/)
  for (const [i, label] of labels.entries()) {
    const bar = bars.nth(i)
    const box = await bar.boundingBox()
    assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width)
    if (month && i >= 11) {
      assert.ok(await bar.isDisabled())
      assert.match(label, /still to come$/)
      continue
    }
    const day = narrow ? button(row, label) : bar
    const readout = page.getByText(label.replace(': ', ' · '), { exact: true })
    await checkTarget(day)
    if (touch && narrow) await day.tap({ position: { x: 3, y: 3 } })
    else if (touch) await day.tap()
    else await day.click()
    assert.ok(await readout.isVisible(), 'Day activation: ' + label)
    if (narrow) assert.equal(await day.getAttribute('aria-pressed'), 'true')
  }
  // Start at a different day so even the last enabled bar has to change the readout.
  await page.mouse.move(0, 0)
  await bars.first().press('Enter')
  for (let i = month ? 10 : 6; i >= 0; --i) {
    const bar = bars.nth(i)
    if (touch) await bar.tap()
    else await bar.hover()
    assert.ok(await page.getByText(labels[i].replace(': ', ' · '), { exact: true }).isVisible(), 'Bar: ' + labels[i])
  }
  if (month) {
    const future = await bars.last().boundingBox()
    const point = [future.x + future.width / 2, future.y + future.height / 2]
    if (touch) await page.touchscreen.tap(...point)
    else await page.mouse.click(...point)
    assert.equal(await bars.last().evaluate((el) => el === document.activeElement), false)
    assert.equal(await page.getByText(/Dec 31 ·/).count(), 0)
    await bars.nth(10).focus()
    await page.keyboard.press('Enter')
    assert.ok(await page.getByText(labels[10].replace(': ', ' · '), { exact: true }).isVisible())
    await page.keyboard.press('Tab')
    assert.ok(await days.first().evaluate((el) => el === document.activeElement && el.matches(':focus-visible')))
    await page.keyboard.press('Space')
    assert.equal(await days.first().getAttribute('aria-pressed'), 'true')
    assert.ok(await page.getByText('Tue, Dec 1 · $2.21', { exact: true }).isVisible())
  }
  console.log(page.viewportSize().width, zoom, period, cell.width.toFixed(2), narrow ? 'date buttons' : 'bars')
}

await withDemo('current', async (open) => {
  const narrowOnly = process.argv.includes('--narrow')
  for (const [width, zoom] of narrowOnly
    ? [[375, 1.15]]
    : [
        [375, 1],
        [375, 1.15],
        [390, 1],
        [430, 1],
        [899, 1],
        [900, 1],
        [1216, 1],
        [1440, 1],
      ]) {
    const { page } = await open({ width, theme: zoom > 1 || width >= 900 ? 'dark' : 'light', path: '?page=aws' })
    await page.evaluate((scale) => {
      document.body.style.zoom = String(scale)
    }, zoom)
    await section(page, 'Costs')
    await page.getByRole('group', { name: 'Cost per day' }).waitFor()
    assert.equal(await page.getByText(/Dec \d+ · \$/).count(), 0)
    assert.equal(
      await page.getByRole('group', { name: 'Select a cost day' }).getByRole('button', { pressed: true }).count(),
      0,
    )
    for (const period of ['Month', '7 days', 'Yesterday']) await checkPeriod(page, period, width < 900, zoom)
    await page.close()
  }
})
