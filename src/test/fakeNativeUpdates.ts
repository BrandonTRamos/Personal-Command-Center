import type { NativeUpdates } from '../native/updates'

/** Stands in for `UpdatesPlugin.swift`, whose state outlasts the page. */
export class FakeNativeUpdates {
  /** What `deployedCommit()` returns, or an Error (or null) when offline / unavailable. */
  marker: string | Error | null = null
  /** How many times the live marker was checked. */
  checks = 0
  /** How many times TestFlight was opened. */
  openedTestFlight = 0
  /** Optional custom handler when a test needs to control async timing. */
  onCheck: (() => Promise<{ text: string }>) | null = null

  forPage(page: { open: boolean }): NativeUpdates {
    const gone = () => new Promise<never>(() => {})
    return {
      deployedCommit: async () => {
        if (!page.open) return gone()
        this.checks += 1
        if (this.onCheck) return this.onCheck()
        if (this.marker === null) throw Object.assign(new Error('Offline'), { code: 'UNAVAILABLE' })
        if (this.marker instanceof Error) throw this.marker
        return { text: this.marker }
      },
      openTestFlight: async () => {
        if (!page.open) return gone()
        this.openedTestFlight += 1
      },
    }
  }
}
