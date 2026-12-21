// Rendered hit areas include CSS extensions and exclude pixels owned by adjacent rows.
// Use both versions to distinguish regressions from pre-existing shortfalls.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const failures = new Set()
const button = (root, name) => root.getByRole('button', { name, exact: true })

async function target(locator, version, width, label) {
  const [w, h] = await locator.evaluate((el) => {
    const box = el.getBoundingClientRect()
    const x = Math.floor(box.x + box.width / 2) + 0.5
    const y = Math.floor(box.y + box.height / 2) + 0.5
    const hit = (dx, dy) => el.contains(document.elementFromPoint(x + dx, y + dy))
    function span(vertical) {
      if (!hit(0, 0)) return 0
      let pixels = 1
      for (const sign of [-1, 1]) {
        for (let d = 1; d < 44; d++) {
          if (!hit(vertical ? 0 : d * sign, vertical ? d * sign : 0)) break
          pixels++
        }
      }
      return Math.min(44, pixels)
    }
    return [span(false), span(true)]
  })
  console.log(version, width, label, w, h, '(capped at 44)')
  if (version === 'current' && Math.min(w, h) < 44) failures.add(label)
}

for (const version of ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    const { page } = await open({ width: 375, theme: 'light' })
    const main = page.getByRole('navigation', { name: 'Main' })
    for (const width of [375, 390, 430]) {
      await page.setViewportSize({ width, height: 844 })
      await button(main, 'Tasks').tap()
      const rescue = button(page, version === 'baseline' ? 'Move to Today' : 'Move to today')
      await target(rescue, version, width, 'Move to Today')
      if (width === 375) {
        const box = await rescue.boundingBox()
        const x = Math.floor(box.x + box.width / 2)
        const y = Math.floor(box.y + box.height / 2) + 20
        await page.touchscreen.tap(x, y)
        const undo = button(page, 'Undo')
        const moved = await undo.isVisible()
        console.log(version, 'tap', x, y, 'Undo shown', moved)
        if (!moved) failures.add('Move to Today edge tap')
        else await undo.click()
      }
      await button(main, /^Briefings/).tap()
      await target(button(page, 'News'), version, width, 'News')
      const strip = await page.getByRole('group', { name: 'Category' }).boundingBox()
      console.log(version, width, 'category strip', strip.x, strip.width)
      if (strip.x < 0 || strip.x + strip.width > width) failures.add('Category strip outside viewport')
    }
    await page.close()
  })
}

assert.deepEqual([...failures], [], 'Check the hit area and category strip bounds')
