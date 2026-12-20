// For visual comparison only, substitute the prototype's sample records at the local demo data boundary.
import { mkdir } from 'node:fs/promises'
import { withDemo } from './demo.mjs'

const output = process.env.RADAR_OUTPUT || '.superpowers/radar'
await mkdir(output, { recursive: true })
const date = '2026-12-11'
const tasks = [
  ['Renew car registration', 'Errands'],
  ['Send vendor questions', 'Work', '11:30'],
  ['Order groceries', 'Home', '18:00'],
  ['Replace furnace filter', 'House'],
  ['Review AWS cost report', 'Work'],
  ['Water the plants', 'Home'],
].map(([title, category, dueTime], i) => ({
  id: 't' + i,
  title,
  category,
  dueTime,
  sortOrder: i,
  due: i ? date : '2026-12-09',
  priority: i ? 'normal' : 'high',
  done: i > 3,
  doneAt: i > 3 ? date : undefined,
}))
const events = [
  ['Team standup', 'Zoom', 'Work', 600, 630, '10:00 – 10:30 AM'],
  ['Sprint planning', 'Conference room B', 'Work', 780, 825, '1:00 – 1:45 PM'],
  ['Gym', 'Downtown', 'Personal', 930, 975, '3:30 – 4:15 PM'],
  ['Client call', 'Teams', 'Work', 1035, 1065, '5:15 – 5:45 PM'],
  ['Daycare pickup', 'Daycare', 'Family', 1050, 1080, '5:30 – 6:00 PM'],
].map(([title, where, calendar, start, end, time], i) => ({
  id: 'e' + i,
  date,
  title,
  where,
  calendar,
  start,
  end,
  time,
  allDay: false,
  meetingUrl: i ? undefined : 'https://zoom.us/j/5551234567',
}))
const summaries = [
  { id: 's1', date, source: 'Calendar agent', text: 'Daycare pickup overlaps your 5:15 call.' },
  { id: 's2', date, source: 'Inbox agent', text: 'Three flagged emails need a reply.' },
]
async function sample(page) {
  page.setDefaultTimeout(90000)
  await page.route(/^http:\/\/127\.0\.0\.1:\d+\/src\/data\/mock.ts$/, (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body: `
      export * from '/src/data/mock.ts?stock'
      export const mockTasks = () => ${JSON.stringify(tasks)}
      export const mockEvents = () => ${JSON.stringify(events)}
      export const mockSummaries = () => ${JSON.stringify(summaries)}
      export const mockFollowUps = () => []
    `,
    }),
  )
}

for (const version of ['baseline', 'current']) {
  await withDemo(version, async (open) => {
    for (const width of [390, 1216]) {
      for (const theme of ['light', 'dark']) {
        const prefix = output + '/today-' + width + '-' + theme
        for (const source of version === 'baseline' ? [version] : ['prototype', version]) {
          const { page, surface } = await open({
            width,
            theme,
            ...(source === 'prototype' ? { prototype: 'Today' } : { before: sample }),
          })
          await surface.getByText('Three flagged emails need a reply.', { exact: true }).first().waitFor()
          await surface.screenshot({ path: prefix + '-' + source + '.png', animations: 'disabled' })
          await page.close()
          console.log(width, theme, source)
        }
      }
    }
  })
}
