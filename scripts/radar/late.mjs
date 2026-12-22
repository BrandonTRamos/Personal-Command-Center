// Late means one thing: Today and Tasks agree, late rows say how late, and High is amber, not red.
// Runs in Light and Dark at 390, 1000 and 1440px. Screenshots go to RADAR_OUTPUT or .superpowers/late.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const out = process.env.RADAR_OUTPUT || '.superpowers/late'
const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' })
const heading = (page, name) => page.getByRole('heading', { name, exact: true })

// Text contrast against the nearest background behind it, both resolved to sRGB by a canvas.
const contrast = (locator) =>
  locator.evaluate((el) => {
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
    let behind = el
    while (getComputedStyle(behind).backgroundColor === 'rgba(0, 0, 0, 0)') behind = behind.parentElement
    const { color } = getComputedStyle(el)
    const { backgroundColor } = getComputedStyle(behind)
    const [low, high] = [luminance(color), luminance(backgroundColor)].sort((a, b) => a - b)
    return (high + 0.05) / (low + 0.05)
  })

async function readable(locator, label) {
  const ratio = await contrast(locator)
  assert.ok(ratio >= 4.5, `${label} contrast ${ratio.toFixed(2)}`)
}

// Every group's name and count stand on the page above the card, and only Late's name is red.
async function headings(page) {
  const found = await page.getByRole('heading', { level: 2, name: / · \d+$/ }).evaluateAll((all) => {
    const behind = (el) => {
      while (getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)') el = el.parentElement
      return getComputedStyle(el).backgroundColor
    }
    const rows = [...document.querySelectorAll('.task-row, .tb-row')]
    return all.map((h) => {
      const words = document.createRange()
      words.selectNodeContents(h)
      const { bottom, width } = words.getBoundingClientRect()
      const first = rows.find((row) => row.getBoundingClientRect().top > h.getBoundingClientRect().top)
      return {
        name: h.getAttribute('aria-label'),
        onCard: behind(h) === behind(first),
        gap: first.getBoundingClientRect().top - bottom,
        width,
        color: getComputedStyle(h).color,
        countColor: getComputedStyle(h.querySelector('span')).color,
      }
    })
  })
  const [late, ...others] = found
  assert.equal(late.name, 'Late · 2')
  assert.ok(others.length >= 2, 'Today and Tomorrow have headings too')
  for (const { name, onCard, gap, width } of found) {
    assert.equal(onCard, false, `${name} is inside its card`)
    assert.ok(gap >= 0, `${name} overlaps its first task by ${-gap}px`)
    assert.ok(width < 200, `${name} has its count beside it`)
  }
  const [r, g, b] = late.color.match(/\d+/g).map(Number)
  assert.ok(r > g + 60 && r > b + 60, `Late's name is red, not ${late.color}`)
  for (const other of others) assert.notEqual(other.color, late.color, `${other.name} is not red`)
  assert.notEqual(late.countColor, late.color, "Late's count is not red")
}

await mkdir(out, { recursive: true })
await withDemo('current', async (open) => {
  for (const theme of ['light', 'dark']) {
    for (const width of [390, 1000, 1440]) {
      const { page } = await open({ width, theme })
      if (width === 1440) await page.setViewportSize({ width, height: 900 })
      const phone = width < 900
      const main = page.getByRole('main')
      const shot = (name) =>
        page.screenshot({ path: `${out}/${name}-${width}-${theme}-${process.env.BROWSER || 'chromium'}.png` })
      const fits = async (name) =>
        assert.ok(
          await main.evaluate((el) => el.scrollWidth <= el.clientWidth && document.body.scrollWidth <= innerWidth),
          `${name} scrolls sideways at ${width}`,
        )
      const row = (title) => page.locator('.row, .tb-row').filter({ has: button(page, new RegExp('^' + title)) })
      const lateRows = async () => {
        assert.match(
          await row('Renew car registration').innerText(),
          /High[\s\S]*2 days late\s*, due Wednesday, December 9/,
        )
        assert.match(await row('Take vitamins').innerText(), /since 8 AM\s*, due Friday, December 11 at 8 AM/)
      }

      await main.getByText('3 tasks due', { exact: true }).waitFor()
      await button(page, '2 late').waitFor()
      await lateRows()
      await readable(row('Renew car registration').getByText('High', { exact: true }), 'Today High label')
      await fits('Today')
      await row('Take vitamins').scrollIntoViewIfNeeded()
      await shot('today')

      await button(page.getByRole('navigation', { name: 'Main' }), /^Tasks/).click()
      await heading(page, 'Late · 2').waitFor()
      await heading(page, 'Today · 2').waitFor()
      await main.getByText('11 open · 2 late · 2 waiting').waitFor()
      assert.equal(await main.getByText(/overdue/i).count(), 0)
      assert.equal(await main.getByText('Normal', { exact: true }).count(), 0, 'rows never say Normal')
      await lateRows()
      await readable(row('Renew car registration').getByText('High', { exact: true }), 'Tasks High label')
      await headings(page)
      await readable(heading(page, 'Late · 2'), 'Late heading')
      await readable(heading(page, 'Late · 2').locator('span'), 'Late count')
      await fits('Tasks')
      await heading(page, 'Late · 2').scrollIntoViewIfNeeded()
      await shot('tasks')

      if (phone) {
        const chip = button(page.getByRole('group', { name: 'Filter tasks' }), 'High')
        await readable(chip, 'High chip')
        await chip.click()
        await readable(chip, 'Selected High chip')
        await shot('tasks-high')
        await button(page, 'All').click()
        // Only the task from an earlier day moves; the one already due today stays late, so the button goes.
        await button(page, 'Move to today').click()
        await heading(page, 'Late · 1').waitFor()
        await heading(page, 'Today · 3').waitFor()
        assert.equal(await button(page, 'Move to today').count(), 0)
        await button(page, 'Undo').click()
        await heading(page, 'Late · 2').waitFor()
        assert.match(await row('Renew car registration').innerText(), /2 days late/)
      }
      await page.close()
      console.log(process.env.BROWSER || 'chromium', theme, width, 'late OK')
    }
  }
})
