// Ticket 07. Run on loopback with demo records only. See evidence/07 for comparisons.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'
import { button, heading, chart, section, visit } from './07-visit.mjs'

const periods = (page) => page.getByRole('group', { name: 'Period' })

async function worthLayout(page) {
  const hero = page.getByRole('region', { name: 'Net worth today' })
  assert.match(await hero.evaluate((el) => getComputedStyle(el).backgroundImage), /linear-gradient/)
  if (page.viewportSize().width >= 900) assert.equal(await button(page, 'New account').innerText(), 'New account')
  const plot = await chart(page).boundingBox()
  const picker = await periods(page).boundingBox()
  assert.ok(picker.y > plot.y + plot.height, 'Period control follows the plot and dates')
  assert.equal(await page.getByText('Total net worth', { exact: true }).count(), 1)
  assert.equal(await button(periods(page), '1 year').getAttribute('aria-pressed'), 'true')
}

async function fits(page, width, targets) {
  for (const size of width < 900 ? [375, 430, 899] : [900, 1440]) {
    await page.setViewportSize({ width: size, height: 844 })
    for (const target of targets) {
      const box = await target.boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= size + 1, 'Fits at ' + size)
      assert.ok(
        await target.evaluate((el) => {
          for (let node = el; node; node = node.parentElement) {
            if (node.scrollWidth > node.clientWidth + 1) return false
          }
          return true
        }),
        'No horizontal scrolling at ' + size,
      )
    }
  }
}

async function layout(open) {
  for (const width of [390, 1216]) {
    const { page } = await open({
      width,
      theme: 'light',
      before: (tab) => tab.setDefaultTimeout(90000),
    })
    await visit(page, width, 'Net worth')
    await worthLayout(page)
    const mix = heading(page, 'Asset mix')
    const accounts = heading(page, 'Accounts')
    assert.equal(await mix.count(), 1, 'Asset mix has its own heading')
    const list = await accounts.boundingBox()
    const allocation = await mix.boundingBox()
    if (width < 900) assert.ok(allocation.y > list.y)
    else assert.ok(allocation.x < list.x)
    await fits(page, width, [
      mix,
      accounts,
      button(page, 'New account'),
      periods(page),
      button(page, /^Student loan Nelnet/),
    ])
    await button(page, 'Hide amounts').click()
    assert.doesNotMatch(await page.locator('body').innerText(), /\$/)
    await page.close()
  }

  for (const width of [390, 1216]) {
    const { page } = await open({
      width,
      theme: 'light',
      before: (tab) => tab.setDefaultTimeout(90000),
    })
    await visit(page, width, 'AWS')
    assert.equal(await heading(page, 'AWS').count(), 1, 'Full AWS title at both sizes')
    const sections = page.getByRole('group').filter({ has: heading(page, 'EC2 instances') })
    assert.ok(
      await sections.evaluateAll((els) => els.some((el) => parseFloat(getComputedStyle(el).borderRadius) >= 18)),
    )
    await section(page, 'Costs')
    const active = button(periods(page), 'Month')
    assert.equal(await active.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(0, 120, 94)')
    await fits(page, width, [
      button(page, /^home-server/),
      button(page, /^Personal-Command-Center/),
      active,
      page.getByRole('link', { name: 'Open Cost Explorer' }),
    ])
    await page.close()
  }
}

const dialog = (page, name) => page.getByRole('dialog', { name, exact: true })
const nav = (page) => page.getByRole('navigation', { name: 'Main' })
const match = (page, text) => page.getByText(text, { exact: true }).first().waitFor()
const instance = (page, name) => button(page, new RegExp('^' + name + '\\b'))

async function privacy(page, width) {
  await visit(page, width, 'Net worth')
  await match(page, '$484,378.73')
  await match(page, '$788,610.50')
  await match(page, '$304,231.77')
  for (const period of ['3 months', 'All', '1 year']) {
    await button(periods(page), period).click()
    await chart(page).press('Home')
    await match(page, period === '3 months' ? /^Fri, Sep 11 · \$/ : /^Thu, Jan 1 · \$/)
    await chart(page).press('End')
    await match(page, /Fri, Dec 11 · \$484,378.73/)
  }
  await button(page, 'Hide amounts').click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await chart(page).press('End')
  await match(page, /Fri, Dec 11 · ••••/)
  assert.doesNotMatch(await page.locator('body').innerText(), /\$/)
  await page.reload()
  await visit(page, width, 'Net worth')
  await button(page, 'Show amounts').waitFor()
  assert.doesNotMatch(await page.locator('body').innerText(), /\$/)
  if (width < 900) await button(page, 'Back to More').click()
  else await button(nav(page), 'Today').click()
}

async function controls(page) {
  const vpn = dialog(page, 'vpn')
  await instance(page, 'vpn').click()
  assert.deepEqual(await vpn.getByRole('button').allInnerTexts(), ['Close'])
  await button(vpn, 'Close').click()
  for (const action of ['Reboot', 'Stop', 'Start']) {
    const name = action === 'Start' ? 'build-box' : 'home-server'
    const details = dialog(page, name)
    await instance(page, name).click()
    if (action !== 'Start') {
      const confirmation = page.getByRole('alertdialog', { name: action + ' home-server?' })
      await button(details, action).click()
      await button(confirmation, 'Cancel').click()
      await button(details, action).click()
      await button(confirmation, action).click()
    } else {
      await button(details, 'Start').click()
      assert.equal(await page.getByRole('alertdialog').count(), 0)
    }
    assert.ok(await button(details, /^(Starting|Stopping|Rebooting)…$/).isDisabled())
    await details.waitFor({ state: 'detached' })
    await instance(page, name).click()
    if (action === 'Reboot') await details.getByText(/Rebooted from Command Center/).waitFor()
    else {
      await details.getByText(/usually takes under a minute/).waitFor()
      assert.deepEqual(await details.getByRole('button').allInnerTexts(), ['Close'])
    }
    await button(details, 'Close').click()
  }
  await button(page, /^home-server Stopped/).waitFor()
  await button(page, /^build-box Running/).waitFor()
}

async function dashboard(page, width, version) {
  await visit(page, width, 'AWS')
  const costs = heading(page, 'Costs')
  const project = page.getByRole('combobox', { name: 'Project' })
  const app = button(page, /^family-photo-app/)
  const starts = version === 'current'
  for (const item of [instance(page, 'vpn'), app]) assert.equal(await item.isVisible(), starts)
  assert.equal(await project.isVisible(), starts && width >= 900)
  await section(page, 'EC2 instances')
  await instance(page, 'vpn').waitFor()
  await section(page, 'Apps')
  await app.click()
  const sheet = dialog(page, 'family-photo-app')
  await heading(sheet, 'Recent deploys').waitFor()
  assert.match(await sheet.innerText(), /Album sharing links/)
  assert.match(await sheet.innerText(), /Other branches\s+dev/)
  await button(sheet, 'Close').click()
  assert.ok(await instance(page, 'vpn').isVisible())
  await section(page, 'Costs')
  await section(page, 'EC2 instances', false)
  assert.equal(await instance(page, 'vpn').isVisible(), false)
  assert.ok(await app.isVisible())
  await project.waitFor()
  await match(page, /On track for .* by month end/)
  // The baseline marks these buttons up as a list.
  const bars = page.getByLabel('Cost per day', { exact: true }).locator('button')
  assert.equal(await bars.count(), 31)
  await bars.first().click()
  await match(page, /^Tue, Dec 1 · \$/)
  assert.ok(await bars.last().isDisabled())
  const snapshots = []
  for (const label of ['Command Center', 'Unallocated', 'All projects']) {
    await project.selectOption({ label })
    for (const period of ['Yesterday', '7 days', 'Month']) {
      const choice = button(periods(page), period)
      await choice.click()
      assert.equal(await choice.getAttribute('aria-pressed'), 'true')
      assert.equal(await bars.count(), period === 'Month' ? 31 : 7)
      await page.mouse.move(0, 0)
      // Without the heading, which only the current phone layout gives an amount.
      const visible = await page
        .getByRole('group')
        .filter({ has: costs })
        .evaluate((el) => el.innerText.slice(el.querySelector('summary').innerText.length))
      assert.equal(visible.includes('On track for'), label === 'All projects' && period === 'Month')
      const amounts = visible.match(/\$[\d.,]+/g)
      assert.ok(amounts?.length >= 2)
      snapshots.push(amounts)
    }
  }
  await button(page, 'Refresh').click()
  assert.ok(await button(page, 'Refreshing').isDisabled())
  await button(page, 'Refresh').waitFor()
  await section(page, 'EC2 instances')
  await controls(page)
  if (width < 900) {
    await button(page, 'Back').click()
    await heading(page, 'More').waitFor()
    assert.doesNotMatch(await button(page.getByRole('navigation', { name: 'More' }), /Net worth/).innerText(), /\$/)
  } else await button(nav(page), 'Today').click()
  return snapshots
}

// Substitute demo records only. Leave the page, user actions, timers and transport untouched.
async function emptyAndFailed(open) {
  const { page } = await open({
    width: 390,
    theme: 'dark',
    path: '?page=aws',
    before: async (tab) => {
      tab.setDefaultTimeout(90000)
      await tab.route(
        (url) => url.pathname === '/src/data/mockAws.ts' && !url.searchParams.has('stock'),
        (route) =>
          route.fulfill({
            contentType: 'text/javascript',
            body: `
          import { mockCosts as stockCosts } from '/src/data/mockAws.ts?stock'
          export const mockInstances = () => []
          export const mockApps = () => []
          export const mockCosts = now => ({ ...stockCosts(now), error: 'Demo cost update failed' })
        `,
          }),
      )
    },
  })
  for (const name of ['EC2 instances', 'Apps', 'Costs']) await section(page, name)
  await match(page, 'No EC2 instances in any region.')
  await match(page, 'No Amplify apps in any region.')
  await match(page, 'Last update failed: Demo cost update failed')
  await match(page, '$14.58')
  await page.close()
}

const expected = new Map()
for (const version of ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    await emptyAndFailed(open)
    console.log(version, 'empty resources, stale costs with update error')
    if (version === 'current') {
      await layout(open)
      console.log('Radar layouts and overflow checks passed')
    }
    for (const width of [390, 1216]) {
      const { page } = await open({
        width,
        theme: 'light',
        before: (tab) => tab.setDefaultTimeout(90000),
      })
      await privacy(page, width)
      console.log(version, width, 'amounts, periods, keyboard, theme, reload')
      const amounts = await dashboard(page, width, version)
      if (version === 'baseline') expected.set(width, amounts)
      else assert.deepEqual(amounts, expected.get(width))
      console.log(version, width, 'AWS controls, deployments, breakdowns, project and period totals')
      for (const screen of ['Net worth', 'AWS']) {
        await page.keyboard.press('/')
        await page.getByRole('combobox', { name: 'Search everything' }).fill(screen)
        await page
          .getByRole('option', { name: new RegExp(screen) })
          .first()
          .click()
        if (screen === 'Net worth') await chart(page).waitFor()
        else {
          await heading(page, 'EC2 instances').waitFor()
          assert.equal(await instance(page, 'vpn').isVisible(), version === 'current')
        }
      }
      await page.close()
      const direct = await open({ width, theme: 'dark', path: '?page=aws' })
      await heading(direct.page, 'EC2 instances').waitFor()
      await direct.page.close()
      console.log(version, width, 'Search and direct entry')
    }
  })
}
