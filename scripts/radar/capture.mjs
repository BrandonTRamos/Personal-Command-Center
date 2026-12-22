// Usage: node scripts/radar/capture.mjs Today Briefings Notes ...
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT || '.superpowers/radar'
await mkdir(output, { recursive: true })
const screens = process.argv.slice(2)
if (!screens.length) screens.push('Today', 'Search', 'Empty')

async function navigate(page, screen, phone, version) {
  const main = page.getByRole('navigation', { name: 'Main' })
  const select = (name) => main.getByRole('button', { name: new RegExp('^' + name + '\\b') }).click()
  if (screen === 'Today') return
  if (screen === 'Calendar sync') {
    if (phone) {
      await select('More')
      await page.getByRole('button', { name: /^Calendar sync/ }).waitFor()
    } else await page.getByRole('button', { name: 'Sync calendars now' }).hover()
  } else if (screen === 'Settings') {
    if (phone && version !== 'baseline') {
      await select('More')
      await page.getByRole('button', { name: /^Notifications & Settings/ }).click()
    } else await page.getByRole('button', { name: 'Settings', exact: true }).click()
    await page.getByRole('dialog', { name: 'Settings' }).waitFor()
  } else if (phone && ['Notes', 'Orders', 'House', 'AWS', 'Net worth'].includes(screen)) {
    await select('More')
    await page
      .getByRole('navigation', { name: 'More' })
      .getByRole('button', { name: new RegExp(screen) })
      .click()
    await page.getByRole('button', { name: /^Back/ }).first().waitFor()
  } else {
    await select(screen)
    await page.getByRole('heading', { level: 1 }).first().waitFor()
  }
}

for (const version of ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    for (const width of [390, 1216]) {
      for (const theme of ['light', 'dark']) {
        for (const state of screens) {
          const search = ['Search', 'Empty'].includes(state)
          const screen = search ? 'Today' : state
          const phone = width === 390
          // Desktop reaches the destinations directly. There is no desktop More page.
          if (!phone && screen === 'More') continue
          const prefix = output + '/' + state.toLowerCase().replaceAll(' ', '-') + '-' + width + '-' + theme
          for (const source of version === 'current' ? ['prototype', 'current'] : [version]) {
            const reference = source === 'prototype'
            const { page, surface } = await open({ width, theme, prototype: reference ? screen : undefined })
            if (!reference) await navigate(page, screen, phone, version)
            if (search) {
              await surface
                .getByRole('button', { name: /^Search\b/ })
                .first()
                .click()
              await surface
                .getByRole(reference ? 'searchbox' : 'combobox', { name: /^Search/ })
                .fill(state === 'Empty' ? 'zzzzzz' : 'Calendar')
            }
            if (screen !== 'Calendar sync') await page.mouse.move(0, 0)
            await page.evaluate(async () => {
              await document.fonts.ready
            })
            await surface.screenshot({ path: prefix + '-' + source + '.png', animations: 'disabled' })
            await page.close()
          }
          console.log(version, state, width, theme)
        }
      }
    }
  })
}
