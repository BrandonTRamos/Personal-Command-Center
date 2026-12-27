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

// Check what was painted before React had a chance to restore the theme or dismiss the launch screen.
async function startup(open) {
  const { page } = await open({
    width: 390,
    theme: 'dark',
    motion: true,
    before: (tab) =>
      tab.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', {
          get() {
            throw new DOMException('Blocked', 'SecurityError')
          },
        })
        document.addEventListener('readystatechange', () => {
          if (document.readyState !== 'interactive') return
          window.firstTheme = document.documentElement.dataset.theme
          window.launch = document.getElementById('splash').cloneNode(true)
        })
      }),
  })
  assert.equal(
    await page.evaluate(() => window.firstTheme),
    'dark',
    'blocked storage still follows the device at launch',
  )
  // WebKit can draw a magenta rectangle around a moving filter. Check the cause, even on Chromium.
  const moving = await page.evaluate(() => {
    const splash = window.launch
    document.body.append(splash)
    const rotations = splash
      .getAnimations({ subtree: true })
      .filter((animation) => animation.effect.getKeyframes().some((frame) => frame.transform?.includes('rotate')))
    const filters = rotations.flatMap(({ effect: { target } }) =>
      [target, ...target.querySelectorAll('*')].map((el) => getComputedStyle(el).filter),
    )
    splash.remove()
    return filters
  })
  assert.ok(moving.length > 0, 'the launch radar turns with motion enabled')
  assert.deepEqual(
    moving.filter((filter) => filter !== 'none'),
    [],
    'no filters on a rotating launch layer',
  )
  await page.close()
}

// WebKit can leave a whole section blank if the lens misses its local bounds.
// Check each section independently when two share the glass.
async function lensAt(page, box, minimumSections = 1) {
  await page.waitForFunction(
    ({ x, y, minimum }) => {
      const sections = [...document.querySelectorAll('.screen > [data-glass-rim]')]
      return (
        sections.length >= minimum &&
        sections.every((section) => {
          const image = document.getElementById(section.dataset.glassRim)?.querySelector('feImage[href]')
          const rect = section.getBoundingClientRect()
          const style = getComputedStyle(section)
          return (
            image &&
            style.translate !== 'none' &&
            style.filter.includes('#' + section.dataset.glassRim) &&
            Number(image.getAttribute('x')) === x - rect.left &&
            Number(image.getAttribute('y')) === y - rect.top
          )
        })
      )
    },
    { ...box, minimum: minimumSections },
    { timeout: 5000 },
  )
}

async function scrollAndSheets(page, nav) {
  const before = await nav.boundingBox()
  const screen = page.locator('.screen').filter({ has: page.getByRole('heading', { level: 1, name: 'Tasks' }) })
  // Check both inset transitions before scrolling. A pending scroll also refreshes the lens and can
  // hide a missing resize observation when the bar moves without changing size.
  await lensAt(page, before)
  const move = await page.addStyleTag({ content: '.app { --tabbar-gap: 50px }' })
  const moved = await nav.boundingBox()
  assert.ok(moved.y < before.y, 'a larger bottom inset must raise the tab bar')
  await lensAt(page, moved)
  await move.evaluate((el) => el.remove())
  assert.deepEqual(await nav.boundingBox(), before, 'removing the inset restores the bar')
  await lensAt(page, before)

  // Scrolling the inner list alone cannot distinguish a pinned shell from the old 100dvh layout.
  // Give the outer document room to move, as it can during an iPhone bounce.
  const outer = await nav.evaluate((bar) => {
    const spacer = document.createElement('div')
    spacer.style.height = '64px'
    document.body.append(spacer)
    window.scrollTo(0, 40)
    const result = { distance: window.scrollY, top: bar.getBoundingClientRect().top }
    window.scrollTo(0, 0)
    spacer.remove()
    return result
  })
  assert.ok(outer.distance > 0, 'the outer document must actually scroll')
  assert.equal(outer.top, before.y, 'document scroll must leave the tab bar pinned to the viewport')

  const scroll = await screen.evaluate((el) => {
    el.scrollTop = el.scrollHeight
    return el.scrollTop
  })
  assert.ok(scroll > 0, 'the fixture must have enough tasks to scroll')
  assert.deepEqual(await nav.boundingBox(), before, 'scrolling tasks moved the tab bar')
  await screen.evaluate((el) => {
    el.scrollTop = 0
  })
  await button(page.locator('header'), 'Add task').click()
  const sheet = page.getByRole('dialog', { name: 'Add task' })
  await sheet.getByLabel('Repeat', { exact: true }).selectOption('custom')
  // A short viewport exercises a long scrolling sheet, even if the fields get more compact.
  await page.setViewportSize({ width: 375, height: 500 })
  const height = await sheet.evaluate((el) => el.scrollHeight - el.clientHeight)
  assert.ok(height > 0, 'the sheet must overflow')
  assert.match(
    await sheet.evaluate((el) => getComputedStyle(el).overscrollBehaviorY),
    /^(contain|none)$/,
    'sheet scroll stays inside the sheet',
  )
  for (const scrollTop of [0, height]) {
    await sheet.evaluate((el, y) => {
      el.scrollTop = y
    }, scrollTop)
    assert.ok(
      await button(sheet, 'Cancel').evaluate((el) => {
        const r = el.getBoundingClientRect()
        return (
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2))
        )
      }),
      'the last actions remain visible and clickable throughout the sheet',
    )
  }
  await button(sheet, 'Cancel').click()
  await page.setViewportSize({ width: 375, height: 844 })
}

async function accountLabels(page) {
  const periods = page.getByRole('group', { name: 'Period', exact: true })
  await periods.waitFor()
  const choices = await periods.getByRole('button').all()
  assert.ok(choices.length >= 2)
  for (const period of choices) {
    const box = await period.boundingBox()
    assert.ok(box.width >= 44 && box.height >= 44, 'chart period has a full touch target')
  }
  const dates = await page.locator('.nw-chart-dates').boundingBox()
  const labels = await page.locator('.nw-grid-label').all()
  assert.ok(labels.length > 0)
  for (const label of labels) {
    const box = await label.boundingBox()
    assert.ok(box.y + box.height <= dates.y, 'grid labels clear the chart dates')
  }
  const stale = page.getByText(/^Out of date · Updated/).first()
  await stale.waitFor()
  assert.ok(
    await stale.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1),
    'the stale date is not clipped',
  )
  const warning = button(page, /Student loan out of date/)
  await warning.click()
  const dialog = page.getByRole('dialog', { name: 'Student loan' })
  const longName = 'Community college education loan account'
  await dialog.getByLabel('Name', { exact: true }).fill(longName)
  await button(dialog, 'Save').click()
  const text = page.getByText(new RegExp('^' + longName + ' out of date'))
  await text.waitFor()
  assert.ok(
    await text.evaluate((el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1),
    'a long name leaves room for how late the balance is',
  )
  await button(page, 'Hide amounts').click()
  assert.equal(
    await button(page, 'Show amounts').getAttribute('aria-pressed'),
    null,
    'the name describes the next action',
  )
  const summary = page.locator('.nw-change')
  assert.match(await summary.textContent(), /amount hidden/i)
  assert.doesNotMatch(
    await page.locator('.net-worth').textContent(),
    /\$[\d,]/,
    'hidden amounts stay out of the page, including accessible text',
  )
  await page
    .getByRole('heading', { name: 'Net worth', level: 1 })
    .evaluate((el) => (el.closest('.screen').scrollTop = 0))
}

await withDemo('current', async (open) => {
  await startup(open)
  for (const width of process.argv.includes('--short') ? [375] : [375, 390, 430, 899]) {
    const { page } = await open({
      width,
      theme: 'light',
      before:
        width === 375
          ? (tab) => tab.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }))
          : undefined,
    })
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

    if (width === 375) {
      await button(page, 'Snooze').first().tap()
      const cancel = button(page, 'Cancel snooze')
      const size = await cancel.boundingBox()
      assert.ok(size.width >= 44 && size.height >= 44, 'snooze can be cancelled with a fingertip')
      await cancel.tap()
      const bar = await nav.boundingBox()
      await page.locator('.brief').getByRole('checkbox').first().tap()
      await page.locator('.brief-undo').waitFor()
      await page.locator('.today > .day-swipe[data-glass-rim]').waitFor()
      await lensAt(page, bar)
      await page.locator('.screen.today').evaluate((screen, top) => {
        screen.scrollTop += screen.querySelector('.day-swipe').getBoundingClientRect().bottom - top - 20
      }, bar.y)
      await lensAt(page, bar, 2)
    }
    await button(nav, 'Tasks').tap()
    if (width === 375) await scrollAndSheets(page, nav)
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
      if (name === 'Net worth' && width === 375) await accountLabels(page)
      const back = button(page, 'Back to More')
      await hitSquare(back, name + ' Back', inset)
      await back.tap({ position: { x: 22, y: 1 } })
      await more.waitFor()
    }
    console.log(width, 'Back to More passed with top inset', inset)
    await page.close()
  }
})
