import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const button = (root, name) => root.getByRole('button', { name, exact: true })
const main = (page) => page.getByRole('navigation', { name: 'Main' })
const tab = (page, name) => button(main(page), new RegExp('^' + name + '\\b'))
const output = process.env.RADAR_OUTPUT || '.superpowers/radar/04'

// Read only the fictional records from the frozen reference. Everything we assert is rendered by the app.
async function samples(open) {
  const { page } = await open({ width: 390, theme: 'light', prototype: 'Briefings' })
  const data = await page.evaluate(() => ({ news, noteSeed }))
  await page.close()
  return data
}

// Serve alternate demo records at the fixture boundary, keeping the real hooks, preview extraction and reader.
function editions(news, count = news.length) {
  const times = [
    '11T07:15',
    '11T06:30',
    '10T19:00',
    '10T16:30',
    '10T15:00',
    '10T11:00',
    '10T07:15',
    '09T18:15',
    '09T17:00',
    '09T14:30',
    '09T12:00',
    '09T08:00',
  ]
  const rows = news.slice(0, count).map(([title, category, , , unread], i) => {
    const publishedAt = new Date('2026-12-' + times[i] + ':00-05:00').toISOString()
    return {
      id: String(i),
      title,
      category: category.toLowerCase(),
      publishedAt,
      source: 'Grokbot',
      readAt: unread ? undefined : publishedAt,
    }
  })
  return fixture(`
    export const mockBriefings = () => ${JSON.stringify(rows)}
    export const mockBriefingHtml = id => '<p>' + ${JSON.stringify(news)}[id][3] + '</p>'
  `)
}

const fixture = (definitions) => (page) =>
  page.route('**/src/data/mock.ts', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: `export * from '/src/data/mock.ts?stock'; ${definitions}` }),
  )

async function visit(page, name) {
  if (name === 'Notes' && page.viewportSize().width < 900) {
    await tab(page, 'More').click()
    await button(page.getByRole('navigation', { name: 'More' }), /Notes/).click()
  } else await tab(page, name).click()
  await page.mouse.move(0, 0)
  await page.getByRole('heading', { name, exact: true }).first().waitFor()
}

async function library(open, news, width, theme) {
  const { page } = await open({ width, theme, before: editions(news) })
  await visit(page, 'Briefings')
  const phone = width < 900
  if (phone) {
    await page
      .getByText(/A regional rail expansion/)
      .first()
      .waitFor()
    assert.equal(await page.getByText('Read briefing').count(), 1)
  } else {
    await page
      .frameLocator('iframe')
      .getByText(/A regional rail expansion/)
      .waitFor()
    const reader = page.getByRole('region', { name: 'Morning edition' })
    const feed = page.getByRole('navigation', { name: 'Briefings' })
    assert.equal(
      await feed
        .getByRole('button')
        .filter({ hasText: /This week at home/ })
        .count(),
      1,
    )
    assert.ok((await reader.boundingBox()).x > (await feed.boundingBox()).x)
    assert.equal(await button(feed, /Morning edition/).count(), 1)
  }
  const lastVisible = button(page, phone ? /Around the neighborhood/ : /The morning commute/)
  const row = await lastVisible.boundingBox()
  const feed = await page.getByRole('navigation', { name: phone ? 'Main' : 'Briefings' }).boundingBox()
  assert.ok(feed.y + feed.height <= 844, 'feed fits the viewport')
  assert.ok(row.y + row.height <= (phone ? feed.y : feed.y + feed.height), 'four phone or seven desktop entries')
  await page.screenshot({ path: output + '/briefings-' + width + '-' + theme + '-current.png' })
  await page.close()
}

function notes(records) {
  const rows = records.map(([title, text, kind, , findings], i) => {
    const createdAt = new Date(
      Date.parse('2026-12-11T09:41:00-05:00') - [20, 180, 1440, 2880, 5760][i] * 60000,
    ).toISOString()
    return {
      id: String(i),
      title,
      text,
      createdAt,
      updatedAt: createdAt,
      research: kind !== 'Scratch',
      findings,
      researchSource: findings && 'Research agent',
      researchedAt: findings && createdAt,
    }
  })
  return fixture(`
    export const mockNotes = () => ${JSON.stringify(rows)}
    export const mockFollowUps = () => []
  `)
}

async function board(open, records, width, theme) {
  const { page } = await open({ width, theme, before: notes(records) })
  await visit(page, 'Notes')
  const cards = page.getByRole('article')
  const filters = page.getByRole('group', { name: 'Filter notes' })
  const strip = await filters.boundingBox()
  assert.equal(strip.width, width >= 900 ? 520 : width - 36, 'one switch, not a strip that scrolls')
  assert.ok(
    await filters.evaluate((el) => {
      const last = el.lastElementChild.getBoundingClientRect()
      return last.right <= Math.min(innerWidth, el.getBoundingClientRect().right)
    }),
    'every filter is in view',
  )
  await cards.last().waitFor()
  assert.deepEqual(
    await cards.evaluateAll((nodes) => nodes.map((el) => el.getAttribute('aria-label'))),
    records.map((r) => r[0]),
  )
  const first = await cards.first().boundingBox()
  const next = await cards.nth(1).boundingBox()
  assert.equal(first.y === next.y, width >= 900, 'one column on phone, two on desktop')
  assert.equal(await button(page, /Open note/).count(), 4)
  await page.screenshot({ path: output + '/notes-' + width + '-' + theme + '-current.png' })
  await page.close()
}

if (process.argv.length === 2)
  await withDemo('current', async (open) => {
    const { news, noteSeed } = await samples(open)
    for (const width of [390, 1216]) {
      for (const theme of ['light', 'dark']) {
        for (const prototype of ['Briefings', 'Notes']) {
          const { page, surface } = await open({ width, theme, prototype })
          await surface
            .getByText(prototype === 'Notes' ? 'Winter tires' : 'Morning edition', { exact: true })
            .first()
            .waitFor()
          await surface.screenshot({
            path: output + '/' + prototype.toLowerCase() + '-' + width + '-' + theme + '-prototype.png',
          })
          await page.close()
        }
        await board(open, noteSeed, width, theme)
        await library(open, news, width, theme)
        console.log(width, theme, 'compared')
      }
    }
  })

const dialog = (page, name) => page.getByRole('dialog', { name, exact: true })
const frame = (page) => page.frameLocator('iframe')
const noOverflow = async (page) => {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  for (const el of await page.getByRole('article').all())
    assert.ok(await el.evaluate((n) => n.scrollWidth <= n.clientWidth))
}

async function sizes(open, width, version, news) {
  const phone = width < 900
  for (const count of [0, 1, 3, 4, 12]) {
    const { page } = await open({ width, theme: 'light', before: editions(news, count) })
    await visit(page, 'Briefings')
    await page.getByText(/Kept for 3 days/).waitFor()
    const split = !phone && version === 'current'
    const categories = split
      ? page.getByRole('combobox', { name: 'Filter editions by category' })
      : page.getByRole('group', { name: 'Category' })
    assert.equal(await categories.count(), Number(count > (phone ? 1 : split ? 0 : 3)))
    if (!count) {
      await page.getByText(/No briefings yet/).waitFor()
      assert.equal(await page.locator('iframe').count(), 0)
    } else {
      const [title, category, , deck] = news[count - 1]
      const last = button(page, new RegExp(title))
      if (phone) {
        assert.equal(await button(page, /Morning edition/).count(), 1)
        if (count > 1) {
          await button(categories, 'News').click()
          assert.equal(await button(page, /Morning edition/).count(), 2)
          await button(categories, /^All/).click()
          await button(categories, /Film.*1 unread/).waitFor()
        }
      } else {
        await frame(page)
          .getByText(/A regional rail/)
          .waitFor()
        if (split) {
          assert.equal(await last.count(), 1)
          await categories.selectOption({ label: category })
        } else if (count > 3) await button(categories, category).click()
      }
      if (phone || count > 1) {
        await last.scrollIntoViewIfNeeded()
        if (count > 1)
          await page
            .getByText(phone ? /2 unread · Kept/ : /1 unread · Kept/)
            .first()
            .waitFor()
        if (phone && version === 'current') {
          const rect = await last.boundingBox()
          assert.ok(rect.y + rect.height <= (await main(page).boundingBox()).y)
        }
        await last.click()
        await frame(page).getByText(deck).waitFor()
        if (phone) await button(page, 'Back').click()
        else {
          await tab(page, 'Today').click()
          await visit(page, 'Briefings')
          await frame(page).getByText(deck).waitFor()
        }
      }
      if (count > 1) {
        await button(page, 'Mark all read').click()
        assert.equal(await button(page, 'Mark all read').count(), 0)
        assert.equal(await button(main(page), /Briefings.*new/).count(), 0)
        if (phone) await button(page, /Latest.*Morning edition/).waitFor()
      }
    }
    await noOverflow(page)
    await page.close()
    console.log(version, width, count, 'editions')
  }
}

async function interactive(open, width) {
  const phone = width < 900
  const { page } = await open({ width, theme: 'dark' })
  await visit(page, 'Briefings')
  if (phone) await button(page, /Unread.*Evening Edition/).click()
  const article = frame(page)
  const toggle = button(article, 'Toggle summaries')
  await toggle.click()
  await article
    .getByText(/Analysts expect/)
    .first()
    .waitFor({ state: 'hidden' })
  await toggle.click()
  await article.getByRole('link', { name: 'Jump to story 3' }).click()
  const link = article.getByRole('link', { name: 'example.com' }).first()
  assert.equal(await link.getAttribute('href'), 'https://example.com/story-1')
  await page.context().route('https://example.com/**', (route) => route.fulfill({ body: 'Local link check' }))
  const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()])
  await popup.getByText('Local link check').waitFor()
  await popup.close()
  if (phone) {
    await button(page, 'Back').click()
    await button(page, /Unread.*Weekend Box Office/).waitFor()
  }
  await button(page, /X Trends Briefing/).click()
  await button(article, 'Expand').first().click()
  await article.getByText(/More detail on trend 1/).waitFor()
  for (const action of ['Cancel', 'Delete']) {
    await button(page, 'Delete briefing').click()
    await button(page.getByRole('alertdialog'), action).click()
    if (action === 'Cancel') await article.getByText(/More detail on trend 1/).waitFor()
  }
  await button(page, /X Trends Briefing/).waitFor({ state: 'hidden' })
  if (!phone) await toggle.waitFor()
  await page.close()
}

async function missing(open, width) {
  const before = fixture(`
    import {mockBriefingHtml as stock} from '/src/data/mock.ts?stock'
    export function mockBriefingHtml(id, title) {
      if (id === 'br1') throw Error('Missing demo page')
      return stock(id, title)
    }
  `)
  const { page } = await open({ width, theme: 'dark', before })
  await visit(page, 'Briefings')
  const phone = width < 900
  for (let i = 0; i < 2; i++) {
    if (phone || i)
      await button(page, /Evening Edition/)
        .first()
        .click()
    await page.getByText(/Couldn't load this briefing. Missing demo page/).waitFor()
    if (phone) await button(page, 'Back').click()
    await page
      .getByText(/1 unread · Kept/)
      .first()
      .waitFor()
    if (!phone) {
      await button(page, /X Trends Briefing/).click()
      await button(frame(page), 'Expand').first().waitFor()
    }
  }
  await page.close()
}

if (process.argv.includes('--replay')) {
  for (const version of ['baseline', 'current']) {
    await withDemo(version, async (open) => {
      const { news } = await samples(open)
      for (const width of [390, 1216]) {
        await interactive(open, width)
        await missing(open, width)
        console.log(version, width, 'reader')
        await sizes(open, width, version, news)
      }
    })
  }
}

const card = (page, name) => page.getByRole('article', { name, exact: true })
const text = (root, name) => root.getByRole('textbox', { name, exact: true })

async function capture(open, width) {
  const { page } = await open({ width, theme: 'light' })
  await visit(page, 'Notes')
  const filters = page.getByRole('group', { name: 'Filter notes' })
  await button(filters, /^Ready/).click()
  assert.equal(await page.getByRole('article').count(), 1)
  await button(filters, /^Scratch/).click()
  assert.equal(await page.getByRole('article').count(), 3)
  const quick = text(page, 'Quick capture note')
  await quick.fill('   ')
  assert.equal(await button(page, 'Add').count(), 0)
  await quick.fill('Compare trains')
  await button(page, 'Research').click()
  await button(page, 'Add').click()
  assert.equal(await button(page, 'Research').getAttribute('aria-pressed'), 'false')
  assert.equal(await quick.inputValue(), '')
  assert.ok(await quick.evaluate((el) => el === document.activeElement))
  await button(filters, /^Pending/).click()
  assert.equal(await page.getByRole('article').count(), 2)
  await card(page, 'Compare trains').getByText('Researching').waitFor()
  await quick.fill('Scratch memo')
  await quick.press('Enter')
  await card(page, 'Scratch memo').waitFor()
  await button(page, 'New note').click()
  const create = dialog(page, 'New note')
  assert.ok(await button(create, 'Add note').isDisabled())
  await text(create, 'Title').fill('Trip ideas')
  await text(create, 'Note').fill('Visit the park')
  await create.getByRole('switch').click()
  await button(create, 'Add note').click()
  const trip = card(page, 'Trip ideas')
  const edit = dialog(page, 'Edit note')
  await trip.getByRole('button').press('Enter')
  assert.ok(await edit.getByRole('switch').isChecked())
  await text(edit, 'Note').fill('Discard this')
  await button(edit, 'Cancel').click()
  await trip.getByText('Visit the park').click()
  await text(edit, 'Note').fill('Visit the museum')
  await edit.getByRole('switch').click()
  await button(edit, 'Save').click()
  for (const action of ['Cancel', 'Delete']) {
    await trip.getByText('Visit the museum').click()
    await button(edit, 'Delete').click()
    await button(page.getByRole('alertdialog'), action).click()
  }
  assert.equal(await trip.count(), 0)
  await noOverflow(page)
  await page.close()
}

async function research(open, width) {
  const { page } = await open({ width, theme: 'dark' })
  await button(page, 'Answer ready').click()
  const edit = dialog(page, 'Edit note')
  await edit.getByText(/Mostly, yes/).waitFor()
  await button(edit, 'Remove').click()
  await button(edit, 'Undo').click()
  await text(edit, /Ask Research agent/).fill('What about wear?')
  await text(edit, /Ask Research agent/).press('Enter')
  await edit.getByText('Waiting for an answer').waitFor()
  await text(edit, 'Title').fill('Tires for winter')
  await text(edit, 'Note').fill('Revised question')
  const task = dialog(page, 'Add task')
  for (const action of ['Cancel', 'Add task']) {
    await button(edit, 'Make it a task').click()
    assert.equal(await text(task, 'Title').inputValue(), 'Tires for winter')
    assert.equal(await task.getByLabel('Due', { exact: true }).inputValue(), '2026-12-11')
    const body = await text(task, 'Notes').inputValue()
    assert.match(body, /^Revised question\n\nResearch \(Research agent\):\nAll-seasons/)
    assert.match(body, /Q: Would all-weather[\s\S]+A \(Research agent\): Mostly, yes/)
    assert.match(body, /Q: What about wear\?\n\(no answer yet\)/)
    await button(task, action).click()
    if (action === 'Cancel') await card(page, 'Tires for winter').getByText('Revised question').click()
  }
  const tires = card(page, 'Tires for winter')
  await tires.waitFor({ state: 'hidden' })
  await button(page, 'Undo').click()
  await tires.getByText('Waiting for an answer').waitFor()
  await text(tires, /Ask Research agent/).fill('Any other options?')
  await button(tires, /^Ask/).click()
  await tires.getByText(/3 follow-ups/).waitFor()
  await tires.getByText('Revised question').click()
  await edit.getByText('Any other options?').waitFor()
  await button(edit, 'Cancel').click()
  await tab(page, 'Today').click()
  assert.equal(await button(page, 'Answer ready').count(), 0)
  await page.close()
}

async function multiple(open, width) {
  const before = fixture(`
    import { mockNotes as stock } from '/src/data/mock.ts?stock'
    export const mockNotes = now => stock(now).map(n => n.id === 'n4' ?
      { ...n, researchSource: 'Research agent', findings: 'Compare installers.', researchedAt: now.toISOString() } : n)
  `)
  const { page } = await open({ width, theme: 'light', before })
  await button(page, '2 research updates').click()
  await page.getByText('New answer', { exact: true }).waitFor()
  await page.getByText('New findings', { exact: true }).waitFor()
  await page.keyboard.press('/')
  await page.getByRole('combobox', { name: 'Search everything' }).fill('Winter tires')
  await page.getByRole('option', { name: /^Winter tires/ }).click()
  const edit = dialog(page, 'Edit note')
  await edit.getByText(/Mostly, yes/).waitFor()
  await button(edit, 'Cancel').click()
  assert.equal(await page.getByText('New answer', { exact: true }).count(), 0)
  await tab(page, 'Today').click()
  await button(page, 'Research ready').click()
  await edit.getByText('Compare installers.').waitFor()
  await button(edit, 'Delete').click()
  await button(page.getByRole('alertdialog'), 'Delete').click()
  assert.equal(await card(page, 'Heat pump or new furnace?').count(), 0)
  await page.close()
}

if (process.argv.includes('--notes')) {
  for (const version of ['baseline', 'current']) {
    await withDemo(version, async (open) => {
      for (const width of [390, 1216]) {
        for (const check of [capture, research, multiple]) {
          await check(open, width)
          console.log(version, width, check.name)
        }
      }
    })
  }
}

if (process.argv.includes('--layout')) {
  await withDemo('current', async (open) => {
    const { news } = await samples(open)
    for (const width of [375, 430, 899, 900, 1440]) {
      const phone = width < 900
      const { page } = await open({ width, theme: 'light', before: editions(news) })
      await visit(page, 'Briefings')
      const last = button(page, /This week at home/)
      await last.scrollIntoViewIfNeeded()
      const row = await last.boundingBox()
      assert.ok(row.height >= 44 && row.x >= 0 && row.x + row.width <= width)
      if (phone) {
        assert.ok(row.y + row.height <= (await main(page).boundingBox()).y)
        await last.tap()
      } else {
        await last.focus()
        await last.press('Enter')
      }
      const body = frame(page).getByText(/A filter change/)
      await body.waitFor()
      await page.emulateMedia({ colorScheme: 'dark' })
      await body.waitFor()
      if (phone) await button(page, 'Back').tap()
      await visit(page, 'Notes')
      const input = text(page, 'Quick capture note')
      await input.fill('Keep this draft')
      await page.emulateMedia({ colorScheme: 'light' })
      assert.equal(await input.inputValue(), 'Keep this draft')
      await noOverflow(page)
      const final = card(page, 'Gift ideas for Mom')
      await final.scrollIntoViewIfNeeded()
      if (phone) await final.getByRole('button').tap()
      else await final.getByRole('button').press('Enter')
      await dialog(page, 'Edit note').waitFor()
      await page.close()
      console.log(width, 'last rows, theme and layout')
    }
  })
}

// Search sits before + on every phone header with both.
async function headerOrder(open, theme) {
  const { page } = await open({ width: 390, theme })
  for (const [name, add] of [
    ['Today', /^Add/],
    ['Tasks', 'Add task'],
    ['Notes', 'New note'],
  ]) {
    if (name !== 'Today') await visit(page, name)
    const search = await button(page, 'Search').first().boundingBox()
    const plus = await page.locator('header').getByRole('button', { name: add }).boundingBox()
    assert.ok(search.x + search.width <= plus.x, name + ': Search comes before +')
    for (const box of [search, plus]) assert.ok(box.width >= 44 && box.height >= 44, name + ': 44px targets')
  }
  await noOverflow(page)
  await page.screenshot({ path: output + '/notes-header-390-' + theme + '.png' })
  await page.close()
}

const layoutOf = (page) =>
  page.getByRole('article').evaluateAll((nodes) =>
    nodes.map((el) => {
      const { x, y, width, height } = el.getBoundingClientRect()
      // The card's own content, so a stretched card shows up as spare height.
      const last = el.lastElementChild.getBoundingClientRect()
      const spare = y + height - last.bottom - parseFloat(getComputedStyle(el).paddingBottom)
      return { name: el.getAttribute('aria-label'), x, y, width, height, bottom: y + height, spare }
    }),
  )

function checkColumns(cards, theme) {
  const lefts = [...new Set(cards.map((c) => Math.round(c.x)))]
  assert.equal(lefts.length, 2, 'two columns')
  for (const box of cards) assert.ok(box.spare < 3, box.name + ' is stretched in ' + theme)
  for (const x of lefts) {
    const column = cards.filter((c) => Math.round(c.x) === x)
    column.slice(1).forEach((box, i) => {
      const gap = box.y - column[i].bottom
      assert.ok(gap > 12 && gap < 16, 'even gap above ' + box.name + ', got ' + gap)
    })
  }
  cards.slice(1).forEach((box, i) => assert.ok(box.y > cards[i].y - 25, box.name + ' keeps its place in the list'))
}

async function columns(open, width, theme) {
  const { page } = await open({ width, theme })
  await visit(page, 'Notes')
  const cards = page.getByRole('article')
  await cards.last().waitFor()
  const all = await layoutOf(page)
  checkColumns(all, theme)
  await page.screenshot({ path: output + '/notes-columns-' + width + '-' + theme + '.png' })

  // Tab visits the cards in list order.
  await cards.first().getByRole('button').first().focus()
  const visited = [all[0].name]
  for (let i = 0; i < 60 && visited.length < all.length; i++) {
    await page.keyboard.press(process.env.BROWSER === 'webkit' ? 'Alt+Tab' : 'Tab')
    const name = await page.evaluate(() => document.activeElement.closest('article')?.getAttribute('aria-label'))
    if (name && name !== visited.at(-1)) visited.push(name)
  }
  assert.deepEqual(
    visited,
    all.map((c) => c.name),
  )

  // Asking a question makes its card taller, and the cards below move down.
  const ask = text(page, /Ask Research agent/).first()
  await ask.fill('A question long enough to change the card?')
  await ask.press('Enter')
  await page.getByText('Waiting for an answer').first().waitFor()
  checkColumns(await layoutOf(page), theme)

  const filters = page.getByRole('group', { name: 'Filter notes' })
  assert.equal(await filters.getByRole('button', { pressed: true }).count(), 1)
  await button(filters, /^Scratch/).click()
  assert.equal(await button(filters, /^Scratch/).getAttribute('aria-pressed'), 'true')
  checkColumns(await layoutOf(page), theme)
  await button(filters, /^All/).click()
  checkColumns(await layoutOf(page), theme)

  // Crossing the phone breakpoint and back.
  await page.setViewportSize({ width: 390, height: 844 })
  await main(page).getByRole('button', { name: /^More/ }).waitFor()
  await noOverflow(page)
  const phone = await layoutOf(page)
  assert.equal(new Set(phone.map((c) => c.x)).size, 1, 'one column on the phone')
  phone.slice(1).forEach((box, i) => assert.ok(box.y >= phone[i].bottom, 'phone cards never overlap'))
  await page.setViewportSize({ width, height: 844 })
  await main(page)
    .getByRole('button', { name: /^Notes/ })
    .waitFor()
  checkColumns(await layoutOf(page), theme)
  await noOverflow(page)
  await cards.last().getByRole('button').first().press('Enter')
  await dialog(page, 'Edit note').waitFor()
  await page.close()
}

if (process.argv.includes('--columns')) {
  await withDemo('current', async (open) => {
    for (const theme of ['light', 'dark']) {
      await headerOrder(open, theme)
      for (const width of [1000, 1440]) {
        await columns(open, width, theme)
        console.log(width, theme, 'note columns')
      }
    }
  })
}
