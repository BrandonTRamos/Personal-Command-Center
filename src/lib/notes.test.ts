import { describe, expect, it } from 'vitest'
import type { Note } from '../data/types'
import {
  checkFindings, checkNote, findingsMeta, noteLabel, noteMeta, researchQueue, researchRefusal, researchState, shownNotes, taskFromNote,
} from './notes'

const note = (over: Partial<Note>): Note => ({ id: 'n', text: 'x', ...over })

describe('checkNote', () => {
  it('trims, and drops an empty title', () => {
    expect(checkNote({ title: '  Wifi ', text: ' Home\nrouter  ' })).toEqual({ ok: true, title: 'Wifi', text: 'Home\nrouter' })
    expect(checkNote({ title: '   ', text: 'x' })).toEqual({ ok: true, text: 'x' })
  })

  it('needs text and keeps within the limits', () => {
    expect(checkNote({ title: 'Only a title', text: ' ' })).toEqual({ ok: false, error: 'text is required' })
    expect(checkNote({ text: 'x'.repeat(5001) })).toMatchObject({ ok: false })
    expect(checkNote({ text: 'x', title: 'x'.repeat(201) })).toMatchObject({ ok: false })
    expect(checkNote({ text: 'x'.repeat(5000), title: 'x'.repeat(200) })).toMatchObject({ ok: true })
  })
})

describe('shownNotes', () => {
  it('leaves out notes made into tasks and puts the newest first', () => {
    const list = [
      note({ id: 'old', createdAt: '2026-11-01T10:00:00Z' }),
      note({ id: 'moved', createdAt: '2026-11-12T10:00:00Z', taskId: 't1' }),
      note({ id: 'new', createdAt: '2026-11-10T10:00:00Z' }),
    ]
    expect(shownNotes(list).map((n) => n.id)).toEqual(['new', 'old'])
  })
})

describe('noteMeta and noteLabel', () => {
  const now = new Date('2026-11-12T15:00:00-05:00')
  it('says who wrote it and when', () => {
    expect(noteMeta(note({ source: 'Inbox agent', createdAt: '2026-11-12T09:14:00-05:00' }), now)).toBe('Inbox agent · Today, 9:14 AM')
    expect(noteMeta(note({ createdAt: '2026-11-11T18:02:00-05:00' }), now)).toBe('You · Yesterday, 6:02 PM')
    expect(noteMeta(note({ createdAt: '2026-11-09T08:00:00-05:00' }), now)).toBe('You · Mon, Nov 9, 8:00 AM')
    expect(noteMeta(note({}), now)).toBe('You')
  })

  it('names a note by its title, else its first line, shortened', () => {
    expect(noteLabel({ title: 'Wifi', text: 'Home' })).toBe('Wifi')
    expect(noteLabel({ text: '  Gate code\n4512' })).toBe('Gate code')
    expect(noteLabel({ text: 'x'.repeat(60) })).toBe(`${'x'.repeat(39)}…`)
  })
})

describe('taskFromNote', () => {
  it('uses the title and keeps the text as the task notes', () => {
    expect(taskFromNote(note({ title: 'Deck quotes', text: 'Ridgeline $4,800', source: 'Inbox agent' }), '2026-11-12')).toEqual({
      title: 'Deck quotes', due: '2026-11-12', description: 'Ridgeline $4,800', priority: 'normal', source: 'Inbox agent',
    })
  })

  it('takes the first line as the title without a title, and no notes when that is the whole note', () => {
    expect(taskFromNote(note({ text: 'Call the vet' }), '2026-11-12')).toEqual({
      title: 'Call the vet', due: '2026-11-12', description: undefined, priority: 'normal',
    })
    expect(taskFromNote(note({ text: '\nCall the vet\nabout the senior food' }), '2026-11-12')).toMatchObject({
      title: 'Call the vet', description: 'Call the vet\nabout the senior food',
    })
  })

  it('adds research findings after the text, naming the agent', () => {
    const researched = note({ title: 'Heat pumps', text: 'Worth it here?', findings: 'Yes: rebates cover 30%.', researchSource: 'Researcher' })
    expect(taskFromNote(researched, '2026-11-12').description).toBe('Worth it here?\n\nResearch (Researcher):\nYes: rebates cover 30%.')
    expect(taskFromNote(note({ text: 'Heat pumps', findings: 'Yes.' }), '2026-11-12').description).toBe('Research (agent):\nYes.')
  })

  it('cuts a long title to fit a task', () => {
    const task = taskFromNote(note({ text: 'y'.repeat(300) }), '2026-11-12')
    expect(task.title).toHaveLength(200)
    expect(task.title.endsWith('…')).toBe(true)
    expect(task.description).toBe('y'.repeat(300))
  })
})

describe('research', () => {
  it('is requested while the switch is on and done once findings arrive', () => {
    expect(researchState(note({}))).toBe('none')
    expect(researchState(note({ research: true }))).toBe('requested')
    expect(researchState(note({ research: true, findings: 'Found it' }))).toBe('done')
    // Findings stay shown even if the switch is later turned off.
    expect(researchState(note({ research: false, findings: 'Found it' }))).toBe('done')
  })

  it('queues requested notes still on the screen, oldest first', () => {
    const list = [
      note({ id: 'new', research: true, createdAt: '2026-11-12T10:00:00Z' }),
      note({ id: 'done', research: true, findings: 'x', createdAt: '2026-11-01T10:00:00Z' }),
      note({ id: 'task', research: true, taskId: 't1', createdAt: '2026-11-01T10:00:00Z' }),
      note({ id: 'off', createdAt: '2026-11-01T10:00:00Z' }),
      note({ id: 'old', research: true, createdAt: '2026-11-02T10:00:00Z' }),
    ]
    expect(researchQueue(list).map((n) => n.id)).toEqual(['old', 'new'])
  })

  it('only takes findings for notes that ask for research', () => {
    expect(researchRefusal(null)).toMatch(/No note/)
    expect(researchRefusal({ research: true, taskId: 't1' })).toMatch(/made into a task/)
    expect(researchRefusal({ research: false })).toMatch(/doesn't ask for research/)
    expect(researchRefusal({ research: true })).toBeNull()
  })

  it('checks findings', () => {
    expect(checkFindings('  Rebates cover 30%\nSource: https://a.b  ')).toEqual({ ok: true, findings: 'Rebates cover 30%\nSource: https://a.b' })
    expect(checkFindings('  ')).toEqual({ ok: false, error: 'findings is required' })
    expect(checkFindings(5)).toEqual({ ok: false, error: 'findings must be a string' })
    expect(checkFindings('x'.repeat(20001))).toMatchObject({ ok: false })
    expect(checkFindings('x'.repeat(20000))).toMatchObject({ ok: true })
  })

  it('says who posted the findings and when', () => {
    const now = new Date('2026-11-12T15:00:00-05:00')
    expect(findingsMeta(note({ researchSource: 'Researcher', researchedAt: '2026-11-12T10:02:00-05:00' }), now)).toBe('Researcher · Today, 10:02 AM')
    expect(findingsMeta(note({}), now)).toBe('Agent')
  })
})
