// Demo only. Compare the same actions on the archived app and the working tree.
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { withDemo } from './demo.mjs'

const button = (root, name) => root.getByRole('button', { name, exact: true })
const tab = (page, name) => button(page.getByRole('navigation', { name: 'Main' }), new RegExp('^' + name + '\\b'))
async function visit(page, name) {
  if (page.viewportSize().width >= 900) return tab(page, name).click()
  await tab(page, 'More').click()
  await button(page.getByRole('navigation', { name: 'More' }), new RegExp(name)).click()
  assert.equal(await tab(page, 'More').getAttribute('aria-current'), 'page')
}

async function house(page, current) {
  await visit(page, 'House')
  await button(page, 'Import 27 maintenance items').click()
  const views = page.getByRole('group', { name: 'Maintenance view' })
  await views.waitFor()
  if (current) {
    assert.equal(await page.locator('.maintenance-details').count(), 0)
    assert.doesNotMatch(await page.locator('.house-feed').innerText(), /(?:Fall|Spring) upkeep|Schedule coverage/)
  }
  for (const name of current ? ['Home', 'History', 'Maintenance'] : ['Upcoming', 'Home', 'History', 'Checklist']) {
    await button(views, name).click()
    assert.equal(await button(views, name).getAttribute('aria-pressed'), 'true')
    if (current) {
      for (const heading of ['Home profile', 'Vendors']) {
        assert.equal(await page.getByRole('heading', { name: heading }).isVisible(), name === 'Home')
      }
    }
  }
  const needs = button(
    page.getByRole('group', { name: current ? 'Maintenance filter' : 'Checklist filter' }),
    /^Needs dates\s*17/,
  )
  await needs.click()
  await button(page, /Test smoke and carbon monoxide alarms/).click()
  await page.getByLabel('Next due', { exact: true }).fill('2026-12-10')
  await button(page, 'Save schedule').click()
  if (current) await button(page, /^Active\b/).click()
  else await button(views, 'Upcoming').click()
  if (current) await page.getByRole('row', { name: /^Test smoke and carbon monoxide alarms.*1 day late/ }).waitFor()
  else await button(page, /Test smoke and carbon monoxide alarms.*Overdue · Dec 10/).waitFor()
  await button(views, 'Home').click()
  await button(page, 'Add fact').click()
  const fact = page.getByRole('dialog', { name: 'New home fact' })
  const label = 'LongLabel'.repeat(7)
  await fact.getByLabel('Label').fill(label)
  await button(fact, 'Add fact').click()
  await fact.getByRole('alert').waitFor()
  await fact.getByLabel('Value').fill('Demo only')
  await fact.getByLabel('Area').fill('Heating & cooling')
  await button(fact, 'Add fact').click()
  await button(page, new RegExp(label)).waitFor()
  if (current) await fits(page)
}

async function orders(page, current) {
  await visit(page, 'Orders')
  const filters = page.getByRole('group', { name: 'Filter by status' })
  await page.getByRole('article').first().waitFor()
  const phone = page.viewportSize().width < 900
  if (current) {
    assert.equal(await filters.count(), 0, 'No status tiles')
    for (const [group, items] of [
      ['Late', ['Bookshelf']],
      ['Today', ['Noise-cancelling headphones']],
      ['Coming up', ['Running shoes', 'Coffee beans (2 bags)', 'Birthday card for Mom']],
    ]) {
      const section = page.getByRole('region', { name: group, exact: true })
      const rows = section.getByRole('article')
      assert.deepEqual(await rows.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))), items)
      const each = group === 'Coming up' ? 0 : 1
      assert.equal(await section.getByRole('button', { name: /^Mark .* arrived$/ }).count(), each)
      assert.equal(await section.getByRole('link').count(), each)
    }
    await page.getByText('5 on the way · 1 arriving today · 1 late', { exact: true }).waitFor()
    if (phone) {
      const search = await button(page, 'Search').boundingBox()
      const add = await button(page, 'New order').boundingBox()
      assert.equal(search.y, add.y, "The header's buttons share the title's row")
      assert.ok(search.x < add.x, '+ is last')
    }
  }
  const cards = page.getByRole('article')
  const labels = () => cards.evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')))
  const names = [
    ...(current ? ['Bookshelf', 'Noise-cancelling headphones'] : ['Noise-cancelling headphones', 'Bookshelf']),
    'Running shoes',
    'Coffee beans (2 bags)',
    'Birthday card for Mom',
  ]
  assert.deepEqual(await labels(), names)
  const panel = page.getByRole('complementary', { name: 'Delivery details' })
  if (current && !phone) {
    assert.ok(await panel.isVisible(), 'Show delivery details alongside the orders')
    assert.ok((await panel.boundingBox()).x > (await cards.first().boundingBox()).x + 400)
    assert.match(await panel.innerText(), /Bookshelf/)
  }
  if (current) {
    assert.match(await cards.nth(0).innerText(), /Wayfair · FedEx, delayed\s+2 days late/)
    assert.match(await cards.nth(1).innerText(), /Amazon · out for delivery\s+Today/)
    assert.match(await cards.nth(2).innerText(), /REI · UPS, shipped\s+Sun 13/)
    assert.match(await cards.nth(3).innerText(), /Trade · ordered\s+Tue 15 – 17/)
    assert.match(await cards.last().innerText(), /Etsy · ordered\s+No date/)
  } else {
    assert.match(await cards.nth(1).innerText(), /Expected Dec 9 · 2 days late/)
    assert.match(await cards.nth(3).innerText(), /Dec 15.*17/)
    assert.match(await cards.last().innerText(), /No delivery date yet/)
    for (const [index, status] of ['Out for delivery', 'Delayed', 'Shipped', 'Ordered'].entries()) {
      const tile = button(filters, new RegExp(status))
      await tile.click()
      assert.equal(await tile.getAttribute('aria-pressed'), 'true')
      assert.deepEqual(await labels(), index === 3 ? names.slice(3) : [names[index]])
      await tile.click()
    }
  }
  // Follow both destinations, fulfilling each popup inside Playwright before it reaches the network.
  for (const [index, name, url] of [
    [names.indexOf('Noise-cancelling headphones'), 'View order', 'https://www.amazon.com/your-orders'],
    [names.indexOf('Bookshelf'), 'Track', 'https://www.fedex.com/fedextrack/?trknbr=771234567890'],
  ]) {
    const link = cards.nth(index).getByRole('link', { name, exact: true })
    assert.equal(await link.getAttribute('href'), url)
    await page
      .context()
      .route(url, (route) => route.fulfill({ contentType: 'text/html', body: '<p>Local demo destination</p>' }), {
        times: 1,
      })
    const popup = page.waitForEvent('popup')
    await link.click()
    const opened = await popup
    await opened.getByText('Local demo destination').waitFor()
    assert.equal(opened.url(), url)
    await opened.close()
  }

  const swipe = async (card) => {
    // Dispatch a 120px touch drag on the visible card, also usable on WebKit.
    await card.scrollIntoViewIfNeeded()
    await card.evaluate((el) => {
      const { left, top } = el.getBoundingClientRect()
      for (const [type, x] of [
        ['touchstart', 200],
        ['touchmove', 80],
        ['touchend', 80],
      ]) {
        const event = new Event(type, { bubbles: true, cancelable: true })
        Object.assign(event, { touches: type === 'touchend' ? [] : [{ clientX: left + x, clientY: top + 40 }] })
        el.dispatchEvent(event)
      }
    })
  }
  const confirm = page.getByRole('alertdialog', { name: 'Delete this order?' })
  await swipe(cards.first())
  assert.equal(await confirm.count(), 0)
  if (current) {
    await button(cards.first(), /Mark .*Bookshelf.* arrived/).click()
    await page.getByText('4 on the way · 1 arriving today', { exact: true }).waitFor()
    assert.equal(await page.getByRole('region', { name: 'Late' }).count(), 0, 'Empty groups are hidden')
    assert.deepEqual(await labels(), names.slice(1))
    await button(page, 'Undo').click()
    assert.deepEqual(await labels(), names)
  } else {
    const delayed = button(filters, /Delayed/)
    await delayed.click()
    await button(cards.first(), /Mark .*Bookshelf.* arrived/).click()
    await button(page, 'Show all').waitFor()
    assert.equal(await cards.count(), 0)
    await button(page, 'Undo').click()
    assert.deepEqual(await labels(), ['Bookshelf'])
    await delayed.click()
  }

  const sheet = page.getByRole('dialog')
  const headphones = page.getByRole('article', { name: 'Noise-cancelling headphones' })
  await headphones.getByRole('button').first().click()
  const attribution = sheet.getByText(/^Added by Inbox agent/)
  const original = await attribution.innerText()
  await sheet.getByLabel(/^Notes/).fill('Demo delivery instructions')
  await button(sheet, 'Save').click()
  await headphones.getByRole('button').first().click()
  assert.equal(await attribution.innerText(), original)
  assert.equal(await sheet.getByLabel(/^Notes/).inputValue(), 'Demo delivery instructions')
  await button(sheet, 'Cancel').click()
  await button(page, 'New order').click()
  await sheet.getByLabel('Item', { exact: true }).fill('Demo parcel')
  await sheet.getByLabel('Arrives', { exact: true }).fill('2026-12-12')
  await sheet.getByLabel('Latest', { exact: true }).fill('2026-12-13')
  await button(sheet, 'Add order').click()
  const parcel = page.getByRole('article', { name: 'Demo parcel' })
  await parcel.waitFor()
  assert.equal((await labels())[3], 'Demo parcel')
  await parcel
    .getByRole('button', { name: /Demo parcel/ })
    .first()
    .click()
  assert.equal(await sheet.getByLabel('Latest', { exact: true }).inputValue(), '2026-12-13')
  await sheet.getByLabel('Latest', { exact: true }).fill('2026-12-14')
  await button(sheet, 'Save').click()
  assert.match(await parcel.innerText(), current ? /Sat 12 – 14/ : /Dec 12.*14/)
  if (current && !phone) {
    assert.ok((await panel.innerText()).includes('Demo parcel'))
    await button(panel, 'Mark arrived').click()
  } else if (current) {
    // Other orders keep both actions in the sheet. Mark arrived waits for unsaved edits.
    await button(parcel, /Demo parcel/).click()
    const arrive = button(sheet, /Mark .*Demo parcel.* arrived/)
    await sheet.getByLabel(/^Notes/).fill('Unsaved')
    assert.ok(await arrive.isDisabled())
    await sheet.getByLabel(/^Notes/).fill('')
    await arrive.click()
    await sheet.waitFor({ state: 'hidden' })
    await button(page, 'Undo').waitFor()
  } else await button(parcel, /Mark .* arrived/).click()
  await button(page, /Done · 3/).click()
  assert.deepEqual(await labels(), ['Demo parcel', 'Phone case', 'Desk lamp'])
  assert.match(await cards.last().innerText(), /returned/i)
  await parcel.getByRole('button').click()
  await sheet.getByRole('radio', { name: 'Cancelled' }).click()
  await button(sheet, 'Save').click()
  assert.match(await parcel.innerText(), /Cancelled/)
  await swipe(parcel)
  if (!phone) {
    assert.equal(await confirm.count(), 0)
    await parcel.getByRole('button').click()
    await button(sheet, 'Delete').click()
  }
  await button(confirm, 'Cancel').click()
  await parcel.getByRole('button').click()
  await button(sheet, 'Delete').click()
  await button(confirm, 'Delete').click()
  assert.deepEqual(await labels(), ['Phone case', 'Desk lamp'])
  if (phone) {
    await button(page, 'Back to More').click()
    await page.getByRole('navigation', { name: 'More' }).waitFor()
  }
}

async function fits(page) {
  // Measure the destination, excluding floating rail labels and screen-reader-only group names.
  const main = page.getByRole('main')
  const clipped = await main
    .getByRole('heading')
    .or(main.getByRole('button'))
    .or(main.getByRole('article'))
    .evaluateAll((items) =>
      items
        .filter((el) => el.clientWidth > 1 && el.scrollWidth > el.clientWidth + 1)
        .map((el) => el.innerText.slice(0, 40)),
    )
  assert.deepEqual(clipped, [], 'Headings, controls and cards fit')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
}

async function scheduleCoverage(open, current) {
  const { page } = await open({ width: 390, theme: 'dark' })
  await visit(page, 'House')
  await button(page, 'Import 27 maintenance items').click()
  if (current) await button(page, /^Later\b/).click()
  else await page.getByText(/Fall upkeep · 0 of 5 done/).waitFor()
  // Four jobs keep their Fall anchor. The fifth already has a booked appointment.
  const due = /Oct 1, 2027|Chimney check/
  const fall = current ? page.getByRole('row', { name: due }).getByRole('button') : button(page, due)
  for (let n = 5; n > 0; n--) {
    assert.equal(await fall.count(), n)
    await fall.first().click()
    await page.getByText('History & archive', { exact: true }).click()
    await button(page, 'Archive item').click()
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
  }
  if (current) {
    await button(page, /^Active\s*22$/).waitFor()
    await button(page, /^Archived\s*5$/).waitFor()
    assert.doesNotMatch(await page.locator('.house-feed').innerText(), /(?:Fall|Spring) upkeep|Schedule coverage/)
  } else await page.getByText('Schedule coverage · 5 of 22 scheduled').waitFor()
  await page.close()
}

async function layout(open, current) {
  for (const width of [375, 390, 430, 899, 900, 1000, 1440]) {
    const { page } = await open({ width, theme: 'dark' })
    await visit(page, 'House')
    await button(page, 'Import 27 maintenance items').click()
    await button(page, /Chimney check/).waitFor()
    await fits(page)
    const views = page.getByRole('group', { name: 'Maintenance view' })
    await button(views, current ? 'Maintenance' : 'Checklist').click()
    await button(page, /^(All active|Active)/).waitFor()
    await fits(page)
    await visit(page, 'Orders')
    await page.getByRole('article').first().waitFor()
    await fits(page)
    if (current) {
      const small = await page
        .getByRole('article')
        .locator('a, [role=button], button')
        .evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().height < 44).map((el) => el.innerText))
      assert.deepEqual(small, [], 'Order controls are at least 44px tall')
    }
    const last = page.getByRole('article').last().getByRole('button').first()
    await last.focus()
    await page.keyboard.press('Enter')
    const edit = page.getByRole('dialog', { name: 'Edit order' })
    await edit.waitFor()
    if (current) await button(edit, /Mark .*Birthday card for Mom.* arrived/).waitFor()
    await page.keyboard.press('Escape')
    await page.getByRole('dialog').waitFor({ state: 'hidden' })
    await page.close()
    console.log(width, 'layout passed')
  }
}

async function capture(open, source) {
  for (const width of [390, 1216]) {
    for (const theme of ['light', 'dark']) {
      for (const destination of ['House', 'Orders']) {
        const reference = source === 'prototype'
        const { page, surface } = await open({ width, theme, prototype: reference ? destination : undefined })
        if (!reference) {
          await visit(page, destination)
          if (destination === 'House') {
            await button(page, 'Import 27 maintenance items').click()
            await button(page, /Chimney check/).waitFor()
          } else await page.getByRole('article').first().waitFor()
        }
        await page.mouse.move(0, 0)
        await page.evaluate(async () => {
          await document.fonts.ready
        })
        const output = process.env.RADAR_OUTPUT || '.superpowers/radar/06'
        await surface.screenshot({
          path: `${output}/${destination.toLowerCase()}-${width}-${theme}-${source}.png`,
          animations: 'disabled',
        })
        await page.close()
      }
    }
  }
}

for (const version of process.env.VERSION ? [process.env.VERSION] : ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    if (process.env.COVERAGE) {
      await scheduleCoverage(open, version === 'current')
      console.log(version, 'Schedule coverage passed')
      return
    }
    if (process.env.LAYOUT) return layout(open, version === 'current')
    if (process.env.CAPTURE) return capture(open, version)
    if (process.env.MAINTENANCE) {
      // The existing end-to-end check launches its own browser on the same local demo.
      const { page } = await open({ width: 390, theme: 'light' })
      const env = {
        ...process.env,
        TZ: 'America/New_York',
        HOUSE_TEST_URL: page.url(),
        HOUSE_TEST_OUTPUT: '.superpowers/radar/06/' + version,
      }
      const result = await promisify(execFile)(process.execPath, ['scripts/maintenance-browser-check.mjs'], { env })
      console.log(version, result.stdout)
      return
    }
    for (const width of [390, 1216]) {
      const { page } = await open({ width, theme: 'light' })
      if (!process.env.ORDERS) {
        await house(page, version === 'current')
        if (width < 900) await button(page, 'Back to More').click()
      }
      await orders(page, version === 'current')
      await page.close()
      console.log(version, width, 'passed')
    }
  })
}
