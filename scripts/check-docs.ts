import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { readReferences, referenceErrors } from './ref.ts'
import { catalog, featureErrors, readFeatures } from './code-map.ts'
import { changelogRule, docViolations, missingPaths } from './doc-limits.ts'

/** Git's list of files, one per item whatever is in their names. */
const gitFiles = (...args: string[]): string[] =>
  execFileSync('git', [...args, '-z'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
    .split('\0')
    .filter(Boolean)

const untracked = () => gitFiles('ls-files', '--others', '--exclude-standard')

/** Where this branch left main. On a pull request GitHub checks out its merge into main, so this is main's tip. */
function mergeBase(): string | undefined {
  // A machine's own main is often behind GitHub's.
  for (const main of ['refs/remotes/origin/main', 'refs/heads/main']) {
    try {
      return execFileSync('git', ['merge-base', main, 'HEAD'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim()
    } catch {
      // No such branch here, or a shallow clone without the commit they share.
    }
  }
  return undefined
}

/** Counts work not committed yet. A moved file counts at both its old and its new path. */
function changedFiles(): string[] | undefined {
  const base = mergeBase()
  return base ? [...gitFiles('diff', '--name-only', '--no-renames', base), ...untracked()] : undefined
}

const references = readReferences()
const index = readFileSync('AGENTS.md', 'utf8')
const files = [...gitFiles('ls-files'), ...untracked()].filter((file) => existsSync(file))
const changelog = changelogRule(changedFiles())

const errors = [
  ...docViolations(index, references),
  ...referenceErrors(index, references),
  ...featureErrors(readFeatures(readFileSync(catalog, 'utf8')), files),
  ...missingPaths({ 'AGENTS.md': index, ...references }, files),
  ...changelog.errors,
]
for (const error of errors) console.error(error)
if (changelog.skipped) console.log(changelog.skipped)
if (errors.length) process.exitCode = 1
