// How Your brief and Up next look, in the running demo: the radar clear of the words, its contacts and progress in the
// part that shows, one filled action, 44px buttons, contrast and focus rings, and long names on one line.
// Fictional data only.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { openInBrief, openUpdates, withDemo } from './demo.mjs'
import { contrastProblems, withLargerText } from './page-rules.mjs'

const output = process.env.RADAR_OUTPUT ?? '.superpowers/brief-look'
await mkdir(output, { recursive: true })

const panel = (page) => page.getByRole('region', { name: 'Your brief' })
const item = (page, text) => panel(page).getByRole('listitem').filter({ hasText: text })

/** What shows of the radar, inside the panel, and every line of words in the panel that it touches. */
const radar = (page) =>
  panel(page).evaluate((el) => {
    const dial = el.querySelector('.today-dial')
    const box = dial.getBoundingClientRect()
    if (!box.width) return { hidden: true, touched: [], contacts: [], ticks: [] }
    const edge = el.getBoundingClientRect()
    // The dial's ticks end 118 of its 240 units from the centre.
    const center = [box.x + box.width / 2, box.y + box.height / 2]
    const reach = (box.height * 118) / 240
    const inside = (r) => r.left >= edge.left && r.right <= edge.right && r.top >= edge.top && r.bottom <= edge.bottom
    const touched = []
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    while (walk.nextNode()) {
      const node = walk.currentNode
      if (!node.data.trim() || node.parentElement.closest('.sr-only, .brief-feedback, svg')) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const r of range.getClientRects()) {
        const dx = Math.max(r.left - center[0], 0, center[0] - r.right)
        const dy = Math.max(r.top - center[1], 0, center[1] - r.bottom)
        if (Math.hypot(dx, dy) < reach) touched.push(node.data.trim())
      }
    }
    const rects = (selector) => [...dial.querySelectorAll(selector)].map((n) => [n, n.getBoundingClientRect()])
    return {
      hidden: false,
      touched,
      contacts: rects('.dial-contact circle').map(([, r]) => inside(r)),
      ticks: rects('path[transform]')
        .filter(([, r]) => inside(r))
        .map(([n]) => getComputedStyle(n).stroke),
    }
  })

async function clearOfWords(open, width) {
  const { page } = await open({ width, theme: 'light' })
  const check = async (where) => {
    const { touched, contacts } = await radar(page)
    assert.deepEqual(touched, [], `${width}px ${where}: the radar is behind words`)
    assert.ok(contacts.every(Boolean), `${width}px ${where}: a contact is past the corner`)
  }
  await check('at normal size')
  await withLargerText(page, () => check('with larger text'))
  if (width < 900) {
    await openInBrief(item(page, 'Which inspection'))
    await check('with the question open')
  }
  await panel(page).getByRole('button', { name: 'Skip this visit' }).click()
  for (let i = 0; i < 2; i++) await panel(page).getByRole('checkbox').first().click()
  await panel(page).getByText('All clear').waitFor()
  await check('All clear')
  await withLargerText(page, () => check('All clear with larger text'))
  await page.close()
}

/** Ten items that need Brandon still show ten contacts, and progress fills the ticks that show. */
async function progress(open, width) {
  const { page } = await open({ width, theme: 'dark', before: (tab) => replaceMock(tab, TEN) })
  const start = await radar(page)
  assert.equal(start.contacts.length, 10)
  assert.ok(start.contacts.every(Boolean), 'Ten contacts in the part that shows')
  assert.equal(new Set(start.ticks).size, 1, 'Nothing is lit before anything is done')
  assert.ok(start.ticks.length > 40, `${start.ticks.length} ticks show`)
  for (let i = 0; i < 5; i++) await panel(page).getByRole('checkbox').first().click()
  const half = await radar(page)
  const lit = half.ticks.filter((stroke) => stroke !== start.ticks[0]).length / half.ticks.length
  assert.ok(Math.abs(lit - 0.5) < 0.05, `Half done lights ${lit.toFixed(2)} of the ticks that show`)
  await page.screenshot({ path: `${output}/half-${width}.png` })
  for (let i = 0; i < 5; i++) await panel(page).getByRole('checkbox').first().click()
  await panel(page).getByText('All clear').waitFor()
  const clear = await radar(page)
  assert.equal(new Set(clear.ticks).size, 1, 'All clear lights every tick')
  assert.notEqual(clear.ticks[0], start.ticks[0])
  await page.close()
}

const fills = (scope) =>
  scope
    .locator('.brief-actions, .brief-answers')
    .locator('a, button, label')
    .evaluateAll((els) =>
      els.map((el) => {
        const { width, height } = el.getBoundingClientRect()
        return { name: el.innerText, fill: getComputedStyle(el).backgroundColor, width, height }
      }),
    )

async function buttons(open, width, theme) {
  const { page } = await open({ width, theme })
  const readable = async (where) =>
    assert.deepEqual(await contrastProblems(page, '.brief'), [], `${width}px ${theme} ${where}`)
  for (const [text, first] of [
    ['Daycare pickup', 'Make task'],
    ['3 emails', 'Open inbox'],
  ]) {
    await openInBrief(item(page, text))
    const found = await fills(item(page, text))
    for (const b of found) assert.ok(b.width >= 44 && b.height >= 44, `${b.name} ${b.width}x${b.height}`)
    assert.equal(found[0].name, first)
    assert.equal(found.filter((b) => b.fill === found[0].fill).length, 1, 'One filled action on ' + text)
  }
  await readable('items')
  await item(page, '3 emails').getByRole('button', { name: 'Snooze', exact: true }).click()
  await readable('Snooze choices')
  // The ring is the panel's own green, also on the filled action.
  await page.keyboard.press('Tab')
  const ring = await page.evaluate(() => {
    const { outlineColor, outlineStyle } = getComputedStyle(document.activeElement)
    return [!!document.activeElement.closest('.brief'), outlineStyle, outlineColor]
  })
  assert.deepEqual(ring, [true, 'solid', 'rgb(119, 237, 189)'])
  await item(page, '3 emails').getByRole('checkbox').click()
  await panel(page).getByRole('button', { name: 'Undo' }).waitFor()
  await readable('Undo')
  await openInBrief(item(page, 'Which inspection'))
  await page.mouse.move(0, 0)
  const answers = await fills(item(page, 'Which inspection'))
  assert.equal(answers.length, 3)
  assert.equal(new Set(answers.map((b) => b.fill)).size, 1, 'Every answer looks the same')
  await openUpdates(panel(page))
  await readable('question and updates')
  await page.screenshot({ path: `${output}/${width}-${theme}.png` })
  await page.close()
}

/** Up next with names too long for the line, with and without Join. */
async function longNames(open, width) {
  const { page } = await open({ width, theme: 'light', before: (tab) => replaceMock(tab, LONG) })
  const next = page.locator('.upnext').first()
  const look = () =>
    next.evaluate((el) => {
      const box = (selector) => el.querySelector(selector)?.getBoundingClientRect()
      const [left, then, title] = ['.upnext-left', '.upnext-then', '.upnext-title'].map(box)
      const time = el.querySelector('.upnext-then > :last-child').getBoundingClientRect()
      const edge = el.getBoundingClientRect()
      return {
        height: edge.height,
        whole: left.right <= edge.right + 1 && time.right <= edge.right + 1 && title.right <= left.left + 1,
        oneLine: Math.abs(left.bottom - then.bottom) < 6,
        apart: left.right <= then.left + 1,
      }
    })
  const at = async (time) => {
    await page.clock.setFixedTime(new Date(`2026-12-11T${time}:00-05:00`))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  }
  const check = async (where, joined) => {
    const seen = await look()
    assert.ok(seen.height >= 44 && seen.whole, `${width}px ${where}: ${JSON.stringify(seen)}`)
    assert.equal(
      seen.oneLine,
      !joined,
      `${width}px ${where}: what follows is on the ${joined ? 'second' : 'same'} line`,
    )
    if (!joined) assert.ok(seen.apart, `${width}px ${where}: what follows is clear of the countdown`)
  }
  await check('on now', false)
  await withLargerText(page, () => check('on now with larger text', false))
  await page.screenshot({ path: `${output}/upnext-${width}.png` })
  await at('10:30')
  await page.getByRole('link', { name: /^Join Zoom/ }).waitFor()
  await check('with Join', true)
  await withLargerText(page, () => check('with Join and larger text', true))
  await page.screenshot({ path: `${output}/upnext-join-${width}.png` })
  // The last event of the day has nothing after it, so its own details take that place.
  await at('13:30')
  await check('last of the day', false)
  await page.close()
}

const TEN = `
  export const mockDecisions = () => []
  export const mockSummaries = () => Array.from({ length: 10 }, (_, i) => ({
    id: 's' + i, date: '2026-12-11', createdAt: '2026-12-11T13:0' + i + ':00.000Z', source: 'Helper', text: 'Item ' + i,
  }))`
const LONG = `
  const event = (id, start, end, title, more) => ({
    id, date: '2026-12-11', time: '', start, end, title, where: 'The long meeting room by the river', calendar: 'Work', allDay: false, ...more,
  })
  export const mockEvents = () => [
    event('a', 570, 620, 'Quarterly planning review with every regional operations lead'),
    event('b', 640, 700, 'Architecture and reliability review for the winter release', { meetingUrl: 'https://zoom.us/j/5551234567' }),
    event('c', 780, 840, 'Early pickup and the winter concert rehearsal at the school'),
  ]`
const replaceMock = (page, body) =>
  page.route('**/src/data/mock.ts', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `export * from '/src/data/mock.ts?original'\n${body}`,
    }),
  )

await withDemo('current', async (open) => {
  await Promise.all([320, 375, 390, 430].map((width) => clearOfWords(open, width)))
  await Promise.all([900, 1000, 1200, 1440].map((width) => clearOfWords(open, width)))
  await Promise.all([progress(open, 390), progress(open, 1440), longNames(open, 375), longNames(open, 390)])
  await Promise.all([longNames(open, 900), longNames(open, 1200), longNames(open, 1440)])
  await Promise.all([390, 1440].flatMap((width) => ['light', 'dark'].map((theme) => buttons(open, width, theme))))
})
console.log('Radar clear of words, contacts and progress in view, one filled action, contrast and Up next passed')
