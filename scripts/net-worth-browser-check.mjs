// Run against VITE_DEMO=1 npm run dev. Uses in-memory demo data; makes no backend writes.
// Checks the Net worth page: demo Accounts in every Kind, the figure and totals agreeing with the rows, adding an
// Account with a first Balance, a duplicate name refused, recording and correcting today's Balance, the Kind-change
// warning, search's page entry, and no dollar amount on Today; the chart (a year by default, the change line, the
// readout on hover or touch, the period switch), a backdated Balance and a future one refused, and the Balance history
// (newest first, corrected and deleted); each row's 1-month change (green or red by what it means for a Debt or an
// Asset, none on the stale Student loan or a Closed row, right-aligned under the Balance at 375 and 390px); Out of date
// (the demo's stale Student loan, the count, a rhythm changing it; the needs-updating banner naming it, a tap opening
// the oldest one's sheet, and recording a Balance moving it on)
// and the monthly reminder (Remind me monthly making the repeating task in Tasks; Not now kept after a reload); at phone
// and desktop widths in both themes; Closed Accounts (the collapsed Closed list, earlier Balances only, a reused name
// blocking Reopen, Delete's confirmation, reopening and closing again, a rollover leaving the figure level); Hide amounts (dots for every figure on the page, the chart's scale and readout and
// an Account's history, the rows' 1-month changes muted dots, while the bar's percentages, names, dates and Out of date marks stay and a typed Balance
// still shows; remembered after a reload, and working when the browser won't store it); Import from Fidelity (a wrong
// file refused, the made-up positions file's review with a linked row, a name match and an account placed by hand, its
// Holdings, Hide amounts in the review, a new Account with its Kind changed, a name clash holding Save, Ignore, saving
// with the "Fidelity file" label on the row and in the history, and a second upload needing no setup with the ignored
// account listed at the bottom; Stop ignoring bringing it back into the rows; an Account's Fidelity link shown masked
// and removed, its Balances kept, and the next upload asking about it again); Holdings (the demo's in the
// Account sheet, largest first, "Balance updated since", none for an Account without them, an earlier day's from the
// history, the warning before a correction and the Holdings gone after it, typing over a file's Balance, Hide amounts,
// the delete confirmation counting them, and an upload's Holdings showing).
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { chromium, webkit } from 'playwright'

const base = process.env.NET_WORTH_TEST_URL ?? 'http://127.0.0.1:5173/'
const output = process.env.NET_WORTH_TEST_OUTPUT ?? '.superpowers/net-worth/browser'
await mkdir(output, { recursive: true })
const browser = await (process.env.BROWSER === 'webkit' ? webkit : chromium).launch({ headless: true })
const errors = []
// Optional fixed sample day for the paired Radar replay. Leave browser timers running.
const fixedTime = process.env.NET_WORTH_TEST_TIME
const nowForTest = () => (fixedTime ? new Date(fixedTime) : new Date())
// Each scenario has its own browser context, so four run at a time.
const jobs = []
async function newPage(context) {
  const page = await context.newPage()
  // Pages must not slide in while the check compares where things are.
  await page.emulateMedia({ reducedMotion: 'reduce' })
  if (fixedTime) {
    page.setDefaultTimeout(90000)
    await page.clock.setFixedTime(nowForTest())
    await page.route(/^https?:/, (route) => {
      if (route.request().url().startsWith(base)) return route.continue()
      errors.push('Unexpected external request')
      return route.abort()
    })
  }
  return page
}
const money = (text) => Number(text.replace(/[^0-9.-]/g, ''))
// Adds in whole cents, as the page does.
const add = (amounts) => amounts.reduce((cents, a) => cents + Math.round(a * 100), 0) / 100
const KINDS = ['Retirement', 'Investments', 'Cash', 'Property', 'Debt']
// The figure as it's seen, with its smaller cents. Screen readers get the same amount in one piece.
const FIGURE = '.nw-figure-amount > [aria-hidden="true"]'
// The change line ("Up $12,400 (1.5%) since Oct 26"): what's seen, and the words screen readers hear instead.
const CHANGE_SHOWN = '.nw-change > [aria-hidden="true"]'
const CHANGE_SPOKEN = '.nw-change > .sr-only'
const CHANGE =
  /^(Up \$[\d,.]+( \(\d+(\.\d)?%\))?|Down \$[\d,.]+( \(\d+(\.\d)?%\))?|No change) since [A-Z][a-z]{2} \d{1,2}(, \d{4})?$/
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const short = (d, withYear) =>
  d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(withYear ? { year: 'numeric' } : {}) })

const DOTS = '••••'
// The needs-updating banner's words ("Student loan out of date (2 mo)"), and that it says Update and is a 44px button.
const STALE_LOAN = (() => {
  const now = nowForTest()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  // The demo's Student loan last had a Balance on the 1st two months ago.
  const days = Math.round((today - new Date(now.getFullYear(), now.getMonth() - 2, 1)) / 86_400_000)
  return `Student loan out of date (${days >= 365 ? `${Math.round(days / 365)} yr` : days >= 45 ? `${Math.round(days / 30)} mo` : `${days}d`})`
})()
async function bannerSays(page, label) {
  const banner = page.locator('button.nw-needs-update')
  assert.equal((await banner.locator('.nw-needs-update-text').innerText()).trim(), label)
  assert.equal((await banner.locator('.nw-needs-update-cta').innerText()).trim(), 'Update')
  assert.equal(await banner.locator('svg').count(), 1, 'a clock, not colour alone')
  for (const target of [banner, ...(await page.locator('.nw-stale').all())]) {
    const hue = await target.evaluate((n) => {
      const [r, g, b] = getComputedStyle(n)
        .color.match(/[\d.]+/g)
        .map(Number)
      return (60 * (g - b)) / (r - Math.min(g, b))
    })
    assert.ok(hue > 25 && hue < 45, `amber, not red: hue ${hue}`)
  }
  assert.ok((await banner.boundingBox()).height >= 44, 'a 44px touch target')
  assert.equal(await banner.evaluate((n) => n.scrollWidth <= n.clientWidth), true, 'fits its width')
  // The words are never cut off (a long name wraps instead), and Update stays on one line inside the banner.
  const words = banner.locator('.nw-needs-update-text > span')
  assert.ok(
    await words.evaluate((n) => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight + 1),
    `not cut off: ${label}`,
  )
  const cta = await banner.locator('.nw-needs-update-cta').boundingBox()
  const box = await banner.boundingBox()
  assert.ok(cta.height < 24 && cta.x + cta.width <= box.x + box.width, 'Update on one line, inside the banner')
  return banner
}
// What's on screen, without the words only a screen reader hears.
const seen = (t) => t.replace(/\s*(Amount hidden|owed)\s*/gi, '').trim()
const openNetWorth = async (page, desktop) => {
  const nav = page.getByRole('navigation', { name: 'Main', exact: true })
  if (desktop) await nav.getByRole('button', { name: 'Net worth', exact: true }).click()
  else {
    await nav.getByRole('button', { name: /^More\b/ }).click()
    await page
      .getByRole('navigation', { name: 'More' })
      .getByRole('button', { name: /Net worth/ })
      .click()
  }
  await page.locator('.net-worth .nw-figure').waitFor()
}

// An Account row's 1-month change ("+$2,180 (1M)", "-$620 (1M)", "$0 (1M)").
const DELTA = /^([+-]\$[\d,]+(\.\d\d)?|\$0) \(1M\)$/
/**
 * The rows' 1-month changes: on Accounts updated this month (the 401k up, the Mortgage paid down, both good news), none
 * on the stale Student loan, and each sitting under its Balance, right-aligned with it and never cut off.
 */
async function assertDeltas(page) {
  const row = (name) =>
    page.locator('.nw-row').filter({ has: page.locator('.nw-row-name', { hasText: new RegExp(`^${name}$`) }) })
  for (const [name, sign, tone] of [
    ['401k', '+', 'good'],
    ['Mortgage', '-', 'good'],
  ]) {
    const delta = row(name).locator('.nw-row-delta')
    const text = await delta.innerText()
    assert.match(text, DELTA, `${name}'s 1-month change`)
    assert.ok(text.startsWith(sign), `${name} ${sign === '+' ? 'grew' : 'was paid down'}: ${text}`)
    assert.equal(await delta.getAttribute('data-tone'), tone, `${name}'s change is good news`)
  }
  assert.equal(await row('Student loan').locator('.nw-row-delta').count(), 0, 'no change on the stale Student loan')
  for (const figures of await page.locator('.nw-row-figures').all()) {
    const delta = figures.locator('.nw-row-delta')
    if (!(await delta.count())) continue
    const amountText = await figures.locator('.nw-row-amount').textContent()
    const tone = await delta.getAttribute('data-tone')
    const text = await delta.innerText()
    // Green or red by what the change means: a Debt's row says "owed" for screen readers.
    const debt = amountText.includes('owed')
    if (text.startsWith('$0')) assert.equal(tone, 'flat')
    else assert.equal(tone, text.startsWith('+') !== debt ? 'good' : 'bad', `tone of ${text}`)
    const [a, d] = [await figures.locator('.nw-row-amount').boundingBox(), await delta.boundingBox()]
    assert.ok(d.y >= a.y + a.height - 1, 'the change sits under the Balance')
    assert.ok(Math.abs(a.x + a.width - (d.x + d.width)) < 1, 'right-aligned with the Balance')
    assert.ok(await delta.evaluate((n) => n.scrollWidth <= n.clientWidth), `not cut off: ${text}`)
  }
}

/** With amounts hidden: no dollar figure anywhere on the page, the chart's scale and readout, or an Account's sheet. */
async function assertHidden(page, desktop) {
  // The markup too, which holds everything a screen reader could say: labels, titles and words off screen.
  const markup = await page.locator('.net-worth').evaluate((n) => n.outerHTML)
  assert.doesNotMatch(markup, /\$|\d,\d{3}/, 'no dollar figure on the page or read out')
  assert.equal(seen(await page.locator(FIGURE).innerText()), DOTS)
  for (const t of await page.locator('.nw-total strong, .nw-subtotal, .nw-row-amount').allInnerTexts())
    assert.ok([DOTS, '—'].includes(seen(t)), `hidden: ${t}`)
  const labels = await page.locator('.nw-grid-label').allInnerTexts()
  assert.ok(labels.length > 1 && labels.every((l) => l === DOTS), 'the chart’s scale is dots')
  assert.match(
    await page.locator(CHANGE_SHOWN).innerText(),
    /^(Up|Down) •••• (\(\d+(\.\d)?%\) )?since |^No change since /,
  )
  assert.equal(await page.locator('.nw-change').getAttribute('data-dir'), 'flat', 'no green or red while hidden')
  assert.match(
    await page.locator(CHANGE_SPOKEN).textContent(),
    /^(Up|Down), amount hidden (\(\d+(\.\d)?%\) )?since |^No change since /,
  )
  // The Debts tile keeps its ratio: a percentage, no amount.
  assert.match(await page.locator('.nw-total > span').nth(1).innerText(), /^Debts, \d+%$/)
  // Each row's 1-month change is dots in muted ink, neither green nor red, with words for screen readers.
  const deltas = page.locator('.nw-row-delta')
  assert.ok((await deltas.count()) > 0, 'the 1-month changes are still there')
  for (const delta of await deltas.all()) {
    assert.equal(await delta.getAttribute('data-tone'), 'muted')
    assert.equal(await delta.locator('[aria-hidden="true"]').innerText(), `${DOTS} (1M)`)
    assert.equal(await delta.locator('.sr-only').textContent(), '1-month change hidden')
  }
  // Still there: the line, the bar and its percentages, names, dates and the Out of date mark.
  assert.equal(await page.locator('.nw-line').count(), 1)
  assert.equal(await page.locator('.nw-bar span').count(), 4)
  for (const share of await page.locator('.nw-key-share').allInnerTexts()) assert.match(share, /^\d+%$/)
  assert.match(
    await page.locator('.nw-row').filter({ hasText: 'Student loan' }).locator('.nw-stale').innerText(),
    /^Out of date · Updated [A-Z][a-z]{2} 1$/,
  )
  const plot = page.locator('.nw-plot')
  const box = await plot.boundingBox()
  if (desktop) await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2)
  else await page.mouse.click(box.x + box.width - 1, box.y + box.height / 2)
  assert.match(
    await page.locator('.nw-chart-readout').innerText(),
    /^[A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2} · ••••$/,
    'the readout keeps its day, not its amount',
  )
  // An Account's sheet: its current Balance and history are dots, the editor starts empty, and a typed Balance shows.
  await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
  const sheet = page.getByRole('dialog', { name: 'Checking' })
  await sheet.getByRole('button', { name: /^Show all/ }).click()
  assert.doesNotMatch(await sheet.innerText(), /\$/, 'no dollar figure in the sheet')
  for (const t of await sheet.locator('.balance-entry-amount').allInnerTexts()) assert.equal(t, DOTS)
  assert.equal(seen(await sheet.locator('.account-current-amount').innerText()), DOTS)
  await sheet.getByLabel('Update balance').fill('4,321.50')
  assert.equal(await sheet.getByLabel('Update balance').inputValue(), '4,321.50', 'what is typed still shows')
  await sheet.locator('.balance-entry').first().click()
  assert.equal(
    await sheet.locator('.balance-editor').getByLabel('Amount').inputValue(),
    '',
    'the editor doesn’t show the amount',
  )
  await sheet.getByRole('button', { name: 'Cancel', exact: true }).last().click()
  await sheet.waitFor({ state: 'detached' })
}

for (const scheme of ['light', 'dark']) {
  for (const width of [390, 1280]) {
    jobs.push(async () => {
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        timezoneId: 'America/New_York',
        colorScheme: scheme,
      })
      const page = await newPage(context)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(base)
      const desktop = width >= 900
      const nav = page.getByRole('navigation', { name: 'Main', exact: true })

      await openNetWorth(page, desktop)

      // Every Kind is there, and the figure, totals and subtotals agree with the rows.
      const heads = await page.locator('.nw-group-head .nw-group-name').allTextContents()
      assert.deepEqual(
        heads.map((h) => h.trim()),
        KINDS,
      )
      let assets = 0
      let debts = 0
      for (const kind of KINDS) {
        const group = page.getByRole('region', { name: kind, exact: true })
        const rows = (await group.locator('.nw-row-amount').allInnerTexts()).map(money)
        const subtotal = money(await group.locator('.nw-subtotal').innerText())
        assert.equal(add(rows), subtotal, `${kind} subtotal matches its rows`)
        if (kind === 'Debt') debts = add([debts, subtotal])
        else assets = add([assets, subtotal])
      }
      const [assetsTile, debtsTile] = (await page.locator('.nw-total strong').allInnerTexts()).map(money)
      assert.deepEqual([assetsTile, debtsTile], [assets, debts], 'Assets and Debts match the groups')
      assert.equal(
        money(await page.locator(FIGURE).innerText()),
        add([assetsTile, -debtsTile]),
        'Net worth is Assets minus Debts',
      )
      await assertDeltas(page)
      assert.equal(await page.locator('.nw-bar span').count(), 4, 'The bar has the four Asset Kinds, not Debt')

      // The chart: a year by default, starting at the demo's first Balance (11 months back), with the change line.
      const now = nowForTest()
      const firstDemo = new Date(now.getFullYear(), now.getMonth() - 11, 1)
      const periods = page.getByRole('group', { name: 'Period' })
      const pressed = periods.getByRole('button', { pressed: true })
      assert.deepEqual(
        [await pressed.innerText(), await pressed.getAttribute('aria-label')],
        ['1Y', '1 year'],
        'the chart opens on a year',
      )
      assert.deepEqual(
        await periods.getByRole('button').allInnerTexts(),
        ['3M', '1Y', 'All'],
        'the three period choices',
      )
      assert.match(await page.locator(CHANGE_SHOWN).innerText(), CHANGE)
      assert.match(await page.locator(CHANGE_SPOKEN).textContent(), CHANGE)
      assert.equal(
        await page.locator('.nw-change').getAttribute('data-dir'),
        (await page.locator(CHANGE_SHOWN).innerText()).startsWith('Up') ? 'up' : 'down',
      )
      // The Debts tile gives Debts as a share of Assets.
      assert.equal(
        await page.locator('.nw-total > span').nth(1).innerText(),
        `Debts, ${Math.round((debts / assets) * 100)}%`,
      )
      // One bar over the two figures, split as they are, and the Asset mix in its own card.
      const [owned, owed] = await page.locator('.nw-balance span').evaluateAll((els) => els.map((e) => e.offsetWidth))
      assert.ok(Math.abs(owned / (owned + owed) - assets / (assets + debts)) < 0.02, `the split: ${owned} and ${owed}`)
      const mix = page.getByRole('group', { name: 'Assets by kind' })
      assert.equal(await mix.locator('.nw-bar').count(), 1)
      assert.equal(add((await mix.locator('strong').allInnerTexts()).map(money)), assets)
      // The header: Import from Fidelity and +, and on the phone Back and Search too. Hide amounts is beside the total and
      // History starts beside the period switch. Each is at least 44px square, with the title on one line.
      const actions = page.locator('.net-worth header').getByRole('button')
      assert.deepEqual(
        await actions.evaluateAll((els) => els.map((e) => e.getAttribute('aria-label'))),
        desktop
          ? ['Import from Fidelity', 'New account']
          : ['Back to More', 'Search', 'Import from Fidelity', 'New account'],
      )
      const total = page.getByRole('region', { name: 'Net worth today' })
      const hide = total.getByRole('button', { name: 'Hide amounts' })
      const startBtn = total.getByRole('button', { name: /^History starts: / })
      for (const b of [...(await actions.all()), hide, startBtn]) {
        const size = await b.boundingBox()
        assert.ok(size.width >= 44 && size.height >= 44, 'a full touch target')
      }
      const middle = async (target) => {
        const { y, height } = await target.boundingBox()
        return y + height / 2
      }
      assert.ok(
        Math.abs((await middle(hide)) - (await middle(page.locator(FIGURE)))) < 6,
        'Hide amounts beside the total',
      )
      assert.ok(Math.abs((await middle(startBtn)) - (await middle(periods))) < 1, 'History starts beside the periods')
      // The total is the largest text, with smaller, quieter cents.
      const type = (target) =>
        target.evaluate((n) => ({ size: parseFloat(getComputedStyle(n).fontSize), color: getComputedStyle(n).color }))
      const [whole, cents] = [await type(page.locator(FIGURE)), await type(page.locator(FIGURE).getByText(/^\.\d\d$/))]
      assert.equal(whole.size, 44)
      assert.ok(cents.size < whole.size / 2 && cents.color !== whole.color, 'quieter cents')
      const title = await page.locator('.net-worth h1').boundingBox()
      assert.ok(title.height < 45, '“Net worth” on one line')
      assert.equal(await page.locator('.nw-import-btn').count(), 0, 'no full-width import button under the figure')
      assert.ok(
        (await page.locator(CHANGE_SHOWN).innerText()).endsWith(
          `since ${short(firstDemo, firstDemo.getFullYear() !== now.getFullYear())}`,
        ),
        'a year back, from the first Balance',
      )
      // Hovering (or touching) the right end reads today's figure.
      const plot = page.locator('.nw-plot')
      const box = await plot.boundingBox()
      if (desktop) await page.mouse.move(box.x + box.width - 1, box.y + box.height / 2)
      else await page.mouse.click(box.x + box.width - 1, box.y + box.height / 2)
      const figure = await page.locator(FIGURE).innerText()
      assert.match(
        await page.locator('.nw-chart-readout').innerText(),
        new RegExp(`^[A-Z][a-z]{2}, [A-Z][a-z]{2} \\d{1,2} · ${figure.replace(/[$.]/g, '\\$&')}$`),
      )
      await page.screenshot({ path: `${output}/chart-readout-${width}-${scheme}.png` })
      if (desktop) await page.mouse.move(box.x + 2, box.y + box.height / 2)
      else await page.mouse.click(box.x + 2, box.y + box.height / 2)
      assert.match(
        await page.locator('.nw-chart-readout').innerText(),
        new RegExp(`^[A-Z][a-z]{2}, ${short(firstDemo, firstDemo.getFullYear() !== now.getFullYear())} · \\$`),
        'the left end is the first point',
      )
      // 3 months starts 3 months back.
      await periods.getByRole('button', { name: '3 months' }).click()
      const back3 = new Date(
        now.getFullYear(),
        now.getMonth() - 3,
        Math.min(now.getDate(), new Date(now.getFullYear(), now.getMonth() - 2, 0).getDate()),
      )
      assert.ok(
        (await page.locator(CHANGE_SHOWN).innerText()).endsWith(
          `since ${short(back3, back3.getFullYear() !== now.getFullYear())}`,
        ),
        '3 months back',
      )
      await periods.getByRole('button', { name: '1 year' }).click()

      // History start date: clamps all periods while keeping earlier Balances carried forward; today degrades gracefully; clearing restores the first Balance.
      assert.equal(await startBtn.getAttribute('aria-label'), 'History starts: First balance')
      await startBtn.click()
      let startSheet = page.getByRole('dialog', { name: 'History start date' })
      const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
      await startSheet.getByLabel('Start date').fill(iso(tomorrow))
      await startSheet.getByText('The start date can’t be in the future.').waitFor()
      assert.equal(await startSheet.getByRole('button', { name: 'Save' }).isDisabled(), true)
      const customStart = new Date(now.getFullYear(), now.getMonth() - 1, 15)
      const customStartLabel = short(customStart, customStart.getFullYear() !== now.getFullYear())
      await startSheet.getByLabel('Start date').fill(iso(customStart))
      await page.screenshot({ path: `${output}/start-date-sheet-${width}-${scheme}.png` })
      await startSheet.getByRole('button', { name: 'Save' }).click()
      await startSheet.waitFor({ state: 'detached' })
      assert.equal(await startBtn.getAttribute('aria-label'), `History starts: ${customStartLabel}`)
      for (const label of ['3 months', '1 year', 'All']) {
        await periods.getByRole('button', { name: label }).click()
        assert.ok(
          (await page.locator(CHANGE_SHOWN).innerText()).endsWith(`since ${customStartLabel}`),
          `${label} clamped to start date`,
        )
      }
      // Setting start date to today hides the chart/change line cleanly and keeps the button accessible.
      await startBtn.click()
      startSheet = page.getByRole('dialog', { name: 'History start date' })
      await startSheet.getByLabel('Start date').fill(iso(now))
      await startSheet.getByRole('button', { name: 'Save' }).click()
      await startSheet.waitFor({ state: 'detached' })
      assert.equal(await page.locator('.nw-change').count(), 0, 'no change line on a single day')
      await page
        .getByText(
          'Your history starts today. Changes will show once another day passes, or pick an earlier start date.',
        )
        .waitFor()
      // Clear back to First balance.
      await startBtn.click()
      startSheet = page.getByRole('dialog', { name: 'History start date' })
      await startSheet.getByRole('button', { name: 'Use first balance instead' }).click()
      await startSheet.getByRole('button', { name: 'Save' }).click()
      await startSheet.waitFor({ state: 'detached' })
      assert.equal(await startBtn.getAttribute('aria-label'), 'History starts: First balance')
      await periods.getByRole('button', { name: '1 year' }).click()
      assert.ok(
        (await page.locator(CHANGE_SHOWN).innerText()).endsWith(
          `since ${short(firstDemo, firstDemo.getFullYear() !== now.getFullYear())}`,
        ),
        'back to first Balance',
      )
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),
        false,
        'no sideways scroll',
      )

      // Hide amounts: the button says what a tap will do, the change is announced, and it's remembered after a reload.
      // No aria-pressed: with a label that changes, "Show amounts, pressed" would contradict itself.
      assert.equal(await page.getByRole('button', { name: 'Hide amounts' }).getAttribute('aria-pressed'), null)
      await page.getByRole('button', { name: 'Hide amounts' }).click()
      assert.equal(await page.getByRole('button', { name: 'Show amounts' }).count(), 1)
      assert.equal(await page.getByRole('button', { name: 'Show amounts' }).getAttribute('aria-pressed'), null)
      assert.equal(await page.locator('.net-worth [role="status"]').first().innerText(), 'Amounts hidden')
      await assertHidden(page, desktop)
      await page.screenshot({ path: `${output}/hidden-${width}-${scheme}.png`, fullPage: true })
      await page.reload()
      await openNetWorth(page, desktop)
      assert.equal(await page.getByRole('button', { name: 'Show amounts' }).count(), 1, 'still hidden after a reload')
      await assertHidden(page, desktop)
      await page.getByRole('button', { name: 'Show amounts' }).click()
      assert.equal(await page.locator('.net-worth [role="status"]').first().innerText(), 'Amounts shown')
      assert.match(await page.locator(FIGURE).innerText(), /^-?\$/)
      await page.reload()
      await openNetWorth(page, desktop)
      assert.equal(await page.getByRole('button', { name: 'Hide amounts' }).count(), 1, 'shown again after a reload')

      // Out of date: the demo's Student loan stopped two months ago; it's marked (icon and words) and counted, and
      // still counts at its last Balance (the Debt subtotal above came from the rows).
      const banner = await bannerSays(page, STALE_LOAN)
      // Tapping the banner opens that Account's sheet, with no scrolling down to Debt.
      await banner.click()
      await page
        .getByRole('dialog', { name: 'Student loan' })
        .getByRole('button', { name: 'Cancel', exact: true })
        .click()
      const stale = page.locator('.nw-row').filter({ hasText: 'Student loan' })
      assert.match(await stale.locator('.nw-stale').innerText(), /^Out of date · Updated [A-Z][a-z]{2} 1$/)
      assert.equal(await stale.locator('.nw-stale svg').count(), 1, 'a marker, not colour alone')
      // Readable in full at every width: neither the mark nor where it's held is cut off.
      for (const el of await stale.locator('.nw-stale-text, .nw-row-meta').all()) {
        assert.ok(await el.evaluate((n) => n.scrollWidth <= n.clientWidth), `not cut off: ${await el.innerText()}`)
      }
      assert.match(await stale.locator('.nw-row-amount').innerText(), /^\$/)
      assert.equal(await page.locator('.nw-stale').count(), 1, 'the other rows are current')
      await page.getByRole('region', { name: 'Monthly reminder' }).waitFor()
      await page.screenshot({ path: `${output}/net-worth-${width}-${scheme}.png`, fullPage: true })

      // None of the page's amounts shows on Today.
      const amounts = [
        ...(await page.locator('.nw-row-amount, .nw-figure-amount, .nw-total strong, .nw-subtotal').allTextContents()),
      ]
        .map((t) => t.replace(' owed', '').trim())
        .filter((t) => t.startsWith('$'))
      await nav.getByRole('button', { name: 'Today', exact: true }).click()
      await page.waitForTimeout(300)
      const todayText = await page.locator(desktop ? '.dt-main' : '.main').innerText()
      for (const amount of amounts) assert.ok(!todayText.includes(amount), `Today doesn't show ${amount}`)
      await openNetWorth(page, desktop)

      if (scheme === 'dark') {
        // Not now hides the offer, and it stays hidden on this device after a reload.
        await page.getByRole('region', { name: 'Monthly reminder' }).getByRole('button', { name: 'Not now' }).click()
        assert.equal(await page.getByRole('region', { name: 'Monthly reminder' }).count(), 0)
        await page.reload()
        await openNetWorth(page, desktop)
        await page.waitForTimeout(200)
        assert.equal(await page.getByRole('region', { name: 'Monthly reminder' }).count(), 0, 'Not now is remembered')
      }

      if (scheme === 'dark') {
        // Closed Accounts: the demo's Old checking (closed on the 15th five months ago) sits in a collapsed Closed list,
        // out of the Cash group and the count.
        const closedOn = new Date(now.getFullYear(), now.getMonth() - 5, 15)
        const closedText = `Closed ${short(closedOn, closedOn.getFullYear() !== now.getFullYear())}`
        await page.getByText('9 accounts · 1 closed', { exact: true }).waitFor()
        const closedList = page.locator('.nw-closed')
        assert.equal(await closedList.evaluate((d) => d.open), false, 'the Closed list starts collapsed')
        assert.match(await closedList.locator('summary').innerText(), /^Closed\s+1$/i)
        assert.equal(
          await page
            .getByRole('region', { name: 'Cash', exact: true })
            .locator('.nw-row')
            .filter({ hasText: 'Old checking' })
            .count(),
          0,
          'not in its Kind’s group',
        )
        await closedList.locator('summary').click()
        const oldRow = closedList.locator('.nw-row').filter({ hasText: 'Old checking' })
        assert.match(await oldRow.innerText(), new RegExp(`City Credit Union · Cash · ${closedText}`))
        assert.equal(await closedList.locator('.nw-row-delta').count(), 0, 'no 1-month change on a Closed Account')
        await page.screenshot({ path: `${output}/closed-list-${width}-${scheme}.png`, fullPage: true })
        const figureStart = money(await page.locator(FIGURE).innerText())

        // Its sheet: earlier Balances only, and a Balance on the closing day is refused.
        await oldRow.click()
        let sheet = page.getByRole('dialog', { name: 'Old checking' })
        await sheet.getByText(`${closedText}. It counts as nothing from then on`, { exact: false }).waitFor()
        await sheet.getByLabel('Add an earlier balance').fill('900')
        assert.equal(
          await sheet.getByLabel('Date', { exact: true }).inputValue(),
          iso(new Date(closedOn.getFullYear(), closedOn.getMonth(), 14)),
          'starts the day before it closed',
        )
        await sheet.getByLabel('Date', { exact: true }).fill(iso(closedOn))
        await sheet
          .getByText(
            `Old checking was closed on ${closedText.slice('Closed '.length)}. A balance can only be recorded for a day before then.`,
          )
          .waitFor()
        await page.screenshot({ path: `${output}/closed-sheet-${width}-${scheme}.png` })
        await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()

        // Its name can be reused by a new open Account; reopening is then refused.
        await page.getByRole('button', { name: 'New account' }).click()
        sheet = page.getByRole('dialog', { name: 'New account' })
        await sheet.getByLabel(/^Name/).fill('Old checking')
        await sheet.getByRole('radio', { name: 'Cash' }).click()
        await sheet.getByLabel('Balance', { exact: true }).fill('1,000')
        await sheet.getByRole('button', { name: 'Add account' }).click()
        assert.equal(money(await page.locator(FIGURE).innerText()), add([figureStart, 1_000]))
        await oldRow.click()
        sheet = page.getByRole('dialog', { name: 'Old checking' })
        await sheet.getByRole('button', { name: 'Reopen account' }).click()
        await sheet
          .getByText(
            'You already have an open account called Old checking. Rename one of them before reopening this one.',
          )
          .waitFor()
        await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()

        // Delete asks first, saying how many Balances go and that the chart changes.
        await page
          .getByRole('region', { name: 'Cash', exact: true })
          .locator('.nw-row')
          .filter({ hasText: 'Old checking' })
          .click()
        await page.getByRole('dialog', { name: 'Old checking' }).getByRole('button', { name: 'Delete account' }).click()
        const confirm = page.getByRole('alertdialog', { name: 'Delete Old checking?' })
        await confirm
          .getByText(
            'Old checking and its 1 balance will be deleted. Your Net worth chart will change on every day it counted. This can’t be undone.',
          )
          .waitFor()
        await page.screenshot({ path: `${output}/delete-confirm-${width}-${scheme}.png` })
        await confirm.getByRole('button', { name: 'Delete' }).click()
        assert.equal(
          await page
            .getByRole('region', { name: 'Cash', exact: true })
            .locator('.nw-row')
            .filter({ hasText: 'Old checking' })
            .count(),
          0,
        )
        assert.equal(money(await page.locator(FIGURE).innerText()), figureStart, 'deleted with its Balance')

        // Reopening counts it again from its latest Balance (and, months old, it's Out of date); closing it again today.
        await oldRow.click()
        sheet = page.getByRole('dialog', { name: 'Old checking' })
        const last = money(await sheet.locator('.account-current-amount').innerText())
        await sheet.getByRole('button', { name: 'Reopen account' }).click()
        await sheet.getByRole('button', { name: 'Close account…' }).waitFor()
        await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()
        assert.equal(await page.locator('.nw-closed').count(), 0, 'no Closed list with none closed')
        assert.equal(money(await page.locator(FIGURE).innerText()), add([figureStart, last]))
        // Two to update: the banner counts them and opens the one with the oldest Balance (Old checking).
        await (await bannerSays(page, '2 accounts need updating')).click()
        await page
          .getByRole('dialog', { name: 'Old checking' })
          .getByRole('button', { name: 'Cancel', exact: true })
          .click()
        await page
          .getByRole('region', { name: 'Cash', exact: true })
          .locator('.nw-row')
          .filter({ hasText: 'Old checking' })
          .click()
        sheet = page.getByRole('dialog', { name: 'Old checking' })
        await sheet.getByRole('button', { name: 'Close account…' }).click()
        assert.equal(await sheet.getByLabel('Closing date').inputValue(), iso(now), 'today unless changed')
        await sheet.getByLabel('Closing date').fill(iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)))
        await sheet.getByText('An account can’t be closed on a future day.').waitFor()
        await sheet.getByLabel('Closing date').fill(iso(now))
        await sheet.getByRole('button', { name: 'Close account', exact: true }).click()
        await sheet.getByRole('button', { name: 'Reopen account' }).waitFor()
        await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()
        assert.equal(money(await page.locator(FIGURE).innerText()), figureStart, 'counts as nothing from today')
        await bannerSays(page, STALE_LOAN) // a Closed Account never needs updating

        // A rollover: closing the 401k and recording its amount on the Roth IRA the same day leaves the figure level.
        if (now.getDate() !== 1) {
          await page.locator('.nw-row').filter({ hasText: '401k' }).first().click()
          sheet = page.getByRole('dialog', { name: '401k' })
          const moved = money(await sheet.locator('.account-current-amount').innerText())
          await sheet.getByRole('button', { name: 'Close account…' }).click()
          await sheet.getByRole('button', { name: 'Close account', exact: true }).click()
          await sheet.getByRole('button', { name: 'Cancel', exact: true }).click()
          await page.locator('.nw-row').filter({ hasText: 'Roth IRA' }).first().click()
          sheet = page.getByRole('dialog', { name: 'Roth IRA' })
          const roth = money(await sheet.locator('.account-current-amount').innerText())
          await sheet.getByLabel('Update balance').fill(String(add([roth, moved])))
          await sheet.getByRole('button', { name: 'Save' }).click()
          assert.equal(
            money(await page.locator(FIGURE).innerText()),
            figureStart,
            'the rollover leaves Net worth level',
          )
          assert.match(await page.locator(CHANGE_SHOWN).innerText(), CHANGE)
        }
      }

      if (scheme === 'light') {
        // The update rhythm: Property starts every 6 months, other Kinds monthly; a longer one brings a row up to date.
        await page.locator('.nw-row').filter({ hasText: 'House' }).click()
        let rhythmSheet = page.getByRole('dialog', { name: 'House' })
        const rhythm = rhythmSheet.getByRole('radiogroup', { name: 'Update every' })
        assert.equal(await rhythm.getByRole('radio', { checked: true }).innerText(), '6 months')
        await rhythmSheet.getByRole('button', { name: 'Cancel' }).click()
        await page.locator('.nw-row').filter({ hasText: 'Student loan' }).click()
        rhythmSheet = page.getByRole('dialog', { name: 'Student loan' })
        assert.equal(
          await rhythmSheet
            .getByRole('radiogroup', { name: 'Update every' })
            .getByRole('radio', { checked: true })
            .innerText(),
          'Month',
        )
        await rhythmSheet.getByRole('radio', { name: '3 months' }).click()
        await rhythmSheet.getByRole('button', { name: 'Save' }).click()
        assert.equal(await page.locator('.nw-needs-update').count(), 0, 'nothing shown when none need updating')
        assert.equal(await page.locator('.nw-stale').count(), 0)
        await page.getByRole('button', { name: 'New account' }).click()
        rhythmSheet = page.getByRole('dialog', { name: 'New account' })
        await rhythmSheet.getByRole('radio', { name: 'Property' }).click()
        assert.equal(
          await rhythmSheet
            .getByRole('radiogroup', { name: 'Update every' })
            .getByRole('radio', { checked: true })
            .innerText(),
          '6 months',
        )
        await rhythmSheet.getByRole('radio', { name: 'Cash' }).click()
        assert.equal(
          await rhythmSheet
            .getByRole('radiogroup', { name: 'Update every' })
            .getByRole('radio', { checked: true })
            .innerText(),
          'Month',
        )
        await rhythmSheet.getByRole('button', { name: 'Cancel' }).click()

        // Remind me monthly: an ordinary repeating task in Tasks, and the offer goes.
        await page
          .getByRole('region', { name: 'Monthly reminder' })
          .getByRole('button', { name: 'Remind me monthly' })
          .click()
        assert.equal(await page.getByRole('region', { name: 'Monthly reminder' }).count(), 0)
        assert.match(
          await page.locator('.nw-reminder-added').innerText(),
          /^Added to Tasks: Update net worth, due [A-Z][a-z]{2}, [A-Z][a-z]{2} 1, then on the 1st of every month\.$/,
        )
        await nav.getByRole('button', { name: /^Tasks/ }).click()
        const reminder = page
          .locator(desktop ? '.tb-row' : '.task-row')
          .filter({ hasText: 'Update net worth' })
          .first()
        await reminder.waitFor()
        assert.match(await reminder.innerText(), /Every month on the 1st/)
        await page.screenshot({ path: `${output}/reminder-task-${width}.png` })
        await openNetWorth(page, desktop)
        assert.equal(
          await page.getByRole('region', { name: 'Monthly reminder' }).count(),
          0,
          'no offer while the task is open',
        )

        // Add an Account with a first Balance; a duplicate name is refused.
        await page.getByRole('button', { name: 'New account' }).click()
        let sheet = page.getByRole('dialog', { name: 'New account' })
        await sheet.getByLabel(/^Name/).fill('checking')
        await sheet.getByRole('radio', { name: 'Cash' }).click()
        await sheet.getByRole('button', { name: 'Add account' }).click()
        await sheet.getByText('You already have an account called Checking').waitFor()
        await sheet.getByLabel(/^Name/).fill('Credit union savings')
        await sheet.getByLabel(/^Held at/).fill('Local CU')
        await sheet.getByLabel('Balance', { exact: true }).fill('-5')
        await sheet.getByText('The balance can’t be negative. For a Debt, enter what you owe.').waitFor()
        await sheet.getByLabel('Balance', { exact: true }).fill('$2,500.25')
        await sheet.getByRole('button', { name: 'Add account' }).click()
        const added = page.locator('.nw-row').filter({ hasText: 'Credit union savings' })
        await added.waitFor()
        assert.match(await added.innerText(), /Local CU · Updated today[\s\S]*\$2,500\.25/)

        // Record today's Balance on an existing Account, then correct it: the second replaces the first.
        const before = money(await page.locator(FIGURE).innerText())
        await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
        sheet = page.getByRole('dialog', { name: 'Checking' })
        const old = money(await sheet.locator('.account-current-amount').innerText())
        await sheet.getByLabel('Update balance').fill('10000')
        await sheet.getByRole('button', { name: 'Save' }).click()
        await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
        sheet = page.getByRole('dialog', { name: 'Checking' })
        await sheet.getByLabel('Update balance').fill('10,100')
        await sheet.getByText(/^This replaces the [A-Z][a-z]{2} \d{1,2} balance of \$10,000\.$/).waitFor()
        await sheet.getByRole('button', { name: 'Save' }).click()
        const row = page.locator('.nw-row').filter({ hasText: 'Checking' }).first()
        assert.match(await row.innerText(), /Updated today[\s\S]*\$10,100/)
        assert.equal(
          money(await page.locator(FIGURE).innerText()),
          add([before, 10_100, -old]),
          'Net worth follows the corrected Balance',
        )

        // A backdated Balance: a future day is refused; an earlier one goes into the history, newest first, as Brandon's,
        // and "All" now starts there.
        const futureDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
        const longAgo = new Date(now.getFullYear() - 2, now.getMonth(), 15)
        await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
        sheet = page.getByRole('dialog', { name: 'Checking' })
        await sheet.getByLabel('Update balance').fill('3,000')
        await sheet.getByLabel('Date', { exact: true }).fill(iso(futureDate))
        await sheet.getByText('A balance can’t be dated in the future.').waitFor()
        await sheet.getByLabel('Date', { exact: true }).fill(iso(longAgo))
        await sheet.getByRole('button', { name: 'Save' }).click()
        await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
        sheet = page.getByRole('dialog', { name: 'Checking' })
        const entries = sheet.locator('.balance-entry')
        assert.equal(await entries.count(), 5, 'the 5 newest, then Show all')
        await sheet.getByRole('button', { name: /^Show all \d+ balances$/ }).click()
        // 12 demo Balances (the 1st of each month, so today's replaced the latest one on the 1st), today's and the backdated one.
        const historyCount = now.getDate() === 1 ? 13 : 14
        assert.equal(await entries.count(), historyCount)
        const dates = await sheet.locator('.balance-entry-date').allInnerTexts()
        assert.equal(dates[dates.length - 1], short(longAgo, true), 'oldest last')
        assert.match(await entries.first().innerText(), /You[\s\S]*\$10,100/, 'newest first, recorded by you')
        await page.screenshot({ path: `${output}/history-${width}.png` })
        // Correct the oldest one, then delete it: the figure is untouched (it's long past) but "All" follows it.
        await entries.last().click()
        const editor = sheet.locator('.balance-editor')
        assert.equal(await editor.getByLabel('Amount').inputValue(), '3,000')
        await editor.getByLabel('Amount').fill('3,500')
        await editor.getByRole('button', { name: 'Save', exact: true }).click()
        assert.match(await entries.last().innerText(), /\$3,500/)
        await sheet.getByRole('button', { name: 'Cancel' }).click()
        await periods.getByRole('button', { name: 'All' }).click()
        assert.ok(
          (await page.locator(CHANGE_SHOWN).innerText()).endsWith(`since ${short(longAgo, true)}`),
          'All starts at the backdated Balance',
        )
        // Correcting the latest one changes the figure.
        const figureBefore = money(await page.locator(FIGURE).innerText())
        await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
        sheet = page.getByRole('dialog', { name: 'Checking' })
        await sheet.locator('.balance-entry').first().click()
        await sheet.locator('.balance-editor').getByLabel('Amount').fill('10,000')
        await sheet.locator('.balance-editor').getByRole('button', { name: 'Save', exact: true }).click()
        await sheet.getByRole('button', { name: 'Cancel' }).click()
        assert.equal(
          money(await page.locator(FIGURE).innerText()),
          add([figureBefore, -100]),
          'the corrected latest Balance changes the figure',
        )
        // Deleting the backdated one takes "All" back to the demo's first Balance.
        await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
        sheet = page.getByRole('dialog', { name: 'Checking' })
        await sheet.getByRole('button', { name: /^Show all/ }).click()
        await sheet.locator('.balance-entry').last().click()
        await sheet.locator('.balance-editor').getByRole('button', { name: 'Delete' }).click()
        assert.equal(await sheet.locator('.balance-entry').count(), historyCount - 1)
        await sheet.getByRole('button', { name: 'Cancel' }).click()
        assert.ok(
          (await page.locator(CHANGE_SHOWN).innerText()).endsWith(
            `since ${short(firstDemo, firstDemo.getFullYear() !== now.getFullYear())}`,
          ),
          'All starts at the first remaining Balance',
        )
        await periods.getByRole('button', { name: '1 year' }).click()

        // Changing the Kind says first that the history moves.
        await page.locator('.nw-row').filter({ hasText: 'House' }).click()
        sheet = page.getByRole('dialog', { name: 'House' })
        await sheet.getByRole('radio', { name: 'Debt' }).click()
        await sheet.getByText(/All 12 of House’s balances will move from Property to Debt/).waitFor()
        await page.screenshot({ path: `${output}/kind-warning-${width}.png` })
        await sheet.getByRole('button', { name: 'Cancel' }).click()

        // Search offers the page and no Accounts.
        if (desktop) await page.getByRole('button', { name: /^Search/ }).click()
        else await page.getByRole('button', { name: 'Search' }).click()
        await page.keyboard.type('checking')
        await page.waitForTimeout(300)
        const results = page.getByRole('listbox', { name: 'Results' })
        assert.doesNotMatch(await results.innerText(), /\$\d/, 'search shows no amounts')
        await page.getByRole('combobox', { name: 'Search everything' }).fill('net worth')
        await results.getByRole('option', { name: /Net worth/ }).waitFor()
        // The page, and (made above) the Update net worth task; no Accounts.
        assert.deepEqual(
          await results.locator('.search-section-title').allTextContents(),
          ['Go to', 'Tasks'],
          'only the page and the reminder, no Accounts',
        )
      }
      await context.close()
    })
  }
}

// Import from Fidelity, with the made-up positions file (no real accounts), dated today.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const fidelityDay = (d) => `${MONTHS[d.getMonth()]}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()}`
const positions = readFileSync(
  new URL('../src/lib/fixtures/fidelity-positions-made-up.csv', import.meta.url),
  'utf8',
).replace(/Date downloaded [A-Za-z]{3}-\d{2}-\d{4}/, `Date downloaded ${fidelityDay(nowForTest())}`)
const pickPositions = (page, name = `Portfolio_Positions_${fidelityDay(nowForTest())}.csv`, text = positions) =>
  page.getByTestId('fidelity-file').setInputFiles({ name, mimeType: 'text/csv', buffer: Buffer.from(text) })
for (const scheme of ['light', 'dark']) {
  for (const width of [390, 1280]) {
    jobs.push(async () => {
      const desktop = width > 900
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        timezoneId: 'America/New_York',
        colorScheme: scheme,
      })
      const page = await newPage(context)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(base)
      await openNetWorth(page, desktop)

      // The header's Import from Fidelity button opens the file picker.
      const chooser = page.waitForEvent('filechooser')
      await page.getByRole('button', { name: 'Import from Fidelity', exact: true }).click()
      assert.equal((await chooser).isMultiple(), false)

      // A file that isn't Fidelity's positions file saves nothing and says so.
      await pickPositions(page, 'notes.csv', 'hello,world\n1,2\n')
      await page
        .getByRole('alert')
        .filter({
          hasText: 'This isn’t a Fidelity positions file, or Fidelity may have changed its layout. Nothing was saved.',
        })
        .waitFor()
      assert.equal(await page.getByRole('dialog').count(), 0, 'no review for a wrong file')

      await pickPositions(page)
      let sheet = page.getByRole('dialog', { name: 'Import from Fidelity' })
      await sheet.waitFor()
      assert.match(await sheet.locator('.fr-day').innerText(), /^Balances for [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}$/)
      const rows = sheet.locator('.fr-row')
      assert.equal(await rows.count(), 7, 'every account in the file')
      assert.doesNotMatch(await sheet.innerText(), /Z0000000\d|88800401/, 'account numbers only masked')
      // Linked: checked, naming its Account. A matching name: checked on it. No match: checked on New account.
      const linked = rows.filter({ hasText: 'Individual' }).first()
      assert.match(await linked.innerText(), /Fidelity ••0001[\s\S]*Goes to Brokerage/)
      assert.equal(await linked.getByRole('checkbox').isChecked(), true)
      const roth = rows.filter({ hasText: 'ROTH IRA' })
      assert.equal((await roth.getByRole('combobox').inputValue()) !== '', true)
      assert.equal(await roth.getByRole('checkbox').isChecked(), true)
      const plan = rows.filter({ hasText: '401(K) PLAN' })
      assert.equal(await plan.getByRole('checkbox').isChecked(), true)
      assert.equal(await plan.getByRole('combobox', { name: 'Goes to' }).inputValue(), 'new')
      assert.equal(await plan.getByRole('textbox', { name: 'Name' }).inputValue(), 'MADE-UP CO 401(K) PLAN')
      assert.equal(
        await plan.getByRole('combobox', { name: 'Kind' }).inputValue(),
        'retirement',
        'Kind guessed from the name',
      )
      assert.equal(
        await rows.filter({ hasText: 'Cash Management' }).getByRole('combobox', { name: 'Kind' }).inputValue(),
        'cash',
      )
      const offered = await plan.getByRole('combobox', { name: 'Goes to' }).locator('option').allInnerTexts()
      assert.ok(
        !offered.includes('Brokerage') &&
          !offered.includes('Roth IRA') &&
          !offered.includes('House') &&
          !offered.includes('Mortgage'),
        `offered: ${offered}`,
      )
      assert.ok(
        offered.includes('401k') &&
          offered.includes('HSA') &&
          offered.includes('New account') &&
          offered.includes('Ignore'),
      )
      await plan.getByRole('combobox', { name: 'Goes to' }).selectOption({ label: '401k' })
      assert.equal(await plan.getByRole('checkbox').isChecked(), true, 'picking an Account checks the row')
      assert.match(await plan.innerText(), /First balance|since/)
      // A row opens to list its Holdings, pending activity included.
      await linked.locator('.fr-holdings summary').click()
      assert.equal(await linked.locator('.fr-holdings li').count(), 4)
      assert.match(await linked.locator('.fr-holdings').innerText(), /Pending activity[\s\S]*-\$87\.45/)
      assert.match(await linked.innerText(), /\$12,327\.05/)
      await page.screenshot({ path: `${output}/fidelity-review-${scheme}-${width}.png` })
      await sheet.getByRole('button', { name: 'Cancel' }).click()
      await sheet.waitFor({ state: 'detached' })

      // Hide amounts covers every figure and quantity in the review.
      await page.getByRole('button', { name: 'Hide amounts' }).click()
      await pickPositions(page)
      sheet = page.getByRole('dialog', { name: 'Import from Fidelity' })
      await sheet.locator('.fr-row').first().locator('.fr-holdings summary').click()
      const hiddenText = await sheet.innerText()
      assert.doesNotMatch(hiddenText, /\$/, 'no dollar figure in the review')
      assert.match(hiddenText, /•••• shares/, 'quantities are dots')
      await sheet.getByRole('button', { name: 'Cancel' }).click()
      await page.getByRole('button', { name: 'Show amounts' }).click()

      // Save: new Accounts first, then each link, then the Balance for the file's day, recorded by "Fidelity file".
      await pickPositions(page)
      sheet = page.getByRole('dialog', { name: 'Import from Fidelity' })
      const fileRow = (text) => sheet.locator('.fr-row').filter({ hasText: text })
      await fileRow('401(K) PLAN').getByRole('combobox', { name: 'Goes to' }).selectOption({ label: '401k' })
      // A new Account named like an open one is refused on its row, and Save waits until it's fixed.
      const hsa = fileRow('Health Savings Account')
      await hsa.getByRole('textbox', { name: 'Name' }).fill('hsa')
      await hsa.getByRole('alert').filter({ hasText: 'You already have an account called HSA' }).waitFor()
      assert.equal(await sheet.getByRole('button', { name: /^Save/ }).isDisabled(), true, 'Save held on a name clash')
      await hsa.getByRole('textbox', { name: 'Name' }).fill('Fidelity HSA')
      await hsa.getByRole('combobox', { name: 'Kind' }).selectOption('retirement')
      assert.equal(await hsa.getByRole('alert').count(), 0)
      // Ignore: unchecked, no Balance; remembered on Save.
      const rhrp = fileRow('RHRP')
      await rhrp.getByRole('combobox', { name: 'Goes to' }).selectOption('ignore')
      assert.equal(await rhrp.getByRole('checkbox').isChecked(), false)
      assert.equal(await rhrp.getByRole('checkbox').isDisabled(), true)
      await page.screenshot({ path: `${output}/fidelity-new-${scheme}-${width}.png` })
      await sheet.getByRole('button', { name: 'Save 6 balances' }).click()
      await sheet.waitFor({ state: 'detached' })
      await page
        .getByRole('status')
        .filter({ hasText: /^Updated 6 accounts from Fidelity · [A-Z][a-z]{2} \d{1,2}$/ })
        .waitFor()
      // The new Account, under the Kind picked for it, held at Fidelity.
      const retirement = page.getByRole('region', { name: 'Retirement' })
      assert.match(
        await retirement.locator('.nw-row').filter({ hasText: 'Fidelity HSA' }).innerText(),
        /Fidelity · Updated today · Fidelity file[\s\S]*\$11,307\.10/,
      )
      assert.equal(
        await page.locator('.nw-row').filter({ hasText: 'RHRP' }).count(),
        0,
        'nothing made for an ignored account',
      )
      const row401k = page.locator('.nw-row').filter({ hasText: '401k' })
      assert.match(await row401k.innerText(), /Fidelity · Updated today · Fidelity file[\s\S]*\$191,397\.94/)
      await page.screenshot({ path: `${output}/fidelity-saved-${scheme}-${width}.png` })
      await row401k.click()
      sheet = page.getByRole('dialog', { name: '401k' })
      assert.match(
        await sheet.locator('.balance-entry').first().innerText(),
        /Fidelity file · Holdings[\s\S]*\$191,397\.94/,
      )
      // The upload's Holdings are the newest: today's, largest first.
      assert.equal(
        await sheet.locator('section.holdings').first().locator('h3').textContent(),
        `Holdings · ${short(nowForTest())}`,
      )
      assert.match(
        await sheet.locator('section.holdings').first().locator('.holding').first().innerText(),
        /MADE-UP|FUND|INDEX/i,
      )
      await sheet.getByRole('button', { name: 'Cancel' }).click()

      // The next upload needs no setup: every row goes where it went, and the ignored one is listed at the bottom.
      await pickPositions(page)
      sheet = page.getByRole('dialog', { name: 'Import from Fidelity' })
      await sheet.locator('.fr-row').first().waitFor()
      assert.equal(await sheet.locator('.fr-row').count(), 6)
      assert.equal(await sheet.locator('.fr-row select').count(), 0, 'nothing to pick')
      assert.match(
        await sheet.locator('.fr-row').filter({ hasText: '401(K) PLAN' }).innerText(),
        /Goes to 401k[\s\S]*No change[\s\S]*Replaces your/,
      )
      assert.match(
        await sheet.locator('.fr-row').filter({ hasText: 'Health Savings Account' }).innerText(),
        /Goes to Fidelity HSA/,
      )
      assert.match(await sheet.getByRole('region', { name: 'Ignored' }).innerText(), /RHRP®[\s\S]*Fidelity ••0006/)
      assert.equal(await sheet.getByRole('button', { name: 'Save 6 balances' }).isEnabled(), true)
      // Stop ignoring brings it into the rows at once, unlinked, with the review still open and the other rows as they were.
      await sheet.getByRole('region', { name: 'Ignored' }).scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${output}/fidelity-ignored-${scheme}-${width}.png` })
      await sheet.getByRole('button', { name: 'Stop ignoring RHRP® (••0006)' }).click()
      const back = sheet.locator('.fr-row').filter({ hasText: 'RHRP' })
      await back.waitFor()
      assert.equal(await sheet.locator('.fr-row').count(), 7)
      assert.equal(await back.getByRole('combobox', { name: 'Goes to' }).inputValue(), 'new')
      assert.equal(await back.getByRole('checkbox').isChecked(), true)
      assert.equal(await sheet.getByRole('region', { name: 'Ignored' }).count(), 0)
      assert.match(await sheet.locator('.fr-row').filter({ hasText: '401(K) PLAN' }).innerText(), /Goes to 401k/)
      await page.screenshot({ path: `${output}/fidelity-unignored-${scheme}-${width}.png` })
      await sheet.getByRole('button', { name: 'Cancel' }).click()
      await sheet.waitFor({ state: 'detached' })

      // An unlinked Account's sheet shows no link; a linked one's shows Fidelity's name and the masked number.
      await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
      sheet = page.getByRole('dialog', { name: 'Checking' })
      await sheet.waitFor()
      assert.equal(
        await sheet.getByRole('region', { name: 'Fidelity link' }).count(),
        0,
        'no link on an unlinked Account',
      )
      await sheet.getByRole('button', { name: 'Cancel' }).click()
      await row401k.click()
      sheet = page.getByRole('dialog', { name: '401k' })
      const linkSection = sheet.getByRole('region', { name: 'Fidelity link' })
      assert.match(await linkSection.innerText(), /MADE-UP CO 401\(K\) PLAN[\s\S]*Fidelity ••0401/)
      assert.doesNotMatch(await sheet.innerText(), /88800401/, 'never the full number')
      // Remove link asks first; Keep it leaves it.
      await linkSection.getByRole('button', { name: 'Remove link…' }).click()
      assert.match(
        await linkSection.innerText(),
        /The next Fidelity file will ask where MADE-UP CO 401\(K\) PLAN \(Fidelity ••0401\) goes\. 401k and its balances stay as they are\./,
      )
      await page.screenshot({ path: `${output}/fidelity-remove-link-${scheme}-${width}.png` })
      await linkSection.getByRole('button', { name: 'Keep it' }).click()
      await linkSection.getByRole('button', { name: 'Remove link…' }).click()
      await linkSection.getByRole('button', { name: 'Remove link', exact: true }).click()
      await linkSection.waitFor({ state: 'detached' })
      // Only the link goes: the Balance and its "Fidelity file" label stay.
      assert.match(await sheet.locator('.balance-entry').first().innerText(), /Fidelity file[\s\S]*\$191,397\.94/)
      await sheet.getByRole('button', { name: 'Cancel' }).click()
      assert.match(await row401k.innerText(), /Updated today · Fidelity file[\s\S]*\$191,397\.94/)

      // The next upload asks where it goes again, with 401k offered.
      await pickPositions(page)
      sheet = page.getByRole('dialog', { name: 'Import from Fidelity' })
      const asked = sheet.locator('.fr-row').filter({ hasText: '401(K) PLAN' })
      await asked.waitFor()
      assert.ok(
        (await asked.getByRole('combobox', { name: 'Goes to' }).locator('option').allInnerTexts()).includes('401k'),
        '401k offered again',
      )
      await sheet.getByRole('button', { name: 'Cancel' }).click()
      await context.close()
    })
  }
}

// Holdings: the demo's 401k has them on this month's and last month's Balances (both from Fidelity files); the
// brokerage's are from last month, with an agent's Balance since.
for (const scheme of ['light', 'dark']) {
  for (const width of [390, 1280]) {
    jobs.push(async () => {
      const desktop = width > 900
      const context = await browser.newContext({
        viewport: { width, height: 900 },
        timezoneId: 'America/New_York',
        colorScheme: scheme,
      })
      const page = await newPage(context)
      page.on('pageerror', (error) => errors.push(error.message))
      await page.goto(base)
      await openNetWorth(page, desktop)
      const now = nowForTest()
      const thisFirst = new Date(now.getFullYear(), now.getMonth(), 1)
      const lastFirst = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const dayOf = (d) => short(d, d.getFullYear() !== now.getFullYear())
      const open = async (name) => {
        await page.locator('.nw-row').filter({ hasText: name }).first().click()
        const sheet = page.getByRole('dialog', { name })
        await sheet.waitFor()
        return sheet
      }
      const close = async (sheet) => {
        await sheet.getByRole('button', { name: 'Cancel', exact: true }).last().click()
        await sheet.waitFor({ state: 'detached' })
      }

      // The section: the newest day's Holdings, largest value first, with share, quantity and gain or loss.
      let sheet = await open('401k')
      let section = sheet.locator('section.holdings').first()
      assert.equal(await section.locator('h3').textContent(), `Holdings · ${dayOf(thisFirst)}`)
      assert.equal(await section.locator('.holdings-note').count(), 0)
      const items = section.locator('.holding')
      assert.equal(await items.count(), 4)
      assert.match(
        await items.first().innerText(),
        /FIDELITY 500 INDEX FUND[\s\S]*FXAIX[\s\S]*shares[\s\S]*\+\$[\d,.]+ gain[\s\S]*\$[\d,.]+[\s\S]*56%/,
      )
      assert.match(await items.filter({ hasText: 'US BOND' }).innerText(), /-\$[\d,.]+ loss/)
      // Cash has no quantity or cost basis, so no shares and no gain.
      assert.doesNotMatch(await items.last().innerText(), /shares|gain|loss/)
      const values = (await section.locator('.holding-value').allInnerTexts()).map(money)
      assert.deepEqual(
        values,
        [...values].sort((a, b) => b - a),
        'largest first',
      )
      assert.equal(
        add(values),
        money(await sheet.locator('.account-current-amount').innerText()),
        'they add up to the Balance',
      )
      await page.screenshot({ path: `${output}/holdings-${scheme}-${width}.png` })

      // An earlier day's, from the Balance history, with the warning before it's changed.
      const earlier = sheet.locator('.balance-entry').nth(1)
      assert.match(await earlier.innerText(), /Fidelity file · Holdings/)
      await earlier.click()
      const editor = sheet.locator('.balance-editor')
      assert.equal(await editor.locator('.holdings h3').textContent(), `Holdings · ${dayOf(lastFirst)}`)
      assert.equal(await editor.locator('.holding').count(), 4)
      assert.equal(
        await editor.getByRole('note').innerText(),
        'Changing this balance’s amount or day, or deleting it, removes its Holdings.',
      )
      await page.screenshot({ path: `${output}/holdings-history-${scheme}-${width}.png` })
      // Correcting it removes them: the entry is now Brandon's, with no Holdings.
      await editor.getByLabel('Amount').fill('100000')
      await editor.getByRole('button', { name: 'Save' }).click()
      assert.match(await sheet.locator('.balance-entry').nth(1).innerText(), /^[\s\S]*You[\s\S]*\$100,000$/)
      await sheet.locator('.balance-entry').nth(1).click()
      assert.equal(await sheet.locator('.balance-editor .holdings').count(), 0)
      assert.equal(await sheet.locator('.balance-editor').getByRole('note').count(), 0)
      await sheet.locator('.balance-editor').getByRole('button', { name: 'Cancel' }).click()

      // Typing a Balance on the day of a file's says it removes its Holdings; saved, the Account has none left.
      await sheet.getByLabel('Update balance').fill('200000')
      await sheet.getByLabel('Date', { exact: true }).first().fill(iso(thisFirst))
      assert.match(
        await sheet.locator('.field-hint').filter({ hasText: 'This replaces' }).innerText(),
        new RegExp(
          `^This replaces the ${dayOf(thisFirst)} balance of \\$[\\d,.]+ from the Fidelity file and removes its Holdings\\.$`,
        ),
      )
      await sheet.getByRole('button', { name: 'Save', exact: true }).click()
      await sheet.waitFor({ state: 'detached' })
      sheet = await open('401k')
      assert.equal(await sheet.locator('section.holdings').count(), 0, 'no Holdings left: no section')
      await close(sheet)

      // An Account with no Holdings shows no section.
      sheet = await open('HSA')
      assert.equal(await sheet.locator('section.holdings').count(), 0)
      await close(sheet)

      // Newer Balance than the Holdings: it says so.
      sheet = await open('Brokerage')
      section = sheet.locator('section.holdings').first()
      assert.equal(await section.locator('h3').textContent(), `Holdings · ${dayOf(lastFirst)}`)
      assert.equal(await section.locator('.holdings-note').innerText(), 'Balance updated since')
      assert.match(await section.innerText(), /Pending activity[\s\S]*-\$/)
      // The delete confirmation counts them with the Balances.
      await sheet.getByRole('button', { name: 'Delete account' }).click()
      const confirm = page.getByRole('alertdialog', { name: 'Delete Brokerage?' })
      assert.match(await confirm.innerText(), /Brokerage, its 12 balances and 1 day of Holdings will be deleted\./)
      await confirm.getByRole('button', { name: 'Cancel' }).click()

      // Hide amounts: quantities, values and gains are dots; names, symbols and shares stay.
      await page.getByRole('button', { name: 'Hide amounts' }).click()
      sheet = await open('Brokerage')
      section = sheet.locator('section.holdings').first()
      const hiddenText = seen(await section.innerText())
      assert.doesNotMatch(hiddenText, /\$|\d+(\.\d+)? shares/, 'no figure or quantity')
      assert.match(
        hiddenText,
        /FIDELITY ZERO TOTAL MARKET INDEX[\s\S]*FZROX[\s\S]*••••\s*shares[\s\S]*••••\s*gain or loss[\s\S]*62%/,
      )
      await sheet.locator('.balance-entry').nth(1).click()
      assert.doesNotMatch(seen(await sheet.locator('.balance-editor .holdings').innerText()), /\$/)
      await page.screenshot({ path: `${output}/holdings-hidden-${scheme}-${width}.png` })
      await context.close()
    })
  }
}

// The browser won't store anything: the page still opens showing amounts and the button still works.
{
  jobs.push(async () => {
    const context = await browser.newContext({ viewport: { width: 390, height: 900 }, timezoneId: 'America/New_York' })
    await context.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException('Blocked', 'SecurityError')
      }
    })
    const page = await newPage(context)
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(base)
    await openNetWorth(page, false)
    await page.getByRole('button', { name: 'Hide amounts' }).click()
    await assertHidden(page, false)
    await page.reload()
    await openNetWorth(page, false)
    assert.equal(
      await page.getByRole('button', { name: 'Hide amounts' }).count(),
      1,
      'not remembered, but the page works',
    )
    await context.close()
  })
}

// The top of the page on a 390×844 phone: with the monthly reminder turned down (its usual state), the Retirement group
// and its first Account show above the tab bar; at 375px all three periods still fit.
for (const [width, height] of [
  [390, 844],
  [375, 812],
]) {
  jobs.push(async () => {
    const context = await browser.newContext({ viewport: { width, height }, timezoneId: 'America/New_York' })
    await context.addInitScript(() => localStorage.setItem('cc-networth-reminder-off', '1'))
    const page = await newPage(context)
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(base)
    await openNetWorth(page, false)
    const tabTop = (await page.locator('.tabbar').boundingBox()).y
    const head = await page
      .getByRole('region', { name: 'Retirement', exact: true })
      .locator('.nw-group-head')
      .boundingBox()
    const firstRow = await page
      .getByRole('region', { name: 'Retirement', exact: true })
      .locator('.nw-row')
      .first()
      .boundingBox()
    if (width === 390)
      assert.ok(
        head.y + head.height <= tabTop && firstRow.y + firstRow.height <= tabTop,
        `Retirement above the fold (${firstRow.y + firstRow.height} vs ${tabTop})`,
      )
    const figure = await page.locator('.nw-figure-amount').boundingBox()
    const periods = await page.getByRole('group', { name: 'Period' }).boundingBox()
    assert.ok(figure.height < 60, 'the total on one line')
    const plot = await page.getByRole('group', { name: /^Net worth chart/ }).boundingBox()
    assert.ok(Math.abs(plot.height - 150) <= 5, `the chart is ${plot.height}px tall`)
    assert.ok(periods.y > plot.y + plot.height, 'the periods are below the chart')
    assert.equal(
      await page.locator('.net-worth').evaluate((el) => el.scrollWidth > el.clientWidth),
      false,
      'no sideways scroll',
    )
    await assertDeltas(page)
    await page.screenshot({ path: `${output}/hero-${width}x${height}.png` })
    await context.close()
  })
}

// The needs-updating banner moves on as Balances are recorded: a new Account with no Balance comes first, then the
// stale Student loan, then nothing.
for (const [scheme, width] of [
  ['light', 375],
  ['light', 390],
  ['dark', 1280],
]) {
  jobs.push(async () => {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      timezoneId: 'America/New_York',
      colorScheme: scheme,
    })
    const page = await newPage(context)
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(base)
    await openNetWorth(page, width >= 900)
    await page.getByRole('button', { name: 'New account' }).click()
    let sheet = page.getByRole('dialog', { name: 'New account' })
    await sheet.getByLabel(/^Name/).fill('Car loan')
    await sheet.getByRole('radio', { name: 'Debt' }).click()
    await sheet.getByRole('button', { name: 'Add account' }).click()
    await sheet.waitFor({ state: 'detached' })
    await (await bannerSays(page, '2 accounts need updating')).click()
    sheet = page.getByRole('dialog', { name: 'Car loan' })
    await sheet.getByLabel('Update balance').fill('12,000')
    await sheet.getByRole('button', { name: 'Save' }).click()
    await sheet.waitFor({ state: 'detached' })
    await page.screenshot({ path: `${output}/stale-banner-${width}-${scheme}.png` })
    await (await bannerSays(page, STALE_LOAN)).click()
    sheet = page.getByRole('dialog', { name: 'Student loan' })
    await sheet
      .getByLabel('Update balance')
      .fill(String(money(await sheet.locator('.account-current-amount').innerText())))
    await sheet.getByRole('button', { name: 'Save' }).click()
    await sheet.waitFor({ state: 'detached' })
    assert.equal(await page.locator('.nw-needs-update').count(), 0, 'gone once every Account is up to date')
    // A long name wraps onto a second line rather than losing what's wrong with it.
    await page.getByRole('button', { name: 'New account' }).click()
    sheet = page.getByRole('dialog', { name: 'New account' })
    await sheet.getByLabel(/^Name/).fill('High-yield savings at the credit union')
    await sheet.getByRole('radio', { name: 'Cash' }).click()
    await sheet.getByRole('button', { name: 'Add account' }).click()
    await sheet.waitFor({ state: 'detached' })
    const long = await bannerSays(page, 'High-yield savings at the credit union has no balance yet')
    if (width < 900) assert.ok((await long.boundingBox()).height > 50, 'two lines on the phone')
    await page.screenshot({ path: `${output}/stale-banner-long-${width}-${scheme}.png` })
    await context.close()
  })
}

await Promise.all(
  Array.from({ length: 4 }, async () => {
    for (let job = jobs.shift(); job; job = jobs.shift()) await job()
  }),
)
await browser.close()
assert.deepEqual(errors, [])
console.log(
  'PASS: demo Accounts in every Kind; figure, totals, subtotals and bar agree; the header’s Import from Fidelity, Hide amounts, History starts and + at 44px with the title on one line; the page’s top (the total with quieter cents, 3M/1Y/All, the change line, Assets against Debts, History starts, Asset mix) with Retirement above the fold at 390×844; add with a first Balance; duplicate and negative refused; same-day correction replaces; chart opens on a year with the change line, readout and period switch; history start date (future refused, clamps periods, today degrades cleanly, clear restores first Balance); future date refused; backdated Balance in the history and the All period; history corrected and deleted; Kind-change warning; search offers the page only; no amounts on Today; Out of date mark, the needs-updating banner naming the account and opening the oldest one’s sheet, moving on as balances are recorded, rhythm defaults and a longer rhythm clearing it; Remind me monthly making the repeating task in Tasks; Not now kept after a reload; 1-month changes on updated rows (none on the stale Student loan or Closed rows, dots under Hide amounts); Closed list, closing, reopening, a reused name, Delete with its confirmation and a level rollover; Hide amounts on the page, chart and sheet (kept after a reload, working with blocked storage); Import from Fidelity (wrong file refused, review, placing an account, a new Account with its Kind changed, a name clash holding Save, ignoring an account, Holdings, hidden amounts, saving with the Fidelity file label, a second upload needing no setup with the ignored account listed, Stop ignoring bringing it back into the rows, an Account’s Fidelity link shown masked and removed with its Balances kept, then asked about again); Holdings (the section, largest first, adding up, updated since, none without, an earlier day from the history, the correction warning and removal, typing over, Hide amounts, the delete count, an upload’s); 390/1280px in both themes; no browser errors.',
)
