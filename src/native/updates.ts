/**
 * Build updates on the phone (`UpdatesPlugin.swift`): reads the live Web app's `deployed-commit.txt` directly from
 * native code (avoiding cross-origin headers and CSP changes on the Web app) and opens TestFlight.
 */
export interface NativeUpdates {
  /** Reads the live site's `deployed-commit.txt`. Rejects when offline or when the live site doesn't answer 200. */
  deployedCommit(): Promise<{ text: string }>
  /** Opens TestFlight so a newer build can be installed. */
  openTestFlight(): Promise<void>
}
