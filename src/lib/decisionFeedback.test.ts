import { expect, it } from 'vitest'
import { decisionFeedback } from './decisionFeedback'

const question = {
  id: 'visit',
  source: 'House',
  text: 'When?',
  createdAt: '2026-12-12T15:00:00Z',
  expiresAt: '2026-12-12T17:00:00Z',
  choices: [
    { id: 'fri', label: 'Ask Friday' },
    { id: 'skip', label: 'Skip this visit' },
  ],
}
const wake = '2026-12-12T16:00:00Z'
const deadline = new Date(question.expiresAt)

it('confirms the winning answer or dismissal even when recovery crosses the deadline', () => {
  const answered = { ...question, choiceId: 'skip', answeredAt: wake }
  expect(decisionFeedback(answered, deadline).message).toBe('Answer saved · Skip this visit')
  expect(decisionFeedback(answered, deadline, { action: 'answer', choiceId: 'fri' }).message).toBe(
    'Already answered · Skip this visit',
  )
  expect(decisionFeedback({ ...question, dismissedAt: wake }, deadline).message).toBe('Question already dismissed')
})

it('offers retry only while pending, from the exact wake until expiry by either clock', () => {
  const asleep = { ...question, snoozedUntil: wake }
  const before = new Date('2026-12-12T15:59:59Z')
  expect(decisionFeedback(asleep, before).message).toBe('Already snoozed until 11:00 AM')
  expect(decisionFeedback(asleep, before, { action: 'snooze', snoozedUntil: wake }).message).toBe(
    'Snoozed until 11:00 AM',
  )
  expect(decisionFeedback(asleep, new Date(wake))).toEqual({
    error: true,
    message: 'This question is still open. Try again.',
  })
  expect(decisionFeedback(asleep, deadline).message).toBe('This question expired.')
  expect(decisionFeedback({ ...question, expired: true }, before).message).toBe('This question expired.')
})
