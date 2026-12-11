// Observe pixels, including the live change to Reduce Motion. No component or animation internals.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { PNG } from 'pngjs'
import { withDemo } from './demo.mjs'

// Locate the leading edge in a screenshot by looking for a long bright (dark theme)
// or dark (light theme) radius. Short bright spots on a single ring do not win.
function angle(data, clip, theme) {
  let peak = -Infinity
  let direction
  for (let degrees = 0; degrees < 360; degrees++) {
    const radians = degrees * Math.PI / 180
    let signal = 0
    for (let radius = 16; radius < 102; radius++) {
      const r = radius * clip.height / 240
      const x = Math.floor(clip.width / 2 + r * Math.cos(radians))
      const y = Math.floor(clip.height / 2 + r * Math.sin(radians))
      const at = 4 * (y * clip.width + x)
      signal += theme === 'light' ? -data[at] : data[at + 1]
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
await withDemo('current', async open => {
  for (const width of [390, 1216]) {
    for (const theme of ['light', 'dark']) {
      const { page } = await open({ width, theme, motion: true, before: page => page.setDefaultTimeout(90000) })
      const phone = width === 390
      const card = page.getByRole('region', { name: phone ? 'Your brief' : 'Task progress' })
      const pixels = async (name, clear = false) => {
        const { x, y, width: w, height: h } = await card.boundingBox()
        const clip = phone
          ? clear
            ? { x: x + w - 70, y: y + 9, width: 52, height: 45 }
            : { x: x + w - 108, y: y + 5, width: 90, height: 78 }
          : { x: Math.round(x + w - 262), y: Math.round(y + (h - 212) / 2), width: 244, height: 212 }
        const shot = await page.screenshot({ clip })
        if (name) await writeFile(`${output}/dial-${width}-${theme}-${name}.png`, shot)
        return PNG.sync.read(shot)
      }
      const samples = []
      const sample = async (name, scheme = theme, clear = false) => {
        const start = await page.evaluate(() => document.timeline.currentTime)
        const shot = await pixels(name, clear)
        const end = await page.evaluate(() => document.timeline.currentTime)
        const actual = angle(shot.data, shot, scheme)
        const expected = (start + end) / 2 * 360 / 5200 - 32
        const error = Math.abs(((actual - expected) % 360 + 540) % 360 - 180)
        samples.push([name, Math.round(start), Math.round(end), actual])
        // Allow for screenshot latency and rounding on a 45px image.
        assert.ok(error < 12 + (end - start) * 180 / 5200, JSON.stringify(samples))
      }
      const start = Date.now()
      for (let i = 0; i <= 8; i++) {
        await page.waitForTimeout(Math.max(0, start + i * 650 - Date.now()))
        await sample(String(i))
      }
      const other = theme === 'light' ? 'dark' : 'light'
      await page.emulateMedia({ colorScheme: other })
      await sample('switch', other)
      if (phone) {
        for (let i = 0; i < 4; i++) await card.getByRole('checkbox').first().click()
        await sample('clear', other, true)
        await card.getByRole('button', { name: 'Undo' }).click()
        await sample('undo', other)
      } else {
        await page.getByRole('button', { name: 'Next day', exact: true }).click()
        await sample('tomorrow', other)
      }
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
