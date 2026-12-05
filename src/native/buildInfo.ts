export interface BuildInfo {
  readonly commit: string
  readonly fromMain: boolean
}

/** Replaced at build time in `vite.config.ts` for `mode === 'iphone'` only. */
declare const __IPHONE_BUILD__: BuildInfo | undefined

/** The commit this iPhone build came from, and whether it was built from `main`. */
export function currentBuild(): BuildInfo {
  return typeof __IPHONE_BUILD__ === 'undefined' ? { commit: '', fromMain: false } : __IPHONE_BUILD__
}
