import { useCallback, useEffect, useRef, useState } from 'react'
import type { Decision } from '../data/types'
import { useUndoWindow } from './useJustDone'
import { snoozedLabel } from './briefActions'
import { backendConfigured, client, submitDecision } from './backend'
import { reconcileDecisions } from './briefDay'
import { dataSession, flushDataCache, isDataSession, readCached, writeCached } from './dataCache'
import { fromISODate } from './dates'
import { toDecision } from './modelRows'
import { listAll, PAGE_SIZE } from './pageSize'
import { useResumeCount } from './resume'

// The generated mutation isn't involved in direct DynamoDB updates, so an
// observeQuery subscription alone can leave the other device stale forever.
function useDecisions(day: string, demo?: Decision[]) {
  const [session] = useState(dataSession)
  const [questions, setQuestions] = useState(() => demo ?? readCached<Decision>('decisions') ?? [])
  const [connected, setConnected] = useState(!!demo)
  const resumed = useResumeCount()
  const since = fromISODate(day).toISOString()
  const discard = useCallback(({ id, createdAt }: Decision) => {
    setQuestions(old => old.filter(q => q.id !== id || q.createdAt !== createdAt))
  }, [])
  const receive = useCallback((rows: Decision[]) => {
    setQuestions(old => reconcileDecisions(old, rows).filter(q => q.expiresAt >= since))
  }, [since])

  useEffect(() => {
    if (!demo) writeCached('decisions', questions, session)
  }, [questions, session, demo])

  useEffect(() => {
    if (demo) return
    let sequence = 0
    async function refresh() {
      const request = ++sequence
      if (!navigator.onLine || !isDataSession(session)) {
        setConnected(false)
        return
      }
      if (document.hidden) return
      const current = () => request === sequence && isDataSession(session)
      try {
        // Every question resolved today must also have a deadline after local midnight.
        const rows = await listAll(nextToken => bounded(client!.models.Decision.list({
          filter: { expiresAt: { ge: since } }, limit: PAGE_SIZE, nextToken,
        })))
        if (!current()) return
        receive(rows.map(toDecision))
        setConnected(true)
      } catch {
        if (current()) setConnected(false)
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 15_000)
    window.addEventListener('offline', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      sequence++
      clearInterval(timer)
      window.removeEventListener('offline', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [demo, receive, resumed, session, since])
  return { questions, receive, discard, connected, session }
}

type DecisionResponse =
  | { action: 'answer'; choiceId: string }
  | { action: 'dismiss' }
  | { action: 'snooze'; snoozedUntil: string }

async function saveResponse(question: Decision, response: DecisionResponse, session: number) {
  const { id, createdAt, revision } = question
  const input = { id, createdAt, revision: revision ?? 0, ...response }
  if (!backendConfigured) {
    const now = new Date()
    if (Date.parse(question.expiresAt) <= now.getTime()) return { ...question, expired: true }
    const outcome = response.action === 'answer'
      ? { choiceId: response.choiceId, answeredAt: now.toISOString() }
      : response.action === 'snooze' ? { snoozedUntil: response.snoozedUntil } : { dismissedAt: now.toISOString() }
    return { ...question, ...outcome, revision: input.revision + 1, expired: false }
  }
  const controller = new AbortController()
  const abort = () => controller.abort()
  window.addEventListener('offline', abort)
  try {
    const data = await bounded(submitDecision(input, controller.signal, () => isDataSession(session)))
    if (!data || data.id !== id || data.createdAt !== createdAt || !Number.isInteger(data.revision)
      || typeof data.expired !== 'boolean') throw new Error('Response unconfirmed')
    return data
  } finally {
    window.removeEventListener('offline', abort)
    abort()
  }
}

async function bounded<T>(work: Promise<T>): Promise<T> {
  let timer: number | undefined
  try {
    return await Promise.race([work, new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(new Error('Request timed out')), 10_000)
    })])
  } finally {
    clearTimeout(timer)
  }
}

type Check = { question: Decision; action: DecisionResponse['action'] }
type Notice = { message: string; error?: boolean }
type Result = Awaited<ReturnType<typeof saveResponse>>

function confirmation(question: Decision, result: Result, response?: DecisionResponse): Notice {
  if (result.dismissedAt) {
    return { message: response?.action === 'dismiss' ? 'Question dismissed' : 'Question already dismissed' }
  }
  const choice = question.choices.find(c => c.id === result.choiceId)
  if (result.answeredAt && choice) {
    const other = response && !(response.action === 'answer' && choice.id === response.choiceId)
    return { message: (other ? 'Already answered · ' : 'Answer saved · ') + choice.label }
  }
  if (result.expired || Date.parse(question.expiresAt) <= Date.now()) return { error: true, message: 'This question expired.' }
  if (result.snoozedUntil && Date.parse(result.snoozedUntil) > Date.now()) {
    const selected = response?.action === 'snooze' && response.snoozedUntil === result.snoozedUntil
    const until = snoozedLabel(result.snoozedUntil, new Date())
    return { message: selected ? `Snoozed until ${until}` : `Already snoozed until ${until}` }
  }
  return { error: true, message: 'This question is still open. Try again.' }
}

export function useResponses(day: string, demo?: Decision[]) {
  const { questions, receive, discard, connected, session } = useDecisions(day, demo)
  const [saving, setSaving] = useState<{ id: string; action: DecisionResponse['action'] } | null>(null)
  const [check, setCheck] = useState(() => demo ? null : readCached<Check>('decisionCheck')?.[0] ?? null)
  const busy = useRef(false)
  const { value: notice, remember, forget } = useUndoWindow<Notice>()

  const finish = useCallback((question: Decision, result: Result | null, response?: DecisionResponse) => {
    if (!demo && !isDataSession(session)) return
    if (result) {
      receive([{ ...question, ...result }])
      remember(confirmation(question, result, response))
    } else {
      discard(question)
      remember({ error: true, message: 'This question is no longer available.' })
    }
    if (!demo) writeCached('decisionCheck', [], session)
    setCheck(null)
  }, [demo, discard, receive, remember, session])

  // A failed check stays read-only. Each successful feed refresh gives us
  // another chance to read, never to resubmit the user's action.
  useEffect(() => {
    if (!check || !connected || !navigator.onLine || !isDataSession(session)) return
    let closed = false
    const { id, createdAt } = check.question
    async function verify(question: Decision) {
      try {
        const { data, errors } = await bounded(client!.queries.decisionStatus({ id, createdAt }))
        if (closed || errors?.length || data === undefined) return
        if (data !== null && (data.id !== id || data.createdAt !== createdAt)) return
        finish(question, data)
      } catch {
        // Keep the unconfirmed message and wait for recovery.
      }
    }
    void verify(check.question)
    return () => { closed = true }
  }, [check, connected, questions, finish, session])

  async function respond(question: Decision, response: DecisionResponse) {
    if (busy.current || check || !connected || (!demo && (!navigator.onLine || !isDataSession(session)))) return
    busy.current = true
    const pending = { question, action: response.action }
    setSaving({ id: question.id, action: response.action })
    forget()
    // Preserve only what a read needs across a reload. No submitted choice or wake time.
    if (!demo) {
      writeCached('decisionCheck', [pending], session)
      flushDataCache()
    }
    try {
      finish(question, await saveResponse(question, response, session), response)
    } catch {
      if (isDataSession(session)) setCheck(pending)
    } finally {
      busy.current = false
      setSaving(null)
    }
  }
  const action = check && { answer: 'Answer', dismiss: 'Dismissal', snooze: 'Snooze' }[check.action]
  const warning = action && { error: true, message: `${action} unconfirmed. Checking the saved result when connected.` }
  return { questions, responses: { respond, saving, notice: warning || notice, readOnly: !connected || !!check } }
}
