# 01: One check command

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** One npm script, `check`, runs every check a pull request must pass except the browser checks, side by side, and prints only what failed. The `Checks` job runs the same command, so a local pass means a pass on the pull request.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] `npm run check` covers formatting, documentation limits, lint, the tests, the app type check, the functions' runtimes check and the backend type check
- [x] The backend type check runs after the runtimes check, which writes the files it needs. The rest run side by side, with a limit on how many run at once
- [x] A passing check prints at most one line. A failing one prints its name and output, shortened to a fixed length, with the path of the full log
- [x] Every check runs even when another fails, and the exit code is non-zero if any failed. Shown once with two failures in one run
- [x] Naming one or more checks runs only those, plus any check they depend on
- [x] With missing or out-of-date packages it stops and names the install command. It installs nothing itself
- [x] The `Checks` job keeps its name, lockfile step, Node version and lack of secrets, and its separate check steps are replaced by the command. The full output is in the job's log on GitHub
- [x] A deliberate failure turns `Checks` red on the pull request, is quoted there and is then removed
- [x] `AGENTS.md` names the one command, plus the production build and looking at UI changes, in place of the list, and stays within its size limit
- [x] The readme and the GitHub Actions entry in the architecture diagram are up to date
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142. `Checks` went red on the deliberate breaks in run 51141548536, since removed.
