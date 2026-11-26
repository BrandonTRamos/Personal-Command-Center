// Run against VITE_DEMO=1 npm run dev. Uses in-memory demo data; makes no backend writes.
// Checks the Net worth page: demo Accounts in every Kind, the figure and totals agreeing with the rows, adding an
// Account with a first Balance, a duplicate name refused, recording and correcting today's Balance, the Kind-change
// warning, search's page entry, and no dollar amount on Today; Out of date (the demo's stale Student loan, the count,
// a rhythm changing it) and the monthly reminder (Remind me monthly making the repeating task in Tasks; Not now kept
// after a reload); at phone and desktop widths in both themes.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright'

const base = process.env.NET_WORTH_TEST_URL ?? 'http://127.0.0.1:5173/'
const output = process.env.NET_WORTH_TEST_OUTPUT ?? '.superpowers/net-worth/browser'
await mkdir(output, { recursive: true })
const browser = await chromium.launch({ headless: true })
const errors = []
const money = (text) => Number(text.replace(/[^0-9.-]/g, ''))
// Adds in whole cents, as the page does.
const add = (amounts) => amounts.reduce((cents, a) => cents + Math.round(a * 100), 0) / 100
const KINDS = ['Retirement', 'Investments', 'Cash', 'Property', 'Debt']

for (const scheme of ['light', 'dark']) {
  for (const width of [390, 1280]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, timezoneId: 'America/New_York', colorScheme: scheme })
    const page = await context.newPage()
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(base)
    const desktop = width >= 900
    const nav = page.getByRole('navigation', { name: 'Main', exact: true })

    if (desktop) await nav.getByRole('button', { name: 'Net worth', exact: true }).click()
    else {
      await nav.getByRole('button', { name: 'More', exact: true }).click()
      await page.locator('.more-link').filter({ hasText: 'Net worth' }).click()
    }
    await page.locator('.net-worth .nw-figure').waitFor()

    // Every Kind is there, and the figure, totals and subtotals agree with the rows.
    const heads = await page.locator('.nw-group-head .nw-group-name').allTextContents()
    assert.deepEqual(heads.map((h) => h.trim()), KINDS)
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
    assert.equal(money(await page.locator('.nw-figure-amount').innerText()), add([assetsTile, -debtsTile]), 'Net worth is Assets minus Debts')
    assert.equal(await page.locator('.nw-bar span').count(), 4, 'The bar has the four Asset Kinds, not Debt')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, 'no sideways scroll')

    // Out of date: the demo's Student loan stopped two months ago; it's marked (icon and words) and counted, and
    // still counts at its last Balance (the Debt subtotal above came from the rows).
    assert.equal((await page.locator('.nw-needs-update').innerText()).trim(), '1 account needs updating')
    const stale = page.locator('.nw-row').filter({ hasText: 'Student loan' })
    assert.match(await stale.locator('.nw-stale').innerText(), /^Out of date · Updated [A-Z][a-z]{2} 1$/)
    assert.equal(await stale.locator('.nw-stale svg').count(), 1, 'a marker, not colour alone')
    assert.match(await stale.locator('.nw-row-amount').innerText(), /^\$/)
    assert.equal(await page.locator('.nw-stale').count(), 1, 'the other rows are current')
    await page.getByRole('region', { name: 'Monthly reminder' }).waitFor()
    await page.screenshot({ path: `${output}/net-worth-${width}-${scheme}.png`, fullPage: true })

    // None of the page's amounts shows on Today.
    const amounts = [...(await page.locator('.nw-row-amount, .nw-figure-amount, .nw-total strong, .nw-subtotal').allTextContents())].map((t) => t.replace(' owed', '').trim()).filter((t) => t.startsWith('$'))
    await nav.getByRole('button', { name: 'Today', exact: true }).click()
    await page.waitForTimeout(300)
    const todayText = await page.locator(desktop ? '.dt-main' : '.main').innerText()
    for (const amount of amounts) assert.ok(!todayText.includes(amount), `Today doesn't show ${amount}`)
    if (desktop) await nav.getByRole('button', { name: 'Net worth', exact: true }).click()
    else {
      await nav.getByRole('button', { name: 'More', exact: true }).click()
      await page.locator('.more-link').filter({ hasText: 'Net worth' }).click()
    }
    await page.locator('.net-worth .nw-figure').waitFor()

    if (scheme === 'dark') {
      // Not now hides the offer, and it stays hidden on this device after a reload.
      await page.getByRole('region', { name: 'Monthly reminder' }).getByRole('button', { name: 'Not now' }).click()
      assert.equal(await page.getByRole('region', { name: 'Monthly reminder' }).count(), 0)
      await page.reload()
      if (desktop) await nav.getByRole('button', { name: 'Net worth', exact: true }).click()
      else {
        await nav.getByRole('button', { name: 'More', exact: true }).click()
        await page.locator('.more-link').filter({ hasText: 'Net worth' }).click()
      }
      await page.locator('.net-worth .nw-figure').waitFor()
      await page.waitForTimeout(200)
      assert.equal(await page.getByRole('region', { name: 'Monthly reminder' }).count(), 0, 'Not now is remembered')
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
      assert.equal(await rhythmSheet.getByRole('radiogroup', { name: 'Update every' }).getByRole('radio', { checked: true }).innerText(), 'Month')
      await rhythmSheet.getByRole('radio', { name: '3 months' }).click()
      await rhythmSheet.getByRole('button', { name: 'Save' }).click()
      assert.equal(await page.locator('.nw-needs-update').count(), 0, 'nothing shown when none need updating')
      assert.equal(await page.locator('.nw-stale').count(), 0)
      await page.getByRole('button', { name: 'New account' }).click()
      rhythmSheet = page.getByRole('dialog', { name: 'New account' })
      await rhythmSheet.getByRole('radio', { name: 'Property' }).click()
      assert.equal(await rhythmSheet.getByRole('radiogroup', { name: 'Update every' }).getByRole('radio', { checked: true }).innerText(), '6 months')
      await rhythmSheet.getByRole('radio', { name: 'Cash' }).click()
      assert.equal(await rhythmSheet.getByRole('radiogroup', { name: 'Update every' }).getByRole('radio', { checked: true }).innerText(), 'Month')
      await rhythmSheet.getByRole('button', { name: 'Cancel' }).click()

      // Remind me monthly: an ordinary repeating task in Tasks, and the offer goes.
      await page.getByRole('region', { name: 'Monthly reminder' }).getByRole('button', { name: 'Remind me monthly' }).click()
      assert.equal(await page.getByRole('region', { name: 'Monthly reminder' }).count(), 0)
      assert.match(await page.locator('.nw-reminder-added').innerText(), /^Added to Tasks: Update net worth, due [A-Z][a-z]{2}, [A-Z][a-z]{2} 1, then on the 1st of every month\.$/)
      await nav.getByRole('button', { name: 'Tasks', exact: true }).click()
      const reminder = page.locator(desktop ? '.tb-row' : '.task-row').filter({ hasText: 'Update net worth' }).first()
      await reminder.waitFor()
      assert.match(await reminder.innerText(), /Every month on the 1st/)
      await page.screenshot({ path: `${output}/reminder-task-${width}.png` })
      if (desktop) await nav.getByRole('button', { name: 'Net worth', exact: true }).click()
      else {
        await nav.getByRole('button', { name: 'More', exact: true }).click()
        await page.locator('.more-link').filter({ hasText: 'Net worth' }).click()
      }
      await page.locator('.net-worth .nw-figure').waitFor()
      assert.equal(await page.getByRole('region', { name: 'Monthly reminder' }).count(), 0, 'no offer while the task is open')

      // Add an Account with a first Balance; a duplicate name is refused.
      await page.getByRole('button', { name: 'New account' }).click()
      let sheet = page.getByRole('dialog', { name: 'New account' })
      await sheet.getByLabel(/^Name/).fill('checking')
      await sheet.getByRole('radio', { name: 'Cash' }).click()
      await sheet.getByRole('button', { name: 'Add account' }).click()
      await sheet.getByText('You already have an account called Checking').waitFor()
      await sheet.getByLabel(/^Name/).fill('Credit union savings')
      await sheet.getByLabel(/^Held at/).fill('Local CU')
      await sheet.getByLabel(/^Balance today/).fill('-5')
      await sheet.getByText('The balance can’t be negative. For a Debt, enter what you owe.').waitFor()
      await sheet.getByLabel(/^Balance today/).fill('$2,500.25')
      await sheet.getByRole('button', { name: 'Add account' }).click()
      const added = page.locator('.nw-row').filter({ hasText: 'Credit union savings' })
      await added.waitFor()
      assert.match(await added.innerText(), /Local CU · Updated today[\s\S]*\$2,500\.25/)

      // Record today's Balance on an existing Account, then correct it: the second replaces the first.
      const before = money(await page.locator('.nw-figure-amount').innerText())
      await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
      sheet = page.getByRole('dialog', { name: 'Checking' })
      const old = money(await sheet.locator('.account-current-amount').innerText())
      await sheet.getByLabel(/^Update balance/).fill('10000')
      await sheet.getByRole('button', { name: 'Save' }).click()
      await page.locator('.nw-row').filter({ hasText: 'Checking' }).first().click()
      sheet = page.getByRole('dialog', { name: 'Checking' })
      await sheet.getByLabel(/^Update balance/).fill('10,100')
      await sheet.getByRole('button', { name: 'Save' }).click()
      const row = page.locator('.nw-row').filter({ hasText: 'Checking' }).first()
      assert.match(await row.innerText(), /Updated today[\s\S]*\$10,100/)
      assert.equal(money(await page.locator('.nw-figure-amount').innerText()), add([before, 10_100, -old]), 'Net worth follows the corrected Balance')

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
      assert.deepEqual(await results.locator('.search-section-title').allTextContents(), ['Go to', 'Tasks'], 'only the page and the reminder, no Accounts')
    }
    await context.close()
  }
}

await browser.close()
assert.deepEqual(errors, [])
console.log('PASS: demo Accounts in every Kind; figure, totals, subtotals and bar agree; add with a first Balance; duplicate and negative refused; same-day correction replaces; Kind-change warning; search offers the page only; no amounts on Today; Out of date mark and count, rhythm defaults and a longer rhythm clearing it; Remind me monthly making the repeating task in Tasks; Not now kept after a reload; 390/1280px in both themes; no browser errors.')
