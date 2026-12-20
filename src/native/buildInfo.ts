export interface BuildInfo {
  readonly commit: string
  readonly fromMain: boolean
}

/** Replaced at build time in `vite.config.ts` for `mode === 'iphone'` only. */
declare const IPHONE_BUILD_INFO: BuildInfo | undefined

/** The commit this iPhone build came from, and whether it was built from `main`. */
export function currentBuild(): BuildInfo {
  return typeof IPHONE_BUILD_INFO === 'undefined' ? { commit: '', fromMain: false } : IPHONE_BUILD_INFO
}
