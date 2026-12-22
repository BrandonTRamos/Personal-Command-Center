// The AWS page's problem card and how its sections start, on fictional records.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'
import { button, heading, section } from './07-visit.mjs'

const dir = process.env.RADAR_OUTPUT || '.superpowers/aws-problems'
await mkdir(dir, { recursive: true })
const engine = process.env.BROWSER || 'chromium'
const card = (page) => page.getByRole('region', { name: /needs? a look$/ })
const isOpen = (page, name) => heading(page, name).evaluate((el) => el.closest('details').open)

// Demo records changed for one case. The page itself is untouched.
const records = {
  stock: '',
  none: 'apps = apps.filter((a) => a.jobs[0].status !== "FAILED")',
  several: `
    const wellbeing = apps.find((a) => a.name === 'Wellbeing-App-2')
    const at = new Date(now.getTime() - 4 * 60_000).toISOString()
    wellbeing.jobs.unshift({ ...wellbeing.jobs[0], id: '13', status: 'RUNNING', commitMessage: 'Fix reminders', startedAt: at, endedAt: null })
    apps.push({ ...apps[2], id: 'd5', name: 'no-address', defaultDomain: null, jobs: [{ ...apps[2].jobs[0], status: 'FAILED' }] })
    instances[0].systemStatus = 'impaired'
    instances[1].systemStatus = 'impaired'
  `,
}
const withRecords = (name) => async (page) => {
  if (!records[name]) return
  await page.route(
    (url) => url.pathname === '/src/data/mockAws.ts' && !url.searchParams.has('stock'),
    (route) =>
      route.fulfill({
        contentType: 'text/javascript',
        body: `
          import * as stock from '/src/data/mockAws.ts?stock'
          function changed(now) {
            let apps = stock.mockApps(now), instances = stock.mockInstances(now)
            ${records[name]}
            return { apps, instances }
          }
          export const mockApps = (now) => changed(now).apps
          export const mockInstances = (now) => changed(now).instances
          export const mockCosts = stock.mockCosts
        `,
      }),
  )
}

async function fits(page) {
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.aws, .aws *')]
      .filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'auto')
      .filter((el) => !el.matches('.aws-days'))
      .map((el) => el.className),
  )
  assert.deepEqual(wide, [], 'Nothing scrolls sideways')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  const targets = card(page).locator('button, a')
  for (const target of await targets.all()) {
    const box = await target.boundingBox()
    assert.ok(box.width >= 44 && box.height >= 44, 'Target at least 44px')
    assert.ok(box.x >= 0 && box.x + box.width <= page.viewportSize().width)
  }
}

// Text against the colour it sits on, in the card.
async function contrast(page) {
  const low = await card(page).evaluate((root) => {
    const ctx = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    const luminance = (color) => {
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 1, 1)
      const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data]
        .slice(0, 3)
        .map((v) => v / 255)
        .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    return [...root.querySelectorAll('h2, h3, p, button, a')].flatMap((el) => {
      let bg = el
      while (getComputedStyle(bg).backgroundColor === 'rgba(0, 0, 0, 0)') bg = bg.parentElement
      const pair = [luminance(getComputedStyle(el).color), luminance(getComputedStyle(bg).backgroundColor)]
      const ratio = (Math.max(...pair) + 0.05) / (Math.min(...pair) + 0.05)
      return ratio < 4.5 ? [el.textContent + ' ' + ratio.toFixed(2)] : []
    })
  })
  assert.deepEqual(low, [], 'Contrast at least 4.5')
}

await withDemo('current', async (open) => {
  for (const width of [375, 390, 900, 1000, 1440]) {
    const phone = width < 900
    for (const theme of ['light', 'dark']) {
      const visit = async (name) => {
        const { page } = await open({ width, theme, path: '?page=aws', before: withRecords(name) })
        await heading(page, 'EC2 instances').waitFor()
        await page.screenshot({ path: `${dir}/${name}-${width}-${theme}-${engine}.png` })
        return page
      }

      const page = await visit('stock')
      await heading(page, '1 thing needs a look').waitFor()
      await heading(page, 'Wellbeing-App-2 deploy failed').waitFor()
      await card(page).getByText('16 min ago · Add mood check-in reminders', { exact: true }).waitFor()
      const top = await card(page).boundingBox()
      for (const name of ['EC2 instances', 'Apps', 'Costs']) {
        assert.equal(await isOpen(page, name), !(phone && name === 'Costs'), name + ' as it starts')
        assert.ok((await heading(page, name).boundingBox()).y > top.y + top.height, 'Problems come first')
      }
      await fits(page)
      await contrast(page)
      const link = card(page).getByRole('link', { name: 'Open app: Wellbeing-App-2' })
      assert.equal(await link.getAttribute('href'), 'https://main.d1wellbeing2x.amplifyapp.com')
      const see = button(card(page), 'See deploy: Wellbeing-App-2')
      await see.click()
      const sheet = page.getByRole('dialog', { name: 'Wellbeing-App-2', exact: true })
      await heading(sheet, 'Recent deploys').waitFor()
      await button(sheet, 'Close').click()
      await sheet.waitFor({ state: 'detached' })

      if (phone) {
        const row = page.locator('summary').filter({ has: heading(page, 'Costs') })
        assert.match(await row.innerText(), /^Costs\s+December so far\s+\$14\.58$/)
        // The page covers the whole screen, the tab bar included.
        assert.ok(
          await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight - 40).closest('.aws')),
        )
      }
      for (const name of ['EC2 instances', 'Apps', 'Costs']) {
        await section(page, name, false)
        assert.equal(await isOpen(page, name), false)
      }
      // A new check time renders the page again and must not reopen them.
      await button(page, 'Refresh').click()
      await button(page, 'Refreshing').waitFor()
      await button(page, 'Refresh').waitFor()
      for (const name of ['EC2 instances', 'Apps', 'Costs']) assert.equal(await isOpen(page, name), false)
      await section(page, 'Costs')
      await page.getByRole('group', { name: 'Cost per day' }).waitFor()
      await fits(page)
      if (phone) {
        await button(page, 'Back').click()
        await heading(page, 'More').waitFor()
      }
      await page.close()

      const calm = await visit('none')
      assert.equal(await card(calm).count(), 0, 'No card without problems')
      await calm.close()

      const many = await visit('several')
      await heading(many, '3 things need a look').waitFor()
      assert.deepEqual(await card(many).getByRole('heading', { level: 3 }).allInnerTexts(), [
        'Wellbeing-App-2 deploy failed',
        'no-address deploy failed',
        'home-server is unhealthy',
      ])
      await card(many).getByText('New deploy running, started 4 min ago', { exact: true }).waitFor()
      await card(many).getByText('1 of 2 checks failed · Checked just now', { exact: true }).waitFor()
      assert.equal(await card(many).getByRole('link').count(), 1, 'Open app only with an address')
      await fits(many)
      await contrast(many)
      await button(card(many), 'See instance: home-server').click()
      const details = many.getByRole('dialog', { name: 'home-server', exact: true })
      await button(details, 'Stop').waitFor()
      await button(details, 'Close').click()
      await many.close()
      console.log(engine, width, theme, 'problems, sections, targets, contrast')
    }
  }
})
