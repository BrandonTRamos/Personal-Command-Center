import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'
import { visit } from './07-visit.mjs'

const dir = process.env.RADAR_OUTPUT || '.superpowers/radar-07'
await mkdir(dir, { recursive: true })
for (const source of process.argv.length > 2 ? process.argv.slice(2) : ['prototype', 'current', 'baseline']) {
  await withDemo(source, async (open) => {
    for (const width of [390, 1216]) {
      for (const theme of ['light', 'dark']) {
        for (const name of ['Net worth', 'AWS']) {
          const { page, surface } = await open({
            width,
            theme,
            before: (initialPage) => initialPage.setDefaultTimeout(90000),
            prototype: source === 'prototype' ? name : undefined,
          })
          const capture = async (state) => {
            await page.mouse.move(0, 0)
            await page.evaluate(async () => {
              await document.fonts.ready
            })
            await surface.screenshot({
              path: dir + '/' + [state, width, theme, source].join('-') + '.png',
              animations: 'disabled',
            })
          }
          if (source !== 'prototype') {
            await visit(page, width, name)
            if (name === 'Net worth') {
              await page.getByRole('button', { name: 'Not now' }).click()
            } else {
              await capture('collapsed')
              for (const section of ['EC2 instances', 'Apps', 'Costs']) {
                await page.getByRole('heading', { name: section, exact: true }).click()
              }
              await page.getByRole('list', { name: 'Cost per day' }).waitFor()
              if (width < 900) {
                await page.getByRole('heading', { name: 'Costs' }).evaluate((el) => el.scrollIntoView())
                await capture('costs')
              }
            }
            // Return to the top, including Back and the full page heading.
            await page
              .getByRole('heading', { name: name === 'AWS' ? 'EC2 instances' : 'Net worth', exact: true })
              .evaluate((el) => {
                for (let n = el; n; n = n.parentElement) n.scrollTop = 0
              })
          }
          await capture(name === 'AWS' ? 'aws' : 'worth')
          console.log(source, width, theme, name)
          await page.close()
        }
      }
    }
  })
}
