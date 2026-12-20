// Measure painted SVG geometry, independent of animation names, keyframes and React state.
// Coordinates and sweep timing come from the frozen Radar prototype's scope() and the spec.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const points = [
  [0, 0],
  [55, -40],
  [-34, -53],
  [-49, 26],
  [23, 54],
]

await withDemo('current', async (open) => {
  for (const width of [390, 1216]) {
    for (const theme of ['light', 'dark']) {
      const { page } = await open({ width, theme, motion: true })
      const card = page.getByRole('region', { name: 'Your brief' })
      const frames = await card.evaluate(async (el, contacts) => {
        const box = (node) => node.getBoundingClientRect()
        const [disc] = [...el.querySelectorAll('svg')].sort((a, b) => box(b).height - box(a).height)
        const dial = box(disc)
        const circles = [...disc.querySelectorAll('circle')]
        // Find the straight radius from the centre to the outer ring. WebKit can
        // repeat a painted frame across several animation-frame callbacks.
        const beam = [...disc.querySelectorAll('path')].find((path) => {
          const start = path.getPointAtLength(0)
          return !start.x && !start.y && Math.abs(path.getTotalLength() - 104) < 0.1
        })
        const end = beam.getPointAtLength(beam.getTotalLength())
        const cores = contacts.map(([x, y]) => {
          const cx = dial.x + dial.width / 2 + (x * dial.height) / 240
          const cy = dial.y + dial.height / 2 + (y * dial.height) / 240
          const matches = circles.filter((node) => {
            const b = box(node)
            return Math.hypot(b.x + b.width / 2 - cx, b.y + b.height / 2 - cy) < 1
          })
          if (!matches.length) throw Error('Missing contact at ' + [x, y])
          // The filled core is smaller than its surrounding rings.
          return matches.sort((a, b) => box(a).width - box(b).width)[0]
        })
        const rows = []
        do {
          const t = await new Promise(requestAnimationFrame)
          const tip = end.matrixTransform(beam.getScreenCTM())
          const angle = Math.atan2(tip.y - dial.y - dial.height / 2, tip.x - dial.x - dial.width / 2)
          rows.push([
            t,
            (angle * 180) / Math.PI,
            ...cores.map((node) => {
              const b = box(node)
              return [b.width, b.x + b.width / 2, b.y + b.height / 2]
            }),
          ])
        } while (rows.at(-1)[0] - rows[0][0] < 5600)
        return rows
      }, points)
      const ratios = points.map(([x, y], i) => {
        const series = frames.map((row) => row[i + 2])
        const range = (axis) => {
          const values = series.map((sample) => sample[axis])
          return [Math.min(...values), Math.max(...values)]
        }
        for (const axis of [1, 2]) {
          const [low, high] = range(axis)
          assert.ok(high - low < 0.2, 'Fixed centre ' + [x, y])
        }
        const [min, max] = range(0)
        if (!i) assert.ok(max - min < 0.1, 'Steady hub')
        else {
          assert.ok(max / min > 1.3 && max / min <= 1.46, 'Contact growth ' + [x, y, max / min])
          const angle = (Math.atan2(y, x) * 180) / Math.PI
          const peaks = []
          for (const [j, [size]] of series.entries()) {
            const phase = ((frames[j][1] - angle) / 360 + 1) % 1
            if (phase >= 0.2 && phase < 0.98) assert.ok(size / min < 1.02, 'Settled between hits')
            if (phase >= 0.02 && phase < 0.04)
              assert.ok(size / min > 1.3, 'Pulse at the beam ' + [x, y, phase, size / min])
            if (size / min > 1.3 && (!j || series[j - 1][0] / min <= 1.3)) {
              assert.ok(phase < 0.06, 'Pulse begins near the beam')
              peaks.push(frames[j][0])
            }
          }
          assert.ok(
            peaks.length === 1 || (peaks.length === 2 && peaks[1] - peaks[0] > 4800),
            'One pulse per turn including a possible partial second turn',
          )
        }
        return +(max / min).toFixed(2)
      })
      console.log(width, theme, frames.length, 'frames, hub and contact diameter ratios', ratios.join(' '))
      await page.close()
    }
  }
})
