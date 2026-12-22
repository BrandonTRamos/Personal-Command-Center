// Complement the integrated centre-line checks with the whole touch square, including corners.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const button = (root, name) => root.getByRole('button', { name, exact: true })

async function hitSquare(control, label, inset = 0) {
  const miss = await control.evaluate((el, edgeInset) => {
    const box = el.getBoundingClientRect()
    const left = box.x + box.width / 2 - 22
    const top = box.y + box.height / 2 - 22
    if (top < edgeInset) return { top, inset: edgeInset }
    for (let x = left + 0.5; x < left + 44; x++) {
      for (let y = top + 0.5; y < top + 44; y++) {
        const hit = document.elementFromPoint(x, y)
        if (!el.contains(hit)) return { x, y, hit: hit?.tagName, text: hit?.innerText?.slice(0, 30) }
      }
    }
    return null
  }, inset)
  assert.equal(miss, null, label + ' misses ' + JSON.stringify(miss))
}

await withDemo('current', async (open) => {
  for (const width of [375, 390, 430, 899]) {
    const { page } = await open({ width, theme: 'light' })
    const nav = page.getByRole('navigation', { name: 'Main' })
    const days = page.getByRole('group', { name: 'Choose day' })
    // The round buttons have no corners to hit.
    for (const name of ['Search', 'Add task']) {
      const { width: w, height: h } = await button(page, name).boundingBox()
      assert.ok(w >= 44 && h >= 44, 'Today ' + name)
    }
    const today = [
      ['Late count', button(page, '2 late')],
      ['Tasks view', button(page, 'Tasks 5')],
      ['Schedule view', button(page, 'Schedule 4')],
      ['Previous day', button(days, 'Previous day')],
      ['Day name', button(days, 'Today')],
      ['Next day', button(days, 'Next day')],
    ]
    for (const [name, control] of today) await hitSquare(control, 'Today ' + name)

    await button(nav, 'Tasks').tap()
    await hitSquare(button(page, 'Move to today'), 'Move to today')
    const first = button(page, /^Renew car registration/)
    await hitSquare(first, 'First late task')
    await first.tap({ position: { x: 20, y: 1 } })
    await page.getByRole('dialog', { name: 'Task details' }).waitFor()
    await page.keyboard.press('Escape')

    await button(nav, /^Briefings/).tap()
    const strip = page.getByRole('group', { name: 'Category' })
    for (const name of ['News', 'Film', 'Social', 'Personal', 'All']) {
      const pill = button(strip, new RegExp('^' + name))
      await pill.scrollIntoViewIfNeeded()
      await hitSquare(pill, name)
      await pill.tap()
      assert.equal(await pill.getAttribute('aria-pressed'), 'true')
      await hitSquare(pill, name + ' selected')
    }
    if (width === 375) {
      // Force horizontal scrolling inside the strip, then reach both ends.
      await strip.getByRole('button').evaluateAll((pills) => {
        for (const pill of pills) pill.style.fontSize = parseFloat(getComputedStyle(pill).fontSize) * 1.25 + 'px'
      })
      assert.ok(await strip.evaluate((el) => el.scrollWidth > el.clientWidth && el.clientWidth <= innerWidth))
      for (const name of ['Personal', 'All']) {
        const pill = button(strip, new RegExp('^' + name))
        await pill.scrollIntoViewIfNeeded()
        await hitSquare(pill, name + ' enlarged')
        await pill.tap()
        assert.equal(await pill.getAttribute('aria-pressed'), 'true')
      }
    }
    console.log(width, 'Tasks and all categories passed')

    const inset = process.env.BROWSER === 'webkit' ? 0 : 59
    if (inset) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: inset, bottom: 48 } })
    }
    await button(nav, /^More/).tap()
    const more = page.getByRole('navigation', { name: 'More' })
    for (const name of ['Notes', 'House', 'Orders', 'Net worth']) {
      await button(more, new RegExp(name)).tap()
      const back = button(page, 'Back to More')
      await hitSquare(back, name + ' Back', inset)
      await back.tap({ position: { x: 22, y: 1 } })
      await more.waitFor()
    }
    console.log(width, 'Back to More passed with top inset', inset)
    await page.close()
  }
})
