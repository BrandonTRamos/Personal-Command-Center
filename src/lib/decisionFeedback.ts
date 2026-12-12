import type { Decision } from '../data/types'
import { snoozedLabel } from './briefActions'
import { decisionState } from './briefDay'

export type DecisionResponse =
  | { action: 'answer'; choiceId: string }
  | { action: 'dismiss' }
  | { action: 'snooze'; snoozedUntil: string }

export type DecisionCheck = { question: Decision; action: DecisionResponse['action'] }
export const decisionKey = (q: Decision) => q.id + ':' + q.createdAt

export type Notice = { message: string; error?: boolean }

export function decisionFeedback(question: Decision, now: Date, response?: DecisionResponse): Notice {
  const { status } = decisionState(question, now)
  if (status === 'answered') {
    const choice = question.choices.find(c => c.id === question.choiceId)
    if (!choice) return { error: true, message: 'The saved answer is unavailable.' }
    const other = response && !(response.action === 'answer' && choice.id === response.choiceId)
    return { message: (other ? 'Already answered · ' : 'Answer saved · ') + choice.label }
  }
  if (status === 'dismissed') {
    return { message: response?.action === 'dismiss' ? 'Question dismissed' : 'Question already dismissed' }
  }
  if (status === 'expired') return { error: true, message: 'This question expired.' }
  if (status === 'snoozed') {
    const selected = response?.action === 'snooze' && response.snoozedUntil === question.snoozedUntil
    const until = snoozedLabel(question.snoozedUntil!, now)
    return { message: selected ? `Snoozed until ${until}` : `Already snoozed until ${until}` }
  }
  return { error: true, message: 'This question is still open. Try again.' }
}
