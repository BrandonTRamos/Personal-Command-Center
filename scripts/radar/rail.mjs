// The desktop rail: names and counts at 1200px and wider, icons and dots below, and every page fitting beside it.
// Runs in Light and Dark. Screenshots go to RADAR_OUTPUT or .superpowers/rail.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const out = process.env.RADAR_OUTPUT || '.superpowers/rail'
const engine = process.env.BROWSER || 'chromium'
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' })
const PAGES = ['Today', 'Calendar', 'Tasks', 'Briefings', 'Notes', 'House', 'Orders', 'Net worth', 'AWS']
const COUNTS = {
  'Tasks, 2 late': '2',
  'Briefings, 2 unread': '2',
  'Notes, 1 with new research or answers': '1',
  'Orders, 1 late': '1 late',
  'AWS, 1 failed': '1 failed',
}

// A colour's contrast with the first solid background behind it, both resolved to sRGB by a canvas.
const contrast = (locator, property) =>
  locator.evaluate((el, prop) => {
    const context = Object.assign(document.createElement('canvas'), {
      width: 1,
      height: 1,
    }).getContext('2d')
    const luminance = (color) => {
      context.fillStyle = color
      context.fillRect(0, 0, 1, 1)
      const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].map((v) => {
        const c = v / 255
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    let behind = el.parentElement
    while (getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') behind = behind.parentElement
    const pair = [getComputedStyle(el)[prop], getComputedStyle(behind).backgroundColor].map(luminance)
    return (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05)
  }, property)

await mkdir(out, { recursive: true })
await withDemo('current', async (open) => {
  for (const theme of ['light', 'dark']) {
    for (const width of [900, 1000, 1199, 1200, 1440]) {
      const { page } = await open({ width, theme })
      const size = (height) => page.setViewportSize({ width, height })
      await size(width === 1440 ? 900 : 844)
      const wide = width >= 1200
      const rail = page.getByRole('complementary', { name: 'Command Center' })
      const nav = page.getByRole('navigation', { name: 'Main' })
      const heading = (name) => page.getByRole('heading', { name, exact: true })

      assert.equal((await rail.boundingBox()).width, wide ? 196 : 84)
      for (const [name, text] of Object.entries(COUNTS)) {
        const tab = button(nav, name)
        await tab.waitFor()
        const count = tab.locator('.rail-count')
        assert.equal(await count.textContent(), text)
        const box = await count.boundingBox()
        if (!wide) assert.deepEqual([box.width, box.height], [7, 7], `${name} is a dot`)
        const ratio = await contrast(count, wide ? 'color' : 'backgroundColor')
        assert.ok(ratio >= (wide ? 4.5 : 3), `${name} contrast ${ratio.toFixed(2)}`)
      }
      for (const name of ['Today', 'Calendar', 'House', 'Net worth']) await button(nav, name).waitFor()
      assert.equal(await rail.getByRole('combobox').count(), 0, 'Appearance is in Settings only')
      assert.doesNotMatch(await rail.innerText(), /\$/)

      const visible = (el) => getComputedStyle(el).opacity === '1'
      const name = button(nav, 'House').getByText('House', { exact: true })
      await page.mouse.move(width / 2, 5)
      assert.equal(await name.evaluate(visible), wide)
      await button(nav, 'House').hover()
      assert.ok(await name.evaluate(visible))
      const status = rail.getByText('Sync calendars now · Demo data, not synced')
      assert.equal(await rail.getByText('Demo data', { exact: true }).isVisible(), wide)
      assert.equal(await status.evaluate(visible), false)
      await button(rail, 'Sync calendars now').hover()
      assert.ok(await status.evaluate(visible))
      assert.ok((await status.boundingBox()).x >= (wide ? 192 : 84))

      // Every control stays reachable and full size in a short window.
      await size(500)
      for (const target of await rail.getByRole('button').all()) {
        await target.scrollIntoViewIfNeeded()
        const box = await target.boundingBox()
        assert.ok(box.width >= 44 && box.height >= 44 && box.y >= -1 && box.y + box.height <= 501)
        if (wide) assert.ok(await target.evaluate((el) => el.scrollWidth <= el.clientWidth))
      }
      await size(width === 1440 ? 900 : 844)

      for (const title of PAGES) {
        await button(nav, new RegExp('^' + title)).click()
        await page.locator('[data-tab-loading]').waitFor({ state: 'detached' })
        await page.locator('main h1').first().waitFor()
        const outside = await page.locator('main').evaluate((el) => {
          const scrolls = (x) =>
            x !== el && x.scrollWidth > x.clientWidth && getComputedStyle(x).overflowX !== 'visible'
          const inScroller = (x) => x !== el && (scrolls(x) || inScroller(x.parentElement))
          return [
            ...(el.scrollWidth > el.clientWidth || document.body.scrollWidth > innerWidth ? ['the page'] : []),
            ...[...el.querySelectorAll('h1, button, a, input')]
              .filter((x) => x.getBoundingClientRect().right > innerWidth + 1 && !inScroller(x))
              .map((x) => x.className + ' ' + x.textContent),
          ]
        })
        assert.deepEqual(outside, [], `${title} doesn't fit at ${width}`)
        await page.mouse.move(width / 2, 5)
        await page.screenshot({
          path: `${out}/${title.replace(' ', '-')}-${width}-${theme}-${engine}.png`,
        })
      }

      // The counts are the pages' own, and follow them.
      await button(nav, /^AWS/).click()
      await heading('1 thing needs a look').waitFor()
      await button(nav, /^Orders/).click()
      await page
        .getByText(/· 1 late/)
        .first()
        .waitFor()
      await button(nav, /^Tasks/).click()
      await page.getByText('11 open · 2 late · 2 waiting').waitFor()
      await page
        .locator('.tb-row')
        .filter({ has: button(page, /^Renew car registration/) })
        .getByRole('checkbox')
        .click()
      await button(nav, 'Tasks, 1 late').waitFor()
      await page.close()
      console.log(engine, theme, width, 'rail OK')
    }
  }
})
