// Inspect responsive navigation, scrolling and the rendered brand sweep (no animation internals).
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT || '.superpowers/radar'
await mkdir(output, { recursive: true })

async function responsive(open) {
  const { page } = await open({ width: 375, theme: 'light' })
  const main = page.getByRole('navigation', { name: 'Main' })
  const tasks = main.getByRole('button', { name: 'Tasks' })
  await tasks.tap()
  const last = page.getByText('Plan holiday travel', { exact: true })
  await last.evaluate((el) => el.scrollIntoView({ block: 'end' }))
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('span')).some(
      (el) =>
        el.textContent === 'Tasks' &&
        el.getBoundingClientRect().y < 44 &&
        getComputedStyle(el.parentElement).opacity === '1',
    ),
  )
  const row = await last.boundingBox()
  assert.ok(row.y + row.height < (await main.boundingBox()).y)
  await last.tap()
  await page.getByRole('dialog', { name: 'Task details' }).waitFor()
  await page.keyboard.press('Escape')
  for (const width of [375, 430, 899, 900, 901, 1440]) {
    await page.setViewportSize({ width, height: 650 })
    await main.getByRole('button', { name: width < 900 ? /^More/ : 'House' }).waitFor()
    for (const target of await main.getByRole('button').all()) {
      const box = await target.boundingBox()
      assert.ok(box.width >= 44 && box.height >= 44)
    }
    await page.keyboard.press('/')
    const dialog = page.getByRole('dialog', { name: 'Search' })
    await dialog.getByRole('combobox').waitFor()
    await page.keyboard.press('ArrowUp')
    const end = dialog.getByRole('option', { name: /^Settings/ })
    await end.waitFor()
    assert.equal(await end.getAttribute('aria-selected'), 'true')
    await page.waitForFunction(
      (el) => el.getBoundingClientRect().bottom <= innerHeight + 1,
      await end.elementHandle(),
      { timeout: 2500 },
    )
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    assert.ok(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth))
    await page.keyboard.press('Escape')
  }
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  await page.getByRole('dialog', { name: 'Settings' }).waitFor()
  await page.close()
  console.log('Responsive navigation and Search passed')
}

async function sweep(open, theme) {
  const { page } = await open({ width: 1216, theme, motion: true })
  const frame = (name) =>
    page.screenshot({
      clip: { x: 18, y: 20, width: 46, height: 44 },
      path: output + '/mark-' + theme + '-' + name + '.png',
    })
  const start = Date.now()
  for (let n = 0; n <= 4; n++) {
    await page.waitForTimeout(Math.max(0, start + n * 1300 - Date.now()))
    await frame(n)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const still = await frame('reduced')
  await page.waitForTimeout(500)
  assert.ok(still.equals(await frame('held')), 'The reduced-motion mark must stay still')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.waitForTimeout(500)
  assert.ok(!still.equals(await frame('resumed')), 'Sweep resumes when motion is enabled')
  await page.close()
  console.log(theme, 'motion preference changes passed')
}

await withDemo('current', async (open) => {
  await responsive(open)
  await Promise.all(['light', 'dark'].map((theme) => sweep(open, theme)))
})
