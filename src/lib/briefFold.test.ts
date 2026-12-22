import { expect, it } from 'vitest'
import { briefCount, foldBrief, foldedNote, updateCount } from './briefFold'

const start = { keys: [] }

it('starts with the oldest item open', () => {
  expect(foldBrief(start, ['a', 'b', 'c']).open).toBe('a')
})

it('keeps the open item through refreshes and arrivals, even an older one', () => {
  const chosen = { open: 'b', keys: ['a', 'b', 'c'] }
  expect(foldBrief(chosen, ['a', 'b', 'c'])).toBe(chosen)
  expect(foldBrief(chosen, ['woken', 'a', 'b', 'c', 'new']).open).toBe('b')
  expect(foldBrief(chosen, ['b', 'c']).open).toBe('b')
})

it('opens the next item when the open one leaves', () => {
  expect(foldBrief({ open: 'a', keys: ['a', 'b', 'c'] }, ['b', 'c']).open).toBe('b')
  expect(foldBrief({ open: 'b', keys: ['a', 'b', 'c'] }, ['a', 'c']).open).toBe('c')
  // Two questions expire together, or one arrives as another leaves.
  expect(foldBrief({ open: 'b', keys: ['a', 'b', 'c', 'd'] }, ['a', 'd']).open).toBe('d')
  expect(foldBrief({ open: 'b', keys: ['a', 'b', 'c'] }, ['a', 'woken', 'c', 'new']).open).toBe('c')
})

it('goes back to the oldest item left after the last one, and reopens after All clear', () => {
  expect(foldBrief({ open: 'c', keys: ['a', 'b', 'c'] }, ['a', 'b']).open).toBe('a')
  const clear = foldBrief({ open: 'a', keys: ['a'] }, [])
  expect(clear.open).toBeUndefined()
  expect(foldBrief(clear, ['a']).open).toBe('a')
})

it('says a question’s deadline or the number of links on a folded row', () => {
  const now = new Date('2026-12-11T09:41:00-05:00')
  const link = { label: 'Open', url: 'https://example.org' }
  const item = { id: 's', date: '2026-12-11', source: 'Helper', text: 'Mail arrived' }
  expect(foldedNote(item, now)).toBe('')
  expect(foldedNote({ ...item, links: [link] }, now)).toBe('1 link')
  expect(foldedNote({ ...item, links: [link, link] }, now)).toBe('2 links')
  const question = { id: 'q', source: 'Helper', text: 'When?', choices: [], createdAt: '', links: [link] }
  expect(foldedNote({ ...question, expiresAt: '2026-12-11T20:41:00.000Z' }, now)).toBe('by 3:41 PM')
  expect(foldedNote({ ...question, expiresAt: '2026-12-12T14:10:00.000Z' }, now)).toBe('by Dec 12')
})

it('says how many items need Brandon and how many are updates', () => {
  expect(briefCount(3, 2)).toBe('3 need you · 2 updates')
  expect(briefCount(1, 1)).toBe('1 needs you · 1 update')
  expect(briefCount(5, 0)).toBe('5 need you')
})

it('says All clear once nothing needs Brandon, even with updates left for the folded row', () => {
  expect(briefCount(0, 0)).toBe('All clear')
  expect(briefCount(0, 2)).toBe('All clear')
  expect(updateCount(2)).toBe('2 updates')
})
