import { useCallback, useEffect, useRef, useState } from 'react'
import type { Decision } from '../data/types'
import {
  decisionFeedback,
  decisionKey,
  type DecisionCheck,
  type DecisionResponse,
  type Notice,
} from './decisionFeedback'
import { backendConfigured, client, submitDecision } from './backend'
import { decisionState, reconcileDecisions } from './briefDay'
import {
  clearDecisionCheck,
  dataSession,
  flushDataCache,
  isDataSession,
  readCached,
  readDecisionChecks,
  saveDecisionCheck,
  writeCached,
} from './dataCache'
import { fromISODate } from './dates'
import { toDecision } from './modelRows'
import { listAll, PAGE_SIZE } from './pageSize'
import { useResumeCount } from './resume'

// Direct DynamoDB updates bypass AppSync mutations, so polling keeps other devices current.
function useDecisions(day: string, demo?: Decision[]) {
  const [session] = useState(dataSession)
  const [questions, setQuestions] = useState(() => demo ?? readCached<Decision>('decisions') ?? [])
  const [connected, setConnected] = useState(!!demo)
  const resumed = useResumeCount()
  const since = fromISODate(day).toISOString()
  const latest = useRef(questions)
  const missing = useRef(new Set<string>())

  const receive = useCallback(
    (rows: Decision[], removed?: Decision) => {
      if (removed) missing.current.add(decisionKey(removed))
      const merged = reconcileDecisions(latest.current, rows).filter(
        (q) => q.expiresAt >= since && !missing.current.has(decisionKey(q)),
      )
      latest.current = merged
      setQuestions(merged)
      if (!demo) writeCached('decisions', merged, session)
      return merged
    },
    [demo, session, since],
  )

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
        const rows = await listAll((nextToken) =>
          bounded(client!.models.Decision.list({ filter: { expiresAt: { ge: since } }, limit: PAGE_SIZE, nextToken })),
        )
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed refreshes questions immediately on reconnect instead of waiting for the next poll
  }, [demo, receive, resumed, session, since])
  return { questions, latest, receive, connected, session }
}

const validStatus = (
  data: { id?: unknown; createdAt?: unknown; revision?: unknown; expired?: unknown } | null | undefined,
  id: string,
  createdAt: string,
) =>
  !!data &&
  data.id === id &&
  data.createdAt === createdAt &&
  Number.isInteger(data.revision) &&
  typeof data.expired === 'boolean'

async function saveResponse(question: Decision, response: DecisionResponse, session: number) {
  const { id, createdAt, revision } = question
  const input = { id, createdAt, revision: revision ?? 0, ...response }
  if (!backendConfigured) {
    const now = new Date()
    if (Date.parse(question.expiresAt) <= now.getTime()) return { ...question, expired: true }
    const outcome =
      response.action === 'answer'
        ? { choiceId: response.choiceId, answeredAt: now.toISOString() }
        : response.action === 'snooze'
          ? { snoozedUntil: response.snoozedUntil }
          : { dismissedAt: now.toISOString() }
    return { ...question, ...outcome, revision: input.revision + 1, expired: false }
  }
  const controller = new AbortController()
  const abort = () => controller.abort()
  window.addEventListener('offline', abort)
  try {
    const data = await bounded(submitDecision(input, controller.signal, () => isDataSession(session)))
    if (!validStatus(data, id, createdAt)) throw new Error('Response unconfirmed')
    return data!
  } finally {
    window.removeEventListener('offline', abort)
    abort()
  }
}

async function bounded<T>(work: Promise<T>): Promise<T> {
  let timer: number | undefined
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = window.setTimeout(() => reject(new Error('Request timed out')), 10_000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

type Result = Awaited<ReturnType<typeof saveResponse>>
const unconfirmed = ({ action, question }: DecisionCheck) => ({
  key: decisionKey(question),
  error: true,
  message: `${{ answer: 'Answer', dismiss: 'Dismissal', snooze: 'Snooze' }[action]} unconfirmed. Checking the saved result when connected. ${question.text}`,
})

function useNotices(checks: DecisionCheck[]) {
  const [notices, setNotices] = useState<(Notice & { key: string })[]>(() => checks.map(unconfirmed))
  const timers = useRef(new Map<string, number>())
  useEffect(() => {
    const active = timers.current
    return () => active.forEach((timer) => clearTimeout(timer))
  }, [])
  const show = useCallback(function update(key: string, notice?: Notice, persistent = false) {
    clearTimeout(timers.current.get(key))
    timers.current.delete(key)
    setNotices((old) => {
      const rest = old.filter((item) => item.key !== key)
      return notice ? [{ key, ...notice }, ...rest] : rest
    })
    if (notice && !persistent)
      timers.current.set(
        key,
        window.setTimeout(() => update(key), 8000),
      )
  }, [])
  return { notices, show }
}

export function useResponses(day: string, demo?: Decision[]) {
  const { questions, latest, receive, connected, session } = useDecisions(day, demo)
  const [pending, setPending] = useState<(DecisionCheck & { saving?: boolean })[]>(() =>
    demo ? [] : readDecisionChecks(),
  )
  const busy = useRef(new Set<string>())
  const verifying = useRef(new Set<DecisionCheck>())
  const { notices, show } = useNotices(pending)

  const finish = useCallback(
    (question: Decision, result: Result | null, response?: DecisionResponse) => {
      if (!demo && !isDataSession(session)) return
      const key = decisionKey(question)
      if (result) {
        const saved = { ...question, ...result }
        const current = receive([saved]).find((q) => decisionKey(q) === key)
        show(key, decisionFeedback(current ?? saved, new Date(), response))
      } else {
        receive([], question)
        show(key, { error: true, message: 'This question is no longer available.' })
      }
      if (!demo) {
        clearDecisionCheck(question, session)
        flushDataCache()
      }
      setPending((old) => old.filter((item) => decisionKey(item.question) !== key))
    },
    [demo, receive, show, session],
  )

  useEffect(() => {
    if (!connected || !navigator.onLine || !isDataSession(session)) return
    async function verify(check: DecisionCheck) {
      const { id, createdAt } = check.question
      verifying.current.add(check)
      try {
        const { data, errors } = await bounded(client!.queries.decisionStatus({ id, createdAt }))
        if (errors?.length || data === undefined) return
        if (data !== null && !validStatus(data, id, createdAt)) return
        finish(check.question, data)
      } catch {
        /* Keep the unconfirmed message and wait for recovery. */
      } finally {
        verifying.current.delete(check)
      }
    }
    for (const check of pending) if (!check.saving && !verifying.current.has(check)) void verify(check)
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- a fresh questions list triggers another status check for answers left unconfirmed by a failed request
  }, [pending, connected, questions, finish, session])

  const pendingFor = (q: Decision) => pending.find((item) => decisionKey(item.question) === decisionKey(q))
  async function respond(question: Decision, response: DecisionResponse) {
    const key = decisionKey(question)
    if (
      busy.current.has(key) ||
      pendingFor(question) ||
      !connected ||
      (!demo && (!navigator.onLine || !isDataSession(session)))
    )
      return
    if (!latest.current.includes(question) || decisionState(question, new Date()).status !== 'pending') return
    const check = { question, action: response.action }
    if (!demo && !saveDecisionCheck(check, session)) {
      show(key, {
        error: true,
        message: 'Device storage is unavailable. Nothing was sent. Allow storage or free up space and try again.',
      })
      return
    }
    busy.current.add(key)
    setPending((old) => [{ ...check, saving: true }, ...old])
    show(key)
    try {
      finish(question, await saveResponse(question, response, session), response)
    } catch {
      if (isDataSession(session)) {
        show(key, unconfirmed(check), true)
        setPending((old) => old.map((item) => (decisionKey(item.question) === key ? check : item)))
      }
    } finally {
      busy.current.delete(key)
    }
  }
  return { questions, responses: { respond, pendingFor, notices, readOnly: !connected } }
}
