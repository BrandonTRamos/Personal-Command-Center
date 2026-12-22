// The look every page shares, on all ten phone pages and nine desktop pages, in Light and Dark: text sizes, weights and
// contrast, one switch, one filter chip, one fill for what's chosen, plain row details, and nothing scrolling sideways.
// On the phone it also checks where every title starts, with and without a safe area, and the header's buttons.
// Settings and a task's details are checked too. The rules are in page-rules.mjs.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'
import {
  chosen,
  contrastProblems,
  controls,
  cutProblems,
  detailProblems,
  headerProblems,
  sidewaysProblems,
  textProblems,
  withLargerText,
} from './page-rules.mjs'

const UNDER_MORE = ['Notes', 'House', 'Orders', 'Net worth', 'AWS']
const PAGES = ['Today', 'Calendar', 'Tasks', 'Briefings', 'More', ...UNDER_MORE]
const problems = new Set()
const fills = { light: new Map(), dark: new Map() }
const looks = { switch: new Map(), chips: new Map() }

async function openPage(page, name, phone) {
  const nav = page.getByRole('navigation', { name: 'Main' })
  if (phone && UNDER_MORE.includes(name)) {
    await nav.getByRole('button', { name: /^More/ }).click()
    await page
      .getByRole('navigation', { name: 'More' })
      .getByRole('button', { name: new RegExp(name) })
      .click()
  } else if (name !== 'Today') await nav.getByRole('button', { name: new RegExp('^' + name) }).click()
  // Desktop Today's title is a greeting, and the desktop week's also names its dates.
  const words = name === 'Today' && !phone ? 'Good morning' : name
  await page.getByRole('heading', { level: 1, name: new RegExp(`^${words}\\b`) }).waitFor()
  if (name === 'House') {
    const start = page.getByRole('button', { name: 'Import 27 maintenance items' })
    if (await start.isVisible()) await start.click()
  }
}

/** With text 25% larger, nothing scrolls sideways and no letter is cut off. */
const largerText = (page, root) =>
  withLargerText(page, async () => [...(await sidewaysProblems(page, root)), ...(await cutProblems(page, root))])

async function setTheme(page, theme) {
  await page.emulateMedia({ colorScheme: theme })
  await page.waitForFunction((want) => getComputedStyle(document.body).colorScheme === want, theme)
}

async function checkControls(page, where, add, root) {
  for (const { name, type, looks: look, small } of await controls(page, root)) {
    looks[type].set(look, [...(looks[type].get(look) ?? []), `${where} ${name}`])
    add('switches and chips', small)
  }
}

/** The sheets with the most switches: Settings, and a task with its waiting, repeat and priority fields. */
async function checkSheets(open, width) {
  const { page } = await open({ width, theme: 'light' })
  page.setDefaultTimeout(10_000)
  const nav = page.getByRole('navigation', { name: 'Main' })
  const sheet = async (name, show) => {
    await show()
    const root = '[role="dialog"], .sheet-panel'
    await page.locator(root).first().waitFor()
    const add = (where, found) => found.forEach((text) => problems.add(`${name}, ${width}px ${where}: ${text}`))
    await checkControls(page, name, add, root)
    add('text', await textProblems(page, root))
    for (const theme of ['light', 'dark']) {
      await setTheme(page, theme)
      add(theme, await contrastProblems(page, root))
      for (const { name: what, fill } of await chosen(page, root)) {
        fills[theme].set(fill, [...(fills[theme].get(fill) ?? []), `${name} ${what}`])
      }
    }
    await setTheme(page, 'light')
    add('with larger text', await largerText(page, root))
    await page.keyboard.press('Escape')
  }
  await sheet('Task details', async () => {
    await nav.getByRole('button', { name: /^Tasks/ }).click()
    await page.getByRole('button', { name: /^Take vitamins/ }).click()
  })
  await sheet('Settings', async () => {
    if (width < 900) await nav.getByRole('button', { name: /^More/ }).click()
    await page.getByRole('button', { name: /Settings$/ }).click()
  })
  await page.close()
}

/** The title starts 28px down, or 8px below the safe area when that's lower. Only Chromium can pretend to have one. */
async function checkHeader(page, add) {
  add('header', await headerProblems(page, 28))
  if (process.env.BROWSER === 'webkit') return
  const cdp = await page.context().newCDPSession(page)
  for (const [inset, top] of [
    [59, 67],
    [0, 28],
  ]) {
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: inset } })
    add(`header with a ${inset}px safe area`, await headerProblems(page, top))
  }
  await cdp.detach()
}

async function checkPages(open, phone, names) {
  const [width, narrow] = phone ? [390, 375] : [1440, 900]
  const { page } = await open({ width, theme: 'light' })
  page.setDefaultTimeout(10_000)
  for (const name of names) {
    if (name === 'More' && !phone) continue
    const add = (where, found) => found.forEach((text) => problems.add(`${name}, ${where}: ${text}`))
    await openPage(page, name, phone)
    add(`${width}px`, await textProblems(page))
    add(`${width}px`, await detailProblems(page))
    // More stays under the full-screen AWS page.
    await checkControls(page, name, add, phone && name === 'AWS' ? '[role="dialog"]' : 'body')
    for (const theme of ['light', 'dark']) {
      await setTheme(page, theme)
      add(`${width}px ${theme}`, await contrastProblems(page))
      for (const { name: what, fill } of await chosen(page)) {
        fills[theme].set(fill, [...(fills[theme].get(fill) ?? []), `${name} ${what}`])
      }
    }
    await setTheme(page, 'light')
    for (const size of [width, narrow]) {
      await page.setViewportSize({ width: size, height: 844 })
      add(`${size}px`, await sidewaysProblems(page))
      if (phone) await checkHeader(page, (where, found) => add(`${size}px ${where}`, found))
      add(`${size}px with larger text`, await largerText(page))
    }
    await page.setViewportSize({ width, height: 844 })
  }
  await page.close()
}

// Six tabs at once, so the check takes well under a minute.
const halves = [PAGES.slice(0, 5), PAGES.slice(5)]
await withDemo('current', (open) =>
  Promise.all([
    ...[true, false].flatMap((phone) => halves.map((names) => checkPages(open, phone, names))),
    ...[390, 1440].map((width) => checkSheets(open, width)),
  ]),
)

for (const [theme, found] of Object.entries(fills)) {
  assert.ok(found.size, 'Found no chosen view, chip or day in ' + theme)
  if (found.size > 1) {
    problems.add(`${theme} has ${found.size} fills for what's chosen: ${JSON.stringify([...found])}`)
  }
  for (const fill of found.keys()) {
    const [r, g, b] = fill.split(',').map(Number)
    if (g > r + 24 && g > b + 24) problems.add(`${theme}: what's chosen is green, ${fill}`)
  }
}
for (const [type, found] of Object.entries(looks)) {
  assert.ok(found.size, 'Found no ' + type)
  if (found.size > 1) problems.add(`${found.size} styles of ${type}: ${JSON.stringify([...found], null, 1)}`)
}
for (const problem of problems) console.error(problem)
assert.equal(problems.size, 0, problems.size + ' problems with the shared look, listed above')
console.log('Shared rules passed on ten phone pages and nine desktop pages')
