import assert from 'node:assert/strict'
import { PNG } from 'pngjs'
import { withDemo } from './demo.mjs'

// Compare actual pixels to a flat rendering of the same stripes. WebKit
// accepts SVG backdrop syntax even though it cannot render that distortion.
async function checkRim(page, nav) {
  const style = await page.addStyleTag({
    content:
      '.screen > * { visibility: hidden !important } .screen { background: repeating-linear-gradient(0deg, white 0 4px, black 4px 8px) }',
  })
  const filter = nav.locator('feDisplacementMap')
  await page.waitForFunction(() => document.querySelector('feImage').hasAttribute('href'))
  const sample = async () => {
    const { data, width, height } = PNG.sync.read(await nav.screenshot())
    // Between Calendar and Tasks, away from the lens, shadows and icons.
    return Array.from({ length: height }, (_, y) => data[4 * (width * y + Math.round(width * 0.4))])
  }
  const bent = await sample()
  await filter.evaluate((el) => el.setAttribute('scale', '0'))
  const flat = await sample()
  await filter.evaluate((el) => el.setAttribute('scale', '10'))
  await style.evaluate((el) => el.remove())
  const difference = bent.map((value, i) => Math.abs(value - flat[i]))
  assert.ok(Math.max(...difference.slice(0, 14)) > 40, 'top edge bends the page')
  assert.ok(Math.max(...difference.slice(-14)) > 40, 'bottom edge bends the page')
  assert.ok(Math.max(...difference.slice(20, -20)) < 5, 'middle stays aligned')
  const centre = bent.slice(20, -20)
  assert.ok(Math.max(...centre) - Math.min(...centre) > 45, 'stripes show through the glass')
}

await withDemo('current', async (open) => {
  for (const theme of ['light', 'dark']) {
    const { page } = await open({ width: 390, theme, motion: theme === 'light' })
    const nav = page.getByRole('navigation', { name: 'Main' })
    const tabs = nav.getByRole('button')
    await checkRim(page, nav)
    const dragging = page.locator('.tabbar[data-dragging] .tab-lens')
    const selected = () => nav.locator('[aria-current="page"]').innerText()
    const centre = async (index) => {
      const box = await tabs.nth(index).boundingBox()
      return [box.x + box.width / 2, box.y + box.height / 2]
    }
    const [x, y] = await centre(1)
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 150)
    await page.mouse.up()
    assert.equal(await selected(), 'Today')
    await page.mouse.move(...(await centre(0)))
    await page.mouse.down()
    await page.mouse.move(...(await centre(2)), { steps: 6 })
    await dragging.waitFor()
    assert.equal(await selected(), 'Today')
    const lens = await nav.locator('.tab-lens').boundingBox()
    assert.ok(Math.abs(lens.x + lens.width / 2 - (await centre(2))[0]) < 1)
    await page.mouse.up()
    assert.equal(await selected(), 'Tasks')
    await page.mouse.down()
    await page.mouse.move(...(await centre(1)), { steps: 4 })
    await dragging.waitFor()
    await tabs.nth(2).evaluate((button) => button.releasePointerCapture(1))
    await page.mouse.move(...(await centre(0)))
    await dragging.waitFor({ state: 'detached' })
    await page.mouse.up()
    assert.equal(await selected(), 'Tasks')
    await tabs.nth(1).tap()
    assert.equal(await selected(), 'Calendar')
    await tabs.first().press('Enter')
    assert.equal(await selected(), 'Today')
    if (page.context().browser().browserType().name() === 'chromium') {
      const session = await page.context().newCDPSession(page)
      const touch = (type, left) =>
        session.send('Input.dispatchTouchEvent', {
          type,
          touchPoints: left === undefined ? [] : [{ x: left, y }],
        })
      await touch('touchStart', x)
      await touch('touchMove', 380)
      await dragging.waitFor()
      await touch('touchCancel')
      await dragging.waitFor({ state: 'detached' })
      assert.equal(await selected(), 'Today')
      await tabs.nth(1).dispatchEvent('click', { detail: 1 })
      assert.equal(await selected(), 'Calendar')
      await touch('touchStart', x)
      await touch('touchMove', 385)
      await touch('touchEnd')
      assert.match(await selected(), /^More/)
      await session.send('Emulation.setEmulatedMedia', {
        features: [
          { name: 'prefers-reduced-transparency', value: 'reduce' },
          { name: 'prefers-color-scheme', value: theme },
          { name: 'prefers-reduced-motion', value: 'reduce' },
        ],
      })
      await page.waitForFunction(
        () => getComputedStyle(document.querySelector('.tabbar'), '::before').display === 'none',
      )
      assert.equal(await nav.evaluate((el) => el.style.getPropertyValue('--refraction')), '')
      assert.equal(
        await nav.locator('.tab-lens').evaluate((el) => getComputedStyle(el).backgroundColor),
        theme === 'light' ? 'rgb(230, 236, 239)' : 'rgb(37, 48, 57)',
      )
    }
    await page.close()
  }
})
