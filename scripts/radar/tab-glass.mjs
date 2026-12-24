import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

await withDemo('current', async (open) => {
  for (const theme of ['light', 'dark']) {
    const { page } = await open({ width: 390, theme, motion: theme === 'light' })
    const nav = page.getByRole('navigation', { name: 'Main' })
    const tabs = nav.getByRole('button')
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
    await nav.locator('.tab-lens').waitFor()
    assert.equal(await selected(), 'Today')
    const lens = await nav.locator('.tab-lens').boundingBox()
    assert.ok(Math.abs(lens.x + lens.width / 2 - (await centre(2))[0]) < 1)
    await page.mouse.up()
    assert.equal(await selected(), 'Tasks')
    await page.mouse.down()
    await page.mouse.move(...(await centre(1)), { steps: 4 })
    await nav.locator('.tab-lens').waitFor()
    await tabs.nth(2).evaluate((button) => button.releasePointerCapture(1))
    await page.mouse.move(...(await centre(0)))
    await nav.locator('.tab-lens').waitFor({ state: 'detached' })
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
      await nav.locator('.tab-lens').waitFor()
      await touch('touchCancel')
      await nav.locator('.tab-lens').waitFor({ state: 'detached' })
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
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.tabbar')).backdropFilter === 'none')
      assert.equal(
        await tabs.last().evaluate((el) => getComputedStyle(el).backgroundColor),
        theme === 'light' ? 'rgb(230, 236, 239)' : 'rgb(37, 48, 57)',
      )
    }
    await page.close()
  }
})
