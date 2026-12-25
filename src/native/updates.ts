/**
 * Build updates on the phone (`UpdatesPlugin.swift`): reads the verified release directly from
 * native code (avoiding cross-origin headers and CSP changes on the Web app) and opens TestFlight.
 */
export interface NativeUpdates {
  /** Public workflow response and the signed app’s GitHub release number and attempt. */
  testFlightRelease(): Promise<{ text: string; installed: string }>
  /** Opens TestFlight so a newer build can be installed. */
  openTestFlight(): Promise<void>
}
