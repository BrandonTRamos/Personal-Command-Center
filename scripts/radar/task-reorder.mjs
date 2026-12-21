// Touch drag-and-drop regression check for Today's task card and the Tasks tab (Chromium and WebKit).
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const button = (root, name) => root.getByRole('button', { name, exact: typeof name === 'string' })
const tab = (page, name) =>
  button(page.getByRole('navigation', { name: 'Main' }), new RegExp('^' + name + '\\b')).click()
const heading = (page, name) => page.getByRole('heading', { name, exact: typeof name === 'string' })
const dialog = (page) => page.getByRole('dialog')
const field = (root, name) => root.getByRole('textbox', { name })

const titles = (rows) =>
  rows.evaluateAll((els) => els.map((el) => el.querySelector('.row-open')?.innerText.split('\n')[0].trim() ?? ''))

const heights = (rows) => rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))

async function touchDrag(
  row,
  dy,
  { expectLift = true, dx = 0, steps = 10, inspectMidDrag = false, endEvent = 'touchend' } = {},
) {
  await row.scrollIntoViewIfNeeded()
  return row.evaluate(
    async (el, { deltaX, deltaY, shouldLift, count, inspect, finishType }) => {
      const box = el.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const cy = box.top + box.height / 2
      const hit = document.elementFromPoint(cx, cy)
      const target = hit && el.contains(hit) ? hit : (el.querySelector('.row-open') ?? el)
      const dispatch = (type, x, y) => {
        const touch = { clientX: cx + x, clientY: cy + y }
        const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
          touches: type === 'touchend' || type === 'touchcancel' ? [] : [touch],
          changedTouches: [touch],
        })
        target.dispatchEvent(event)
      }
      dispatch('touchstart', 0, 0)
      if (shouldLift) {
        const deadline = performance.now() + 900
        while (el.getAttribute('data-dragging') !== 'true' && performance.now() < deadline) {
          await new Promise(requestAnimationFrame)
        }
      } else {
        await new Promise((resolve) => setTimeout(resolve, 480))
      }
      const lifted = el.getAttribute('data-dragging') === 'true'
      for (let i = 1; i <= count; i++) {
        dispatch('touchmove', (deltaX * i) / count, (deltaY * i) / count)
        await new Promise(requestAnimationFrame)
      }
      let mid = null
      if (inspect) {
        const siblings = [...(el.parentElement?.children ?? [])]
        mid = {
          dragging: el.getAttribute('data-dragging'),
          transform: el.style.transform,
          swipeRevealed: el.querySelectorAll('.swipe-bg').length,
          shifted: siblings.filter((s) => s !== el && s.style.transform && s.style.transform !== 'translateY(0px)')
            .length,
          transitioned: siblings.filter((s) => s !== el && s.style.transition.includes('transform')).length,
        }
      }
      dispatch(finishType, deltaX, deltaY)
      await new Promise(requestAnimationFrame)
      const after = {
        dragging: el.getAttribute('data-dragging'),
        transform: el.style.transform,
      }
      return { lifted, mid, after }
    },
    { deltaX: dx, deltaY: dy, shouldLift: expectLift, count: steps, inspect: inspectMidDrag, finishType: endEvent },
  )
}

async function touchEarlyMove(row, dy) {
  await row.scrollIntoViewIfNeeded()
  return row.evaluate(async (el, deltaY) => {
    const box = el.getBoundingClientRect()
    const cx = box.left + box.width / 2
    const cy = box.top + box.height / 2
    const hit = document.elementFromPoint(cx, cy)
    const target = hit && el.contains(hit) ? hit : (el.querySelector('.row-open') ?? el)
    const dispatch = (type, y) => {
      const touch = { clientX: cx, clientY: cy + y }
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
        touches: type === 'touchend' ? [] : [touch],
        changedTouches: [touch],
      })
      target.dispatchEvent(event)
    }
    dispatch('touchstart', 0)
    await new Promise((resolve) => setTimeout(resolve, 40))
    // Move past the 8px hold slop before 400ms, then wait past 400ms to confirm the hold timer was cancelled.
    dispatch('touchmove', 20)
    await new Promise((resolve) => setTimeout(resolve, 480))
    const lifted = el.getAttribute('data-dragging') === 'true'
    dispatch('touchmove', deltaY)
    await new Promise(requestAnimationFrame)
    dispatch('touchend', deltaY)
    await new Promise(requestAnimationFrame)
    return { lifted }
  }, dy)
}

async function touchSwipe(row, dx) {
  await row.scrollIntoViewIfNeeded()
  await row.evaluate(async (el, deltaX) => {
    const content = el.querySelector('.swipe-content') ?? el
    const box = content.getBoundingClientRect()
    const cx = box.left + box.width / 2
    const cy = box.top + box.height / 2
    const hit = document.elementFromPoint(cx, cy)
    const target = hit && content.contains(hit) ? hit : content
    const dispatch = (type, x) => {
      const touch = { clientX: cx + x, clientY: cy }
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
        touches: type === 'touchend' ? [] : [touch],
        changedTouches: [touch],
      })
      target.dispatchEvent(event)
    }
    dispatch('touchstart', 0)
    dispatch('touchmove', deltaX / 2)
    await new Promise(requestAnimationFrame)
    dispatch('touchmove', deltaX)
    await new Promise(requestAnimationFrame)
    dispatch('touchend', deltaX)
    await new Promise(requestAnimationFrame)
  }, dx)
}

async function checkTheme(open, theme) {
  const { page } = await open({ width: 390, theme, motion: true })
  try {
    // --- 1. Today's task card: equal and unequal row heights ---
    const todayRows = page.locator('.home-tasks .swipe')
    const initialToday = await titles(todayRows)
    assert.deepEqual(initialToday, [
      'Renew car registration',
      'Reply to inbox flags',
      'Take vitamins',
      'Order groceries',
      'Get quote for fence repair',
    ])

    // Drag second-to-last row down into last position (equal 68px rows), with sideways drift to verify SwipeRow ignores drags
    const dragInfo = await touchDrag(todayRows.nth(3), 180, { dx: 95, inspectMidDrag: true })
    assert.equal(dragInfo.lifted, true, 'long-press lifts row')
    assert.equal(dragInfo.mid.dragging, 'true')
    assert.match(dragInfo.mid.transform, /scale\(1\.02\)/)
    assert.equal(dragInfo.mid.swipeRevealed, 0, 'SwipeRow ignores sideways drift while dragging')
    assert.ok(dragInfo.mid.shifted >= 1, 'neighbor shifts during drag')
    assert.ok(dragInfo.mid.transitioned >= 1, 'neighbors animate with transition')
    assert.equal(dragInfo.after.dragging, null, 'dragging state clears on drop')
    assert.equal(dragInfo.after.transform, '', 'inline transform clears on drop')
    assert.equal(await dialog(page).count(), 0, 'release after drag does not open task sheet')
    assert.deepEqual(await titles(todayRows), [
      'Renew car registration',
      'Reply to inbox flags',
      'Take vitamins',
      'Get quote for fence repair',
      'Order groceries',
    ])

    // Drag last row all the way up to first position (above taller 80px row)
    await touchDrag(todayRows.nth(4), -400)
    assert.deepEqual(await titles(todayRows), [
      'Order groceries',
      'Renew car registration',
      'Reply to inbox flags',
      'Take vitamins',
      'Get quote for fence repair',
    ])

    // Drag taller row (Renew car registration) down to last position
    await touchDrag(todayRows.nth(1), 400)
    assert.deepEqual(await titles(todayRows), [
      'Order groceries',
      'Reply to inbox flags',
      'Take vitamins',
      'Get quote for fence repair',
      'Renew car registration',
    ])

    // Immediate click after drag is swallowed; a tap after the 400ms guard opens the task sheet
    await button(page, /^Order groceries/).click()
    assert.equal(await dialog(page).count(), 0, 'immediate click after drag is swallowed')
    await page.waitForTimeout(450)

    // Make a task much taller by giving it a multi-line title, then drag it up to first and down to last
    await button(page, /^Order groceries/).click()
    await dialog(page).waitFor({ state: 'visible' })
    const tallTitle =
      'Order groceries with extra long multi-line title for unequal row height verification across moves'
    await field(dialog(page), 'Title').fill(tallTitle)
    await button(dialog(page), 'Save').click()
    await dialog(page).waitFor({ state: 'hidden' })

    const tallHeights = await heights(todayRows)
    assert.ok(tallHeights[0] > tallHeights[1] + 15, 'edited row is noticeably taller than its neighbor')

    // Drag tall first row down one slot (0.75 * neighbor height), then down to last
    await touchDrag(todayRows.nth(0), Math.round(tallHeights[1] * 0.75))
    assert.equal((await titles(todayRows))[1], tallTitle, 'tall row swaps down one slot')
    await touchDrag(todayRows.nth(1), 400)
    assert.equal((await titles(todayRows))[4], tallTitle, 'tall row moves down into last slot')

    // Drag tall last row up one slot (0.75 * neighbor height), then up to first
    const heightsBeforeUp = await heights(todayRows)
    await touchDrag(todayRows.nth(4), -Math.round(heightsBeforeUp[3] * 0.75))
    assert.equal((await titles(todayRows))[3], tallTitle, 'tall row swaps up one slot')
    await touchDrag(todayRows.nth(3), -400)
    assert.equal((await titles(todayRows))[0], tallTitle, 'tall row moves up into first slot')

    // Verify touchcancel cleans up dragging state and inline transforms cleanly
    const beforeCancel = await titles(todayRows)
    const cancelHeights = await heights(todayRows)
    const cancelledDrag = await touchDrag(todayRows.nth(0), Math.round(cancelHeights[1] * 0.75), {
      endEvent: 'touchcancel',
    })
    assert.equal(cancelledDrag.lifted, true)
    assert.equal(cancelledDrag.after.dragging, null, 'touchcancel clears dragging state')
    assert.equal(cancelledDrag.after.transform, '', 'touchcancel clears inline transform')
    if ((await titles(todayRows))[0] !== beforeCancel[0]) {
      await touchDrag(todayRows.nth(1), -Math.round(cancelHeights[1] * 0.75))
    }

    // Verify task identity after moves: tapping after the swallow window opens the exact moved task
    await page.waitForTimeout(450)
    await button(page, new RegExp('^' + tallTitle.slice(0, 20))).click()
    await dialog(page).waitFor({ state: 'visible' })
    assert.equal(await field(dialog(page), 'Title').inputValue(), tallTitle)
    await field(dialog(page), 'Title').fill('Order groceries')
    await button(dialog(page), 'Save').click()
    await dialog(page).waitFor({ state: 'hidden' })

    // Verify horizontal swipe right (Done + Undo) still works on Today
    await touchSwipe(todayRows.nth(1), 110)
    await button(page, 'Undo').waitFor({ state: 'visible' })
    await button(page, 'Undo').click()
    await button(page, /^Reply to inbox flags/).waitFor({ state: 'visible' })

    // Verify moving > 8px before 400ms cancels the hold timer even when held past 400ms
    const beforeSlop = await titles(todayRows)
    const earlyMove = await touchEarlyMove(todayRows.nth(0), 140)
    assert.equal(earlyMove.lifted, false, 'early move cancels long-press even after 400ms')
    assert.deepEqual(await titles(todayRows), beforeSlop)

    // --- 2. Tasks tab: 2-row group (Tomorrow, 61px vs 60px) and 3-row group (Today) ---
    await tab(page, 'Tasks')
    await heading(page, /^Tomorrow/).waitFor({ state: 'visible' })

    const tomorrowPanel = page.locator('section.task-panel', { has: heading(page, /^Tomorrow/) })
    const tomorrowRows = tomorrowPanel.locator('.swipe')
    const tomorrowBefore = await titles(tomorrowRows)
    assert.deepEqual(tomorrowBefore, ['Prep vendor demo questions', 'Submit daycare form'])

    // Core reproduction: drag second-to-last (row 0, 61px) into last (row 1, 60px)
    await touchDrag(tomorrowRows.nth(0), 120)
    assert.deepEqual(await titles(tomorrowRows), ['Submit daycare form', 'Prep vendor demo questions'])

    // Drag last (row 1) up into first (row 0)
    await touchDrag(tomorrowRows.nth(1), -120)
    assert.deepEqual(await titles(tomorrowRows), ['Prep vendor demo questions', 'Submit daycare form'])

    // Drag row 0 down again and verify sortOrder persists across tab switches
    await touchDrag(tomorrowRows.nth(0), 120)
    assert.deepEqual(await titles(tomorrowRows), ['Submit daycare form', 'Prep vendor demo questions'])
    await tab(page, 'Today')
    await tab(page, 'Tasks')
    await heading(page, /^Tomorrow/).waitFor({ state: 'visible' })
    assert.deepEqual(await titles(tomorrowRows), ['Submit daycare form', 'Prep vendor demo questions'])

    // Late group: tasks from earlier days and ones past their time today reorder together, and keep their order
    const lateRows = page.locator('section.task-panel', { has: heading(page, /^Late ·/) }).locator('.swipe')
    const lateBefore = await titles(lateRows)
    assert.deepEqual(lateBefore.toSorted(), ['Renew car registration', 'Take vitamins'])
    await touchDrag(lateRows.nth(0), 120)
    assert.deepEqual(await titles(lateRows), lateBefore.toReversed())
    await tab(page, 'Today')
    await tab(page, 'Tasks')
    await heading(page, 'Late · 2').waitFor({ state: 'visible' })
    assert.deepEqual(await titles(lateRows), lateBefore.toReversed())

    // Today group in Tasks tab: 3 rows before 8 AM, when the vitamins aren't late yet
    await page.clock.setFixedTime(new Date('2026-12-11T07:30:00-05:00'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await heading(page, 'Late · 1').waitFor({ state: 'visible' })
    const tasksTodayPanel = page.locator('section.task-panel', { has: heading(page, /^Today/) })
    const tasksTodayRows = tasksTodayPanel.locator('.swipe')
    const tasksTodayStart = await titles(tasksTodayRows)
    assert.equal(tasksTodayStart.length, 3)

    // Drag first to last (multi-position down)
    await touchDrag(tasksTodayRows.nth(0), 400)
    assert.deepEqual(await titles(tasksTodayRows), [tasksTodayStart[1], tasksTodayStart[2], tasksTodayStart[0]])

    // Group boundary preserved: Today still has 3 items, Tomorrow still has 2 items
    await heading(page, 'Today · 3').waitFor({ state: 'visible' })
    await heading(page, 'Tomorrow · 2').waitFor({ state: 'visible' })

    // Drag second-to-last to last
    const midOrder = await titles(tasksTodayRows)
    await touchDrag(tasksTodayRows.nth(1), 120)
    assert.deepEqual(await titles(tasksTodayRows), [midOrder[0], midOrder[2], midOrder[1]])

    // Drag last to first (multi-position up)
    const preUpOrder = await titles(tasksTodayRows)
    await touchDrag(tasksTodayRows.nth(2), -400)
    assert.deepEqual(await titles(tasksTodayRows), [preUpOrder[2], preUpOrder[0], preUpOrder[1]])

    // Verify Today's task card reflects persisted sortOrder from Tasks tab
    const syncedToday = await titles(tasksTodayRows)
    await tab(page, 'Today')
    const todayCardTitles = await titles(todayRows)
    const todaySubset = todayCardTitles.filter((t) => syncedToday.includes(t))
    assert.deepEqual(todaySubset, syncedToday, 'Today card preserves sortOrder set on Tasks tab')

    // Verify filter chip disables drag on Tasks tab and leaves order unchanged
    await tab(page, 'Tasks')
    await button(page.getByRole('group', { name: 'Filter tasks' }), 'High').click()
    const filteredRows = tasksTodayPanel.locator('.swipe')
    const filteredBefore = await titles(filteredRows)
    const blocked = await touchDrag(filteredRows.first(), 120, { expectLift: false })
    assert.equal(blocked.lifted, false, 'drag is disabled while filter chip is active')
    assert.deepEqual(await titles(filteredRows), filteredBefore, 'filtered order unchanged when drag disabled')
    await button(page.getByRole('group', { name: 'Filter tasks' }), 'All').click()

    // Verify auto-scroll near bottom edge during active drag, plus resulting order and cleanup
    const beforeAutoScroll = await titles(tasksTodayRows)
    const autoScrollResult = await page.evaluate(async () => {
      const screen = document.querySelector('.screen')
      const panel = [...document.querySelectorAll('section.task-panel')].find((s) =>
        s.querySelector('h2')?.textContent?.startsWith('Today'),
      )
      const row = panel?.querySelector('.swipe')
      if (!screen || !row) return { delta: 0, dragging: null, transform: '' }
      screen.scrollTop = 0
      const box = row.getBoundingClientRect()
      const cx = box.left + box.width / 2
      const hit = document.elementFromPoint(cx, box.top + box.height / 2)
      const target = hit && row.contains(hit) ? hit : (row.querySelector('.row-open') ?? row)
      const dispatch = (type, clientY) => {
        const touch = { clientX: cx, clientY }
        const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), {
          touches: type === 'touchend' ? [] : [touch],
          changedTouches: [touch],
        })
        target.dispatchEvent(event)
      }
      dispatch('touchstart', box.top + box.height / 2)
      const deadline = performance.now() + 900
      while (row.getAttribute('data-dragging') !== 'true' && performance.now() < deadline) {
        await new Promise(requestAnimationFrame)
      }
      const startScroll = screen.scrollTop
      dispatch('touchmove', window.innerHeight - 40)
      await new Promise((resolve) => setTimeout(resolve, 140))
      const endScroll = screen.scrollTop
      dispatch('touchend', window.innerHeight - 40)
      await new Promise(requestAnimationFrame)
      return {
        delta: endScroll - startScroll,
        dragging: row.getAttribute('data-dragging'),
        transform: row.style.transform,
      }
    })
    assert.ok(
      autoScrollResult.delta > 0,
      `auto-scroll advances screen scrollTop near bottom edge (got ${autoScrollResult.delta})`,
    )
    assert.equal(autoScrollResult.dragging, null, 'auto-scroll drag clears dragging state on drop')
    assert.equal(autoScrollResult.transform, '', 'auto-scroll drag clears transform on drop')
    assert.deepEqual(
      await titles(tasksTodayRows),
      [beforeAutoScroll[1], beforeAutoScroll[2], beforeAutoScroll[0]],
      'auto-scroll drag drops first task in last slot of its group',
    )

    // Verify horizontal swipe left (reschedule) still works on Tasks tab
    await touchSwipe(tomorrowRows.nth(0), -110)
    await heading(page, 'Tomorrow · 1').waitFor({ state: 'visible' })
  } finally {
    await page.close()
  }
}

await withDemo('current', async (open) => {
  for (const theme of ['light', 'dark']) {
    await checkTheme(open, theme)
    console.log(`${process.env.BROWSER === 'webkit' ? 'webkit' : 'chromium'} ${theme} task-reorder OK`)
  }
})
