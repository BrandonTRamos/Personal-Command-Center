// Fictional data only. Run with BROWSER=webkit or the default Chromium.
import assert from 'node:assert/strict'
import { checkOffBrief, openInBrief, withDemo } from './demo.mjs'

await withDemo('current', async (open) => {
  for (const failure of ['full', 'blocked', 'ignored']) {
    const { page } = await open({ width: 375, before: offlineReload })
    await page.evaluate((simulatedFailure) => {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (name, value) {
        if (!name.startsWith('cc-data-decisionCheck')) return set.call(this, name, value)
        if (simulatedFailure === 'ignored') return
        throw new DOMException('Unavailable', simulatedFailure === 'full' ? 'QuotaExceededError' : 'SecurityError')
      }
    }, failure)
    const porch = page.getByRole('button', { name: 'Front porch' })
    await porch.click()
    await visibleFeedback(page.getByRole('alert').filter({ hasText: /nothing was sent/i }))
    assert.equal(await page.evaluate(() => !!window.finishAnswer), false)
    assert.ok(await porch.isEnabled())
    await page.close()
  }
  console.log('Full, blocked and silently dropped recovery writes sent nothing')

  // A retained recovery check can outlive the original record.
  {
    const { page } = await open({ width: 375, before: offlineReload })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const question = brief.getByRole('article', { name: 'Which delivery?' })
    await question.getByRole('button', { name: 'Front porch' }).click()
    await question.getByRole('status').filter({ hasText: 'Saving answer' }).waitFor()
    await page.evaluate(() => {
      window.missing = true
      window.finishAnswer({ errors: [{ message: 'Disconnected' }] })
    })
    await brief.getByRole('alert').filter({ hasText: 'no longer available' }).waitFor({ timeout: 3000 })
    assert.equal(await question.count(), 0)
    assert.doesNotMatch(await brief.innerText(), /Answer saved|Try again|done/i)
    await page.close()
  }

  for (const width of [375, 1216]) {
    const { page } = await open({ width, theme: width < 900 ? 'light' : 'dark' })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const question = brief.getByRole('article', { name: 'Which inspection visit should I request?' })
    await question.waitFor({ timeout: 5000 })
    if (width < 900) assert.match(await question.innerText(), /by 3:41 PM/)
    await openInBrief(question)
    assert.match(await question.innerText(), /House agent/i)
    assert.match(await question.innerText(), /Dec 11.*3:41 PM/i)
    assert.equal(await question.getByRole('checkbox').count(), 0)
    const buttons = question.getByRole('group', { name: 'Choices' }).getByRole('button')
    const snooze = question.getByRole('button', { name: 'Snooze question' })
    await snooze.waitFor({ timeout: 2000 })
    if (width < 900) await snooze.tap()
    else await snooze.press('Enter')
    const picker = question.getByRole('group', { name: 'Snooze until' })
    const hour = picker.getByRole('button', { name: 'For an hour' })
    await hour.waitFor()
    assert.equal(await picker.getByRole('button').count(), 2) // Just an hour and Cancel.
    if (width < 900) await picker.getByRole('button', { name: 'Cancel snooze' }).tap()
    else {
      await page.keyboard.press('Tab')
      assert.ok(
        await hour.evaluate((el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'),
      )
      await page.keyboard.press('Escape')
      assert.ok(await snooze.evaluate((el) => el === document.activeElement))
    }
    assert.equal(await picker.count(), 0)
    assert.equal(await buttons.count(), 3)
    assert.equal(await question.getByRole('link').count(), 2)
    assert.equal(
      await question.getByRole('link', { name: 'Review the inspection estimate' }).getAttribute('href'),
      'https://example.org/inspection',
    )
    const labels = await buttons.allTextContents()
    assert.deepEqual(labels, [
      'Tuesday morning, with the full furnace and thermostat check',
      'Friday afternoon, with the same inspection',
      'Skip this visit',
    ])
    for (const el of await question.locator('a, button').all()) {
      assert.ok(await el.evaluate((element) => element.scrollWidth <= element.clientWidth + 1))
      const box = await el.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width)
    }
    let bottom = -Infinity
    for (const label of labels) {
      const button = question.getByRole('button', { name: label, exact: true })
      const box = await button.boundingBox()
      assert.ok(box.width >= 44 && box.height >= 44 && box.y > bottom)
      bottom = box.y + box.height
    }
    // Exercise actual link activation, intercepting navigation before it leaves the demo.
    await question
      .getByRole('link')
      .first()
      .evaluate((el) => el.addEventListener('click', (e) => e.preventDefault()))
    await question.getByRole('link').first().click()
    assert.equal(await buttons.count(), 3)
    assert.match(await brief.innerText(), /3 need you.*Daycare pickup.*Which inspection.*2 updates, nothing/s)
    const checks = brief.getByRole('checkbox')
    assert.equal(await checks.count(), width < 900 ? 0 : 2)
    await checkOffBrief(brief, 4)
    assert.doesNotMatch(await brief.innerText(), /All clear/i)
    assert.match(await brief.textContent(), /1 needs you.*4 done/s)
    const friday = question.getByRole('button', { name: labels[1] })
    if (width < 900) await friday.tap()
    else {
      await buttons.first().focus()
      await page.keyboard.press('Tab')
      assert.ok(
        await friday.evaluate((el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'),
      )
      await page.keyboard.press('Enter')
    }
    await brief
      .getByRole('status')
      .filter({ hasText: 'Answer saved · ' + labels[1] })
      .waitFor({ timeout: 3000 })
    assert.equal(await question.count(), 0)
    assert.match(await brief.textContent(), /All clear.*5 done/s)
    await brief.getByRole('button', { name: 'Undo' }).click()
    assert.match(await brief.textContent(), /All clear.*4 done.*1 update, nothing/s)
    assert.equal(await question.count(), 0)
    assert.equal(await checks.count(), 1)
    await page.reload()
    await page.locator('#splash').waitFor({ state: 'detached' })
    await question.waitFor()
    await openInBrief(question)
    assert.deepEqual(await buttons.allTextContents(), labels)
    await question.screenshot({ path: `.superpowers/decisions/${width}.png` })
    const dismiss = question.getByRole('button', { name: 'Dismiss', exact: true })
    assert.equal(await dismiss.count(), 1)
    const bounds = await dismiss.boundingBox()
    assert.ok(bounds.width >= 44 && bounds.height >= 44)
    await checkOffBrief(brief, 4)
    if (width < 900) await dismiss.tap()
    else {
      await question.getByRole('link').last().focus()
      await page.keyboard.press('Tab')
      const snooze = question.getByRole('button', { name: 'Snooze question' })
      assert.ok(await snooze.evaluate((el) => el === document.activeElement), 'Snooze follows the links')
      await page.keyboard.press('Tab')
      assert.ok(
        await dismiss.evaluate((el) => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'),
      )
      await page.keyboard.press('Space')
    }
    await brief.getByRole('status').filter({ hasText: 'Question dismissed' }).waitFor({ timeout: 3000 })
    assert.equal(await question.count(), 0)
    assert.match(await brief.textContent(), /All clear.*5 done/s)
    await brief.getByRole('button', { name: 'Undo' }).click()
    assert.equal(await checks.count(), 1)
    assert.equal(await question.count(), 0)
    assert.match(await brief.textContent(), /All clear.*4 done.*1 update, nothing/s)
    await page.reload()
    await page.locator('#splash').waitFor({ state: 'detached' })
    await question.waitFor()
    await openInBrief(question)
    const skip = question.getByRole('button', { name: 'Skip this visit' })
    await skip.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const scroll = () => brief.evaluate((el) => el.closest('.screen, .dt-main').scrollTop)
    const position = await scroll()
    await skip.click()
    await visibleFeedback(brief.getByRole('status').filter({ hasText: 'Answer saved · Skip this visit' }))
    // The page can end sooner without the question. It moves only as far as that end.
    const end = await brief.evaluate((el) => {
      const screen = el.closest('.screen, .dt-main')
      // The confirmation then takes its height from the screen, without moving it.
      return screen.scrollHeight - screen.clientHeight - parseFloat(getComputedStyle(screen).marginBottom)
    })
    const kept = Math.min(position, end)
    assert.ok(Math.abs((await scroll()) - kept) < 2, 'confirmation preserves the scroll position')
    await page.screenshot({ path: `.superpowers/decisions/confirmed-${width}.png` })
    assert.equal(await brief.getByRole('button', { name: 'Undo' }).count(), 0)
    console.log(width, 'question, local deadline, links, dismissal, Skip, counts, Undo and reload passed')
    await page.close()
  }

  for (const width of [375, 1216]) {
    const { page } = await open({ width, before: offlineReload })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const question = brief.getByRole('article', { name: 'Which delivery?' })
    const porch = question.getByRole('button', { name: 'Front porch' })
    const link = question.getByRole('link', { name: 'i', exact: true })
    await link.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    const box = await link.boundingBox()
    assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify(box))
    assert.ok(
      await link.evaluate((el) => {
        const target = el.getBoundingClientRect()
        return [...el.closest('article').querySelectorAll('button, a')].every((other) => {
          const r = other.getBoundingClientRect()
          return (
            el === other ||
            r.bottom < target.top ||
            r.top > target.bottom ||
            r.left > target.right ||
            r.right < target.left
          )
        })
      }),
    )
    await porch.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await porch.click()
    await question.getByRole('status').filter({ hasText: 'Saving answer' }).waitFor()
    for (const choice of await question.locator('button:not(.brief-row)').all()) assert.ok(await choice.isDisabled())
    await page.evaluate(() => window.finishAnswer({ errors: [{ message: 'Disconnected' }] }))
    await visibleFeedback(brief.getByRole('alert').filter({ hasText: 'Answer unconfirmed' }))
    assert.ok(await porch.isDisabled())
    await page.evaluate(() => {
      window.reconnected = true
      window.dispatchEvent(new Event('online'))
    })
    await visibleFeedback(brief.getByRole('alert').filter({ hasText: 'Try again' }))
    assert.doesNotMatch(await brief.innerText(), /Answer saved|All clear/i)
    await page.waitForTimeout(250)
    assert.ok(await porch.isEnabled())
    await porch.click()
    await question.getByRole('status').waitFor()
    // The other device saved Front desk before this tap reached the server.
    await page.evaluate(() =>
      window.finishAnswer({
        data: {
          id: 'fictional',
          createdAt: '2026-12-11T13:00:00.000Z',
          revision: 1,
          choiceId: 'desk',
          answeredAt: '2026-12-11T14:40:00.000Z',
          expired: false,
        },
      }),
    )
    await visibleFeedback(brief.getByRole('status').filter({ hasText: 'Already answered · Front desk' }))
    assert.equal(await brief.getByRole('button', { name: 'Undo' }).count(), 0)
    await page.waitForTimeout(700)
    await page.reload()
    await page.locator('#splash').waitFor({ state: 'detached' })
    await brief.getByText(/1 done/).waitFor({ timeout: 5000 })
    assert.match(await brief.textContent(), /All clear.*1 done/s)
    assert.equal(await question.count(), 0)
    console.log(width, 'saving, failure, competing answer and saved answer reload passed')
    await page.close()
  }

  for (const width of [375, 1216]) {
    const { page } = await open({ width, before: offlineReload })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const question = brief.getByRole('article', { name: 'Which delivery?' })
    const dismiss = question.getByRole('button', { name: 'Dismiss', exact: true })
    await page.evaluate(() => {
      window.reconnected = true
    })
    await dismiss.click()
    await question.getByRole('status').filter({ hasText: 'Dismissing' }).waitFor()
    for (const button of await question.locator('button:not(.brief-row)').all()) assert.ok(await button.isDisabled())
    assert.doesNotMatch(await brief.textContent(), /All clear|done/i)
    await page.evaluate(() => window.finishAnswer({ errors: [{ message: 'Disconnected' }] }))
    await brief.getByRole('alert').filter({ hasText: 'Try again' }).waitFor({ timeout: 2000 })
    assert.ok(await dismiss.isEnabled())
    assert.doesNotMatch(await brief.textContent(), /Question dismissed|All clear/i)
    // One client confirms its dismissal, the other learns that a competing dismissal won.
    if (width < 900) await dismiss.tap()
    else await question.getByRole('button', { name: 'Front desk' }).click()
    await question.getByRole('status').waitFor()
    await page.evaluate(() =>
      window.finishAnswer({
        data: {
          id: 'fictional',
          createdAt: '2026-12-11T13:00:00.000Z',
          revision: 1,
          dismissedAt: '2026-12-11T14:40:00.000Z',
          expired: false,
        },
      }),
    )
    const message = width < 900 ? 'Question dismissed' : 'Question already dismissed'
    await brief.getByRole('status').filter({ hasText: message }).waitFor({ timeout: 3000 })
    assert.equal(await brief.getByRole('button', { name: 'Undo' }).count(), 0)
    assert.equal(await question.count(), 0)
    await page.waitForTimeout(700)
    await page.reload()
    await page.locator('#splash').waitFor({ state: 'detached' })
    await brief.getByText(/1 done/).waitFor({ timeout: 5000 })
    assert.match(await brief.textContent(), /All clear.*1 done/s)
    assert.equal(await question.count(), 0)
    console.log(width, 'dismissal pending, failed, confirmed and retained after reload')
    await page.close()
  }

  for (const width of [375, 1216]) {
    const { page } = await open({ width, before: offlineReload })
    const brief = page.getByRole('region', { name: 'Your brief' })
    const question = brief.getByRole('article', { name: 'Which delivery?' })
    await question.getByRole('button', { name: 'Snooze question' }).click()
    await question.getByRole('button', { name: 'For an hour' }).click()
    await question.getByRole('status').filter({ hasText: 'Snoozing' }).waitFor()
    for (const button of await question.locator('button:not(.brief-row)').all()) assert.ok(await button.isDisabled())
    await page.evaluate(() =>
      window.finishAnswer({
        data: {
          id: 'fictional',
          createdAt: '2026-12-11T13:00:00.000Z',
          revision: 1,
          snoozedUntil: '2026-12-11T15:41:00.000Z',
          expired: false,
        },
      }),
    )
    await brief.getByRole('status').filter({ hasText: 'Snoozed until 10:41 AM' }).waitFor()
    await page.waitForTimeout(700)
    await page.reload()
    await page.locator('#splash').waitFor({ state: 'detached' })
    await brief.getByText('All clear').waitFor()
    assert.doesNotMatch(await brief.textContent(), /Which delivery|done/i)
    await page.clock.setFixedTime(new Date('2026-12-11T15:41:00.000Z'))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await question.waitFor({ timeout: 3000 })
    assert.match(await brief.textContent(), /1 needs you/)
    console.log(width, 'saved snooze survived disconnected reload and woke on resume')
    await page.close()
  }

  {
    const { page } = await open({ width: 1216 })
    const tab = (name) => page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name, exact: true })
    await tab('House').click()
    await page.getByRole('button', { name: 'Import 27 maintenance items' }).click()
    const bookings = page.getByRole('row').filter({ hasText: /Booked ·|House agent booking/ })
    await bookings
      .filter({ hasText: /Booked ·.*9 AM/ })
      .first()
      .waitFor()
    await page.getByRole('button', { name: /^Later/ }).click()
    await bookings.filter({ hasText: 'House agent booking' }).first().waitFor()
    const original = await bookings.allInnerTexts()
    assert.ok(original.some((text) => text.includes('House agent booking')))
    await bookings.filter({ hasText: 'House agent booking' }).first().getByRole('button').first().click()
    await page.getByText('Booking & waiting', { exact: true }).click()
    const vendor = page.getByRole('region', { name: 'Booking', exact: true })
    assert.match(await vendor.innerText(), /Pine State/)
    await page.keyboard.press('Escape')
    await tab('Today').click()
    await page.getByRole('button', { name: /Friday afternoon, with the same inspection/ }).click()
    await page
      .getByRole('status')
      .filter({ hasText: /Answer saved · Friday/ })
      .waitFor()
    await tab('House').click()
    await bookings
      .filter({ hasText: /Booked ·.*9 AM/ })
      .first()
      .waitFor()
    await page.getByRole('button', { name: /^Later/ }).click()
    await bookings.filter({ hasText: 'House agent booking' }).first().waitFor()
    assert.deepEqual(await bookings.allInnerTexts(), original)
    await bookings.filter({ hasText: 'House agent booking' }).first().getByRole('button').first().click()
    await page.getByText('Booking & waiting', { exact: true }).click()
    assert.match(await vendor.innerText(), /Pine State/)
    console.log('Answer left both House bookings unchanged')
    await page.close()
  }

  const { page } = await open({ width: 375, before: offlineReload })
  const question = page.getByRole('article', { name: 'Which delivery?' })
  await question.waitFor()
  // Allow the debounced cache save before dropping the connection.
  await page.waitForTimeout(700)
  await page.reload()
  await question.waitFor({ timeout: 5000 })
  assert.match(await question.innerText(), /Courier.*Front porch.*Front desk/is)
  for (const control of await question.locator('button:not(.brief-row)').all()) assert.ok(await control.isDisabled())
  assert.match(await question.innerText(), /read.only/i)
  console.log('Saved question survived reload without a second feed')
  await page.close()
})

// Supply a fictional synced row to the live brief, then disconnect on reload.
// Only the saved copy can supply the question on the second load.
async function offlineReload(page) {
  await page.route(/\/src\/lib\/use(Summaries|Decisions)\.ts$/, async (route) => {
    const response = await route.fetch()
    const body = (await response.text()).replace('/src/lib/backend.ts', '/demo-decisions.js')
    await route.fulfill({ response, body })
  })
  await page.route('**/demo-decisions.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
      import { resumeDataCache } from '/src/lib/dataCache.ts'
      resumeDataCache()
      const online = !sessionStorage.getItem('feed-read')
      sessionStorage.setItem('feed-read', 'yes')
      const model = items => ({ list: async () => online ? { data: items } : { errors: [{ message: 'Offline' }] }, observeQuery: () => ({ subscribe({ next }) {
        if (online) next({ items, isSynced: true })
        return { unsubscribe() {} }
      }}) })
      export const backendConfigured = true
      export const submitDecision = () => new Promise(resolve => { window.finishAnswer = result => resolve(result.data) })
      const decisionStatus = async () => window.missing ? { data: null } : window.reconnected
        ? { data: { id: 'fictional', createdAt: '2026-12-11T13:00:00.000Z', revision: 0, expired: false } }
        : { errors: [{ message: 'Disconnected' }] }
      export const client = { queries: { decisionStatus }, models: { Summary: model([]), Decision: model([{
        id: 'fictional', requestKey: 'delivery', source: 'Courier', text: 'Which delivery?', links: [{ label: 'i', url: 'https://example.org/info' }],
        createdAt: '2026-12-11T13:00:00.000Z', expiresAt: '2026-12-11T18:00:00.000Z',
        choices: [{ id: 'porch', label: 'Front porch' }, { id: 'desk', label: 'Front desk' }],
      }]) } }
    `,
    }),
  )
}

async function visibleFeedback(message) {
  await message.waitFor({ timeout: 3000 })
  const box = await message.boundingBox()
  const { width, height } = message.page().viewportSize()
  assert.ok(box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width, JSON.stringify(box))
  assert.ok(
    await message.evaluate((el) => {
      const { left, top, width: boxWidth, height: boxHeight } = el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(left + boxWidth / 2, top + boxHeight / 2))
    }),
    'feedback must be unobscured',
  )
}
