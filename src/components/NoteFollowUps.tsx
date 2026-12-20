import { useState, type KeyboardEvent } from 'react'
import type { Note, NoteFollowUp } from '../data/types'
import { answerMeta, askedMeta, askLabel, checkQuestion, QUESTION_MAX } from '../lib/notes'
import { HourglassIcon, SearchIcon } from './Icons'
import { Linkify } from './Linkify'

/**
 * Follow-up questions about a note's findings, each with the agent's answer or "Waiting for an answer". `clamped`
 * (the card) cuts long answers to their first lines; the sheet shows them whole.
 */
export function FollowUpThread({
  followUps,
  now,
  clamped = false,
}: {
  followUps: NoteFollowUp[]
  now: Date
  clamped?: boolean
}) {
  if (!followUps.length) return null
  return (
    <ol className="note-follow-ups" aria-label="Follow-up questions">
      {followUps.map((f) => (
        <li key={f.id} className="note-follow-up">
          <div className="note-question">
            <span className="note-question-who">{askedMeta(f, now)}</span>
            <p className="note-question-text">{f.question}</p>
          </div>
          {f.answer ? (
            <div className="note-findings">
              <span className="note-findings-who">
                <SearchIcon size={13} />
                {answerMeta(f, now)}
              </span>
              <p className={`note-findings-text${clamped ? ' clamped' : ''}`}>
                <Linkify text={f.answer} />
              </p>
            </div>
          ) : (
            <span className="note-research-tag">
              <HourglassIcon size={13} />
              Waiting for an answer
            </span>
          )}
        </li>
      ))}
    </ol>
  )
}

/**
 * "Ask Research agent a follow-up…" and Ask. Not a form of its own, since the note sheet is one: Enter asks instead of
 * saving the sheet. `compact` (a Dossier card): one slim strip, the agent named in the placeholder.
 */
export function AskFollowUp({
  note,
  onAsk,
  compact = false,
}: {
  note: Pick<Note, 'researchSource'> & { id: string }
  onAsk: (question: string) => void
  compact?: boolean
}) {
  const [question, setQuestion] = useState('')
  const check = checkQuestion(question)
  const ask = () => {
    if (!check.ok) return
    onAsk(check.question)
    setQuestion('')
  }
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
    e.preventDefault()
    ask()
  }
  const label = askLabel(note)
  return (
    <div className={compact ? 'note-ask note-ask-compact' : 'note-ask'}>
      <input
        className="field"
        type="text"
        enterKeyHint="send"
        placeholder={compact ? `${label}…` : 'Ask a follow-up…'}
        aria-label={label}
        maxLength={QUESTION_MAX}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <button type="button" className={compact ? 'note-ask-send' : 'btn primary'} disabled={!check.ok} onClick={ask}>
        Ask
        {compact && <span aria-hidden="true">↵</span>}
      </button>
    </div>
  )
}
