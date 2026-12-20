import { useSyncExternalStore } from 'react'

/** The red message shown when a change couldn't be saved (src/components/SaveErrorToast.tsx). */
export type SaveError = { id: number; title: string; detail: string }

const SHOW_MS = 10000

let current: SaveError | null = null
let lastId = 0
let timer: number | undefined
const listeners = new Set<() => void>()

/** Server messages can be long JSON; keep the start. */
const short = (text: string) => (text.length > 100 ? `${text.slice(0, 99).trimEnd()}…` : text)

/** DynamoDB's refusal of a version-checked write: the item was changed (another device, an agent) after it was read. */
const CHANGED_ELSEWHERE = /conditional request failed|ConditionalCheckFailed/i

/** What to tell the user; `what` finishes "Couldn't …", e.g. `add “Buy milk”`. */
export function saveErrorText(
  what: string,
  err: unknown,
  online: boolean,
  rolledBack = true,
): { title: string; detail: string } {
  const reason = !online
    ? "You're offline."
    : err instanceof Error && CHANGED_ELSEWHERE.test(err.message)
      ? 'It changed somewhere else first.'
      : err instanceof Error && err.message
        ? `${short(err.message).replace(/\.$/, '')}.`
        : 'The server didn’t accept it.'
  return {
    title: `Couldn't ${what}`,
    detail: `${reason} ${rolledBack ? 'Your change was undone.' : 'Check the saved item before retrying.'}`,
  }
}

/** Shows the red message for a failed save, replacing any earlier one. */
export function reportSaveError(what: string, err: unknown, rolledBack = true) {
  current = { id: ++lastId, ...saveErrorText(what, err, navigator.onLine, rolledBack) }
  window.clearTimeout(timer)
  timer = window.setTimeout(dismissSaveError, SHOW_MS)
  listeners.forEach((l) => l())
}

export function dismissSaveError() {
  window.clearTimeout(timer)
  current = null
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSaveError(): SaveError | null {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  )
}
