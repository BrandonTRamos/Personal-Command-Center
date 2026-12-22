// Observe pixels, including the live change to Reduce Motion. No component or animation internals.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { checkOffBrief, openInBrief, withDemo } from './demo.mjs'

// The panel's corner hides the dial's top and right, so the edge can be seen only between these directions, clockwise
// from the right. All clear shows the whole dial.
const inView = (degrees, clear) => clear || (degrees > 60 && degrees < 190)

// Locate the leading edge in a screenshot by looking for a long bright radius. Short bright spots on a single ring do
// not win.
function angle(data, clip, clear) {
  let peak = -Infinity
  let direction
  for (let degrees = 0; degrees < 360; degrees++) {
    if (!inView(degrees, clear)) continue
    const radians = (degrees * Math.PI) / 180
    let signal = 0
    for (let radius = 16; radius < 102; radius++) {
      const r = (radius * clip.height) / 240
      const x = Math.floor(clip.width / 2 + r * Math.cos(radians))
      const y = Math.floor(clip.height / 2 + r * Math.sin(radians))
      const at = 4 * (y * clip.width + x)
      signal += data[at + 1]
    }
    if (signal > peak) {
      peak = signal
      direction = degrees
    }
  }
  return direction
}

const output = process.env.RADAR_OUTPUT || '.superpowers/radar'
await mkdir(output, { recursive: true })
await withDemo('current', async (open) => {
  for (const width of [390, 1216]) {
    for (const theme of ['light', 'dark']) {
      const { page } = await open({
        width,
        theme,
        motion: true,
        before: (tab) => tab.setDefaultTimeout(90000),
      })
      const phone = width === 390
      const card = page.getByRole('region', { name: 'Your brief' })
      const pixels = async (name, clear = false) => {
        const dial = card.locator('.today-dial')
        await dial.scrollIntoViewIfNeeded()
        const { x, y, width: dialWidth, height } = await dial.boundingBox()
        assert.equal(height, clear ? 45 : phone ? 132 : 230)
        const clip = { x: Math.round(x), y: Math.round(y), width: Math.round(dialWidth), height }
        const shot = await page.screenshot({ clip })
        if (name) await writeFile(`${output}/dial-${dialWidth}-${theme}-${name}.png`, shot)
        return PNG.sync.read(shot)
      }
      const samples = []
      const sample = async (name, clear = false) => {
        const start = await page.evaluate(() => document.timeline.currentTime)
        const shot = await pixels(name, clear)
        const end = await page.evaluate(() => document.timeline.currentTime)
        const expected = ((((start + end) / 2) * 360) / 5200 - 32 + 360) % 360
        if (!inView(expected, clear)) return
        const actual = angle(shot.data, shot, clear)
        const error = Math.abs(((((actual - expected) % 360) + 540) % 360) - 180)
        samples.push([name, Math.round(start), Math.round(end), actual])
        // Allow for screenshot latency and rounding on a 45px image.
        assert.ok(error < 12 + ((end - start) * 180) / 5200, JSON.stringify(samples))
      }
      const start = Date.now()
      for (let i = 0; i <= 16; i++) {
        await page.waitForTimeout(Math.max(0, start + i * 325 - Date.now()))
        await sample(String(i))
      }
      assert.ok(samples.length >= 4, 'The sweep crosses the part that shows')
      const other = theme === 'light' ? 'dark' : 'light'
      await page.emulateMedia({ colorScheme: other })
      await sample('switch')
      if (!phone) {
        await page.getByRole('button', { name: 'Next day', exact: true }).click()
        await sample('tomorrow')
      }
      await openInBrief(card.getByRole('listitem').filter({ has: page.getByRole('article') }))
      await card.getByRole('button', { name: 'Dismiss', exact: true }).click()
      // All clear needs only the two ordinary items done. The updates can stay.
      await checkOffBrief(card, 2)
      await sample('clear', true)
      await card.getByRole('button', { name: 'Undo' }).click()
      await sample('undo')
      console.log(width, theme, '[frame, start ms, end ms, clockwise degrees from right]', JSON.stringify(samples))
      await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' })
      const still = await pixels('still')
      await page.waitForTimeout(400)
      assert.ok(still.data.equals((await pixels()).data), 'Motion stops')
      await page.emulateMedia({ reducedMotion: 'no-preference' })
      await page.waitForTimeout(400)
      assert.ok(!still.data.equals((await pixels()).data), 'Motion resumes')
      await page.close()
      console.log(width, theme, 'full turn and live Reduce Motion')
    }
  }
})
