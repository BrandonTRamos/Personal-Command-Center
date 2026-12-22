# 09: Split the changelog and architecture diagram

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** A changelog line or a diagram entry can be added without loading old months or the diagram's drawing code. Both read and look the same to Brandon.

**Blocked by:** 02 (Smaller searches and code graph)

**Status:** done

- [x] The changelog keeps its introduction, the current month and the previous month. Older months are in one file each under the docs folder, linked from the bottom
- [x] October 2026 is moved now. November moves when the first January entry is added, and the changelog rule in `AGENTS.md` says who moves a month and when
- [x] A throwaway script shows that the main file and the archive together hold every original entry word for word
- [x] The `ripgrep` and Graphify ignore files cover the archive
- [x] The diagram's components, connections and features are in plain script files beside the page, with features apart from the other two
- [x] The page opens straight from disk with no server. The counts of parts, connections and features match the old page, and several features light up the same path
- [x] The note at the top of the page, and `AGENTS.md`, say where the content is now
- [x] The rule in `AGENTS.md` asks for a feature entry only when a feature is added, removed or uses different connections or main files. A changed function, table, schedule or outside service still updates the diagram and the static picture
- [x] `AGENTS.md` stays within its size limit
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142.
