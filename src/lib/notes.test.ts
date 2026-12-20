import { describe, expect, it } from 'vitest'
import type { Note, NoteFollowUp } from '../data/types'
import {
  answerMeta,
  askedMeta,
  askLabel,
  canAskFollowUp,
  checkFindings,
  checkNote,
  checkQuestion,
  findingsMeta,
  followUpQueue,
  followUpRefusal,
  followUpsOf,
  latestResearchAt,
  newResearch,
  newResearchLabel,
  noteLabel,
  noteMeta,
  researchQueue,
  researchRefusal,
  matchesNoteFilter,
  noteBucket,
  noteFilterChips,
  notesSummary,
  researchState,
  shownNotes,
  taskFromNote,
  filterForNewNote,
  followUpCount,
  isDossierNote,
  layoutNotes,
  shortNoteDay,
} from './notes'

const note = (over: Partial<Note>): Note => ({ id: 'n', text: 'x', ...over })
/** A note whose findings are back (and, unless `researchSeenAt` is given, not yet opened). */
const readyNote = (id: string, over: Partial<Note> = {}) =>
  note({ id, research: true, findings: 'Found it', researchedAt: '2026-11-20T10:00:00.000Z', ...over })

describe('checkNote', () => {
  it('trims, and drops an empty title', () => {
    expect(checkNote({ title: '  Wifi ', text: ' Home\nrouter  ' })).toEqual({
      ok: true,
      title: 'Wifi',
      text: 'Home\nrouter',
    })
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
    expect(noteMeta(note({ source: 'Inbox agent', createdAt: '2026-11-12T09:14:00-05:00' }), now)).toBe(
      'Inbox agent · Today, 9:14 AM',
    )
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
    expect(
      taskFromNote(note({ title: 'Deck quotes', text: 'Ridgeline $4,800', source: 'Inbox agent' }), '2026-11-12'),
    ).toEqual({
      title: 'Deck quotes',
      due: '2026-11-12',
      description: 'Ridgeline $4,800',
      priority: 'normal',
      source: 'Inbox agent',
    })
  })

  it('takes the first line as the title without a title, and no notes when that is the whole note', () => {
    expect(taskFromNote(note({ text: 'Call the vet' }), '2026-11-12')).toEqual({
      title: 'Call the vet',
      due: '2026-11-12',
      description: undefined,
      priority: 'normal',
    })
    expect(taskFromNote(note({ text: '\nCall the vet\nabout the senior food' }), '2026-11-12')).toMatchObject({
      title: 'Call the vet',
      description: 'Call the vet\nabout the senior food',
    })
  })

  it('adds research findings after the text, naming the agent', () => {
    const researched = note({
      title: 'Heat pumps',
      text: 'Worth it here?',
      findings: 'Yes: rebates cover 30%.',
      researchSource: 'Researcher',
    })
    expect(taskFromNote(researched, '2026-11-12').description).toBe(
      'Worth it here?\n\nResearch (Researcher):\nYes: rebates cover 30%.',
    )
    expect(taskFromNote(note({ text: 'Heat pumps', findings: 'Yes.' }), '2026-11-12').description).toBe(
      'Research (agent):\nYes.',
    )
  })

  it('adds follow-up questions and answers after the findings', () => {
    const researched = note({ text: 'Tires', findings: 'Fine.', researchSource: 'Researcher' })
    const asked: NoteFollowUp[] = [
      { id: 'f1', noteId: 'n', question: 'Studded?', answer: 'No.', answeredBy: 'Researcher' },
      { id: 'f2', noteId: 'n', question: 'Rims?' },
    ]
    expect(taskFromNote(researched, '2026-11-12', asked).description).toBe(
      'Research (Researcher):\nFine.\n\nFollow-ups:\nQ: Studded?\nA (Researcher): No.\n\nQ: Rims?\n(no answer yet)',
    )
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
    expect(checkFindings('  Rebates cover 30%\nSource: https://a.b  ')).toEqual({
      ok: true,
      findings: 'Rebates cover 30%\nSource: https://a.b',
    })
    expect(checkFindings('  ')).toEqual({ ok: false, error: 'findings is required' })
    expect(checkFindings(5)).toEqual({ ok: false, error: 'findings must be a string' })
    expect(checkFindings('x'.repeat(20001))).toMatchObject({ ok: false })
    expect(checkFindings('x'.repeat(20000))).toMatchObject({ ok: true })
  })

  it('says who posted the findings and when', () => {
    const now = new Date('2026-11-12T15:00:00-05:00')
    expect(findingsMeta(note({ researchSource: 'Researcher', researchedAt: '2026-11-12T10:02:00-05:00' }), now)).toBe(
      'Researcher · Today, 10:02 AM',
    )
    expect(findingsMeta(note({}), now)).toBe('Agent')
  })
})

describe('follow-up questions', () => {
  const ask = (over: Partial<NoteFollowUp>): NoteFollowUp => ({ id: 'f', noteId: 'n', question: 'q', ...over })

  it('checks the question', () => {
    expect(checkQuestion('  Is the 600 loud?  ')).toEqual({ ok: true, question: 'Is the 600 loud?' })
    expect(checkQuestion('   ')).toMatchObject({ ok: false })
    expect(checkQuestion('x'.repeat(1001))).toMatchObject({ ok: false })
    expect(checkQuestion('x'.repeat(1000))).toMatchObject({ ok: true })
  })

  it('can be asked once there are findings, while the note is on the screen', () => {
    expect(canAskFollowUp(note({ findings: 'x' }))).toBe(true)
    expect(canAskFollowUp(note({ research: true }))).toBe(false)
    expect(canAskFollowUp(note({ findings: 'x', taskId: 't1' }))).toBe(false)
  })

  it("lists a note's follow-ups in the order they were asked", () => {
    const list = [
      ask({ id: 'b', createdAt: '2026-11-12T10:00:00Z' }),
      ask({ id: 'other', noteId: 'm', createdAt: '2026-11-01T10:00:00Z' }),
      ask({ id: 'a', createdAt: '2026-11-11T10:00:00Z' }),
    ]
    expect(followUpsOf('n', list).map((f) => f.id)).toEqual(['a', 'b'])
  })

  it('queues unanswered questions on notes still showing findings, oldest first', () => {
    const notes = [
      note({ id: 'n', findings: 'x' }),
      note({ id: 'task', findings: 'x', taskId: 't1' }),
      note({ id: 'none' }),
    ]
    const list = [
      ask({ id: 'late', createdAt: '2026-11-12T10:00:00Z' }),
      ask({ id: 'early', createdAt: '2026-11-10T10:00:00Z' }),
      ask({ id: 'answered', answer: 'yes', createdAt: '2026-11-09T10:00:00Z' }),
      ask({ id: 'task', noteId: 'task' }),
      ask({ id: 'none', noteId: 'none' }),
      ask({ id: 'deleted', noteId: 'gone' }),
    ]
    expect(followUpQueue(notes, list).map(({ followUp }) => followUp.id)).toEqual(['early', 'late'])
  })

  it('only takes answers for a question on that note, still on the screen', () => {
    expect(followUpRefusal(ask({}), note({}), 'n')).toBeNull()
    expect(followUpRefusal(null, note({}), 'n')).toMatch(/No follow-up/)
    expect(followUpRefusal(ask({ noteId: 'm' }), note({}), 'n')).toMatch(/another note \(note_id m\)/)
    expect(followUpRefusal(ask({}), null, 'n')).toMatch(/No note/)
    expect(followUpRefusal(ask({}), note({ taskId: 't1' }), 'n')).toMatch(/made into a task/)
  })

  it('says who asked and answered, and whom the box asks', () => {
    const now = new Date('2026-11-12T15:00:00-05:00')
    const f = ask({
      createdAt: '2026-11-12T10:14:00-05:00',
      answeredBy: 'Researcher',
      answeredAt: '2026-11-12T10:20:00-05:00',
    })
    expect(askedMeta(f, now)).toBe('You · Today, 10:14 AM')
    expect(answerMeta(f, now)).toBe('Researcher · Today, 10:20 AM')
    expect(askLabel({ researchSource: 'Researcher' })).toBe('Ask Researcher a follow-up')
    expect(askLabel({})).toBe('Ask the agent a follow-up')
  })
})

describe('new research (Today pill)', () => {
  const makeNote = (id: string, extra: Partial<Note> = {}): Note => ({
    id,
    text: id,
    research: true,
    findings: 'Found it',
    researchSource: 'Research agent',
    researchedAt: '2026-11-20T10:00:00.000Z',
    ...extra,
  })
  const answer = (id: string, noteId: string, answeredAt?: string): NoteFollowUp => ({
    id,
    noteId,
    question: 'And?',
    ...(answeredAt ? { answer: 'Yes', answeredBy: 'Research agent', answeredAt } : {}),
  })

  it('lists findings the user has not opened, newest first', () => {
    const items = newResearch([makeNote('a'), makeNote('b', { researchedAt: '2026-11-20T11:00:00.000Z' })], [])
    expect(items.map((i) => [i.note.id, i.kind])).toEqual([
      ['b', 'findings'],
      ['a', 'findings'],
    ])
    expect(newResearchLabel(items)).toBe('2 research updates')
  })

  it('drops a note once opened, and brings it back for a newer answer', () => {
    const seen = makeNote('a', { researchSeenAt: '2026-11-20T10:00:00.000Z' })
    expect(newResearch([seen], [])).toEqual([])
    expect(newResearch([seen], [answer('q1', 'a')])).toEqual([]) // still waiting for an answer
    const items = newResearch([seen], [answer('q1', 'a', '2026-11-20T12:00:00.000Z')])
    expect(items.map((i) => [i.note.id, i.kind, i.at])).toEqual([['a', 'answer', '2026-11-20T12:00:00.000Z']])
    expect(newResearchLabel(items)).toBe('Answer ready')
    expect(
      newResearch(
        [{ ...seen, researchSeenAt: '2026-11-20T12:00:00.000Z' }],
        [answer('q1', 'a', '2026-11-20T12:00:00.000Z')],
      ),
    ).toEqual([])
  })

  it('brings a note back when an agent replaces its findings', () => {
    const items = newResearch(
      [makeNote('a', { researchSeenAt: '2026-11-20T10:00:00.000Z', researchedAt: '2026-11-20T13:00:00.000Z' })],
      [],
    )
    expect(newResearchLabel(items)).toBe('Research ready')
  })

  it('leaves out notes without findings, notes made into tasks and other notes’ answers', () => {
    expect(
      newResearch(
        [makeNote('a', { findings: undefined, researchedAt: undefined })],
        [answer('q1', 'a', '2026-11-20T12:00:00.000Z')],
      ),
    ).toEqual([])
    expect(newResearch([makeNote('a', { taskId: 't1' })], [])).toEqual([])
    const seen = makeNote('a', { researchSeenAt: '2026-11-20T10:00:00.000Z' })
    expect(newResearch([seen], [answer('q1', 'b', '2026-11-20T12:00:00.000Z')])).toEqual([])
  })

  it('latestResearchAt takes the later of findings and answers', () => {
    expect(latestResearchAt(makeNote('a'), [answer('q1', 'a', '2026-11-20T09:00:00.000Z')])).toBe(
      '2026-11-20T10:00:00.000Z',
    )
    expect(latestResearchAt(makeNote('a'), [answer('q1', 'a', '2026-11-20T12:00:00.000Z')])).toBe(
      '2026-11-20T12:00:00.000Z',
    )
  })
})

describe('notesSummary', () => {
  const asked = (id: string, noteId: string, answeredAt?: string): NoteFollowUp => ({
    id,
    noteId,
    question: 'And?',
    createdAt: '2026-11-20T11:00:00.000Z',
    ...(answeredAt ? { answer: 'Yes', answeredBy: 'Research agent', answeredAt } : {}),
  })

  it('counts the notes', () => {
    expect(notesSummary([], [])).toBe('0 notes')
    expect(notesSummary([note({ id: 'a' })], [])).toBe('1 note')
    expect(notesSummary([note({ id: 'a' }), note({ id: 'b' })], [])).toBe('2 notes')
  })

  it('says when research is ready to read', () => {
    const list = [readyNote('a'), note({ id: 'b' }), note({ id: 'c' }), note({ id: 'd' }), note({ id: 'e' })]
    expect(notesSummary(list, [])).toBe('5 notes · 1 research ready')
    expect(notesSummary([readyNote('a'), readyNote('b'), note({ id: 'c' })], [])).toBe('3 notes · 2 research ready')
  })

  it('says "answer ready" when the one new thing is an answer', () => {
    const seen = readyNote('a', { researchSeenAt: '2026-11-20T10:00:00.000Z' })
    expect(notesSummary([seen, note({ id: 'b' })], [asked('q1', 'a', '2026-11-20T12:00:00.000Z')])).toBe(
      '2 notes · 1 answer ready',
    )
  })

  it('counts research still being worked on when nothing new is ready', () => {
    const seen = readyNote('a', { researchSeenAt: '2026-11-20T10:00:00.000Z' })
    const list = [
      seen,
      note({ id: 'b', research: true }),
      note({ id: 'c', research: true }),
      note({ id: 'd' }),
      note({ id: 'e' }),
    ]
    expect(notesSummary(list, [asked('q1', 'a')])).toBe('5 notes · 2 researching')
    expect(notesSummary([seen, note({ id: 'b' })], [])).toBe('2 notes')
  })

  it('puts ready research ahead of research being worked on', () => {
    expect(notesSummary([readyNote('a'), note({ id: 'b', research: true })], [])).toBe('2 notes · 1 research ready')
  })
})

describe('isDossierNote', () => {
  it('makes a dossier of a note with findings, a long note or one with many lines', () => {
    expect(isDossierNote(note({ text: 'Tires?', findings: 'All-seasons are fine.' }))).toBe(true)
    expect(isDossierNote(note({ text: 'x'.repeat(221) }))).toBe(true)
    expect(isDossierNote(note({ text: 'a\nb\nc\nd\ne' }))).toBe(true)
  })

  it('keeps short notes compact, research requested or not', () => {
    expect(isDossierNote(note({ text: 'x'.repeat(220) }))).toBe(false)
    expect(isDossierNote(note({ text: `  ${'x'.repeat(220)}  ` }))).toBe(false)
    expect(isDossierNote(note({ text: 'a\nb\nc\nd' }))).toBe(false)
    expect(isDossierNote(note({ text: 'Heat pump or furnace?', research: true }))).toBe(false)
  })
})

describe('layoutNotes', () => {
  const dossier = (id: string) => note({ id, text: 'Tires?', findings: 'Fine.' })
  const short = (id: string) => note({ id, text: 'Short' })
  const ids = (items: ReturnType<typeof layoutNotes>) =>
    items.map((item) => (item.kind === 'dossier' ? item.note.id : item.notes.map((n) => n.id)))

  it('keeps the order, grouping short notes that sit together', () => {
    const list = [short('a'), dossier('b'), short('c'), short('d'), short('e'), dossier('f'), short('g')]
    expect(ids(layoutNotes(list))).toEqual([['a'], 'b', ['c', 'd', 'e'], 'f', ['g']])
    expect(layoutNotes(list)[0]).toEqual({ kind: 'compact-row', notes: [list[0]] })
    expect(layoutNotes(list)[1]).toEqual({ kind: 'dossier', note: list[1] })
  })

  it('handles only dossiers, only short notes and none', () => {
    expect(ids(layoutNotes([dossier('a'), dossier('b')]))).toEqual(['a', 'b'])
    expect(ids(layoutNotes([short('a'), short('b')]))).toEqual([['a', 'b']])
    expect(layoutNotes([])).toEqual([])
  })
})

describe('shortNoteDay', () => {
  const now = new Date('2026-11-12T15:00:00-05:00')
  it('says the day a note was written, briefly', () => {
    expect(shortNoteDay('2026-11-12T09:14:00-05:00', now)).toBe('Today')
    expect(shortNoteDay('2026-11-11T23:59:00-05:00', now)).toBe('Yesterday')
    expect(shortNoteDay('2026-10-19T08:00:00-04:00', now)).toBe('Mon, Oct 19')
    expect(shortNoteDay(undefined, now)).toBe('')
  })
})

describe('followUpCount', () => {
  it('counts follow-up questions for the findings line, nothing with none', () => {
    expect(followUpCount(0)).toBe('')
    expect(followUpCount(1)).toBe('1 follow-up')
    expect(followUpCount(3)).toBe('3 follow-ups')
  })
})

describe('note status filters', () => {
  const pending = (id: string) => note({ id, research: true })
  const scratch = (id: string) => note({ id })

  it('puts each note in one bucket: ready findings, pending research, or scratch', () => {
    expect(noteBucket(readyNote('a'))).toBe('ready')
    expect(noteBucket(pending('b'))).toBe('pending')
    expect(noteBucket(scratch('c'))).toBe('scratch')
    // Findings kept after Research was switched off still count as ready.
    expect(noteBucket(note({ id: 'd', research: false, findings: 'Old findings' }))).toBe('ready')
  })

  it('matches a note against a filter', () => {
    expect(matchesNoteFilter(readyNote('a'), 'all')).toBe(true)
    expect(matchesNoteFilter(readyNote('a'), 'ready')).toBe(true)
    expect(matchesNoteFilter(readyNote('a'), 'pending')).toBe(false)
    expect(matchesNoteFilter(pending('b'), 'pending')).toBe(true)
    expect(matchesNoteFilter(scratch('c'), 'scratch')).toBe(true)
    expect(matchesNoteFilter(scratch('c'), 'ready')).toBe(false)
    // What quick capture has before the note exists: just whether Research is on.
    expect(matchesNoteFilter({ research: true }, 'pending')).toBe(true)
    expect(matchesNoteFilter({ research: false }, 'pending')).toBe(false)
    expect(matchesNoteFilter({ research: false }, 'scratch')).toBe(true)
  })

  it('hides the chips while every note sits in one bucket', () => {
    expect(noteFilterChips([], [])).toEqual([])
    expect(noteFilterChips([scratch('a'), scratch('b')], [])).toEqual([])
    expect(noteFilterChips([pending('a')], [])).toEqual([])
  })

  it('lists All and each bucket in use, with counts', () => {
    const seen = { researchSeenAt: '2026-11-20T10:00:00.000Z' }
    const list = [readyNote('a', seen), pending('b'), scratch('c'), scratch('d'), scratch('e')]
    expect(noteFilterChips(list, [])).toEqual([
      { id: 'all', label: 'All', count: 5 },
      { id: 'ready', label: 'Ready', count: 1 },
      { id: 'pending', label: 'Pending', count: 1 },
      { id: 'scratch', label: 'Scratch', count: 3 },
    ])
    expect(noteFilterChips([pending('b'), scratch('c')], []).map((c) => c.id)).toEqual(['all', 'pending', 'scratch'])
  })

  it('marks Ready while findings or an answer have not been opened', () => {
    const chips = noteFilterChips([readyNote('a'), scratch('b')], [])
    expect(chips.find((c) => c.id === 'ready')).toEqual({ id: 'ready', label: 'Ready', count: 1, highlight: true })
    const seen = readyNote('a', { researchSeenAt: '2026-11-20T10:00:00.000Z' })
    expect(noteFilterChips([seen, scratch('b')], []).find((c) => c.id === 'ready')?.highlight).toBeUndefined()
    const answered: NoteFollowUp = {
      id: 'q1',
      noteId: 'a',
      question: 'And?',
      answer: 'Yes',
      answeredAt: '2026-11-20T12:00:00.000Z',
    }
    expect(noteFilterChips([seen, scratch('b')], [answered]).find((c) => c.id === 'ready')?.highlight).toBe(true)
  })

  it('keeps the chip that is on, even once its last note has gone', () => {
    // The one pending note was made into a task: only scratch notes are left, but Pending is still on.
    expect(noteFilterChips([scratch('a'), scratch('b')], [], 'pending')).toEqual([
      { id: 'all', label: 'All', count: 2 },
      { id: 'pending', label: 'Pending', count: 0 },
      { id: 'scratch', label: 'Scratch', count: 2 },
    ])
    expect(noteFilterChips([], [], 'ready')).toEqual([
      { id: 'all', label: 'All', count: 0 },
      { id: 'ready', label: 'Ready', count: 0 },
    ])
  })

  it('keeps the chip that is on after adding a note it shows, else goes back to All', () => {
    // Quick capture and the + sheet both add a note with no findings: Research on is pending, off is scratch.
    expect(filterForNewNote('all', { research: true })).toBe('all')
    expect(filterForNewNote('pending', { research: true })).toBe('pending')
    expect(filterForNewNote('scratch', { research: false })).toBe('scratch')
    expect(filterForNewNote('ready', { research: true })).toBe('all')
    expect(filterForNewNote('ready', { research: false })).toBe('all')
    expect(filterForNewNote('pending', { research: false })).toBe('all')
    expect(filterForNewNote('scratch', { research: true })).toBe('all')
  })
})
