# 04: Remove the Briefings "Other" tab

**Spec:** `.scratch/trim-codebase/spec.md` (Pass 2).

**What to build:** Briefings stops carrying a tab for briefings without a category. Every briefing now has one: publishing requires News, Film, Social or Personal, and briefings are kept three days, so nothing can produce a briefing the tab would hold. Brandon sees no difference, because the tab only ever appeared while such a briefing existed.

Start with the check: read production's briefings and count those with no category or one that isn't in the known list. Only a count of zero lets the removal go ahead. Any other count closes this ticket with the tab kept and the count recorded.

The tab goes from the phone's category pills and the desktop's category switch, along with the logic that goes back to All, and forgets the choice, when the tab disappears.

One thing is given up and must be said in the pull request: today, if a category were later removed from the known list, briefings still carrying it would show under Other. After this ticket they would show under All on the phone and in Latest on desktop, but under no category.

**Infrastructure:** none.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] The production count of briefings without a known category is recorded on this ticket as a number, with nothing else from the data
- [ ] If the count is not zero, the ticket is closed with the tab kept and the reason written under Comments
- [x] The phone's pills are All, News, Film, Social and Personal, and the desktop's switch is News, Film, Social and Personal, in every case
- [x] Picking a category, the unread dots and the hero behave as before; the existing tests for them pass, with only the cases about Other removed
- [ ] The built Web app and iPhone app differ from builds from `main` only in the Briefings category code; the backend comparison shows no difference. The pull request lists the differences
- [x] The Web app in demo mode shows Briefings unchanged at phone and desktop widths in both themes
- [x] The agent instructions and the architecture page no longer describe the tab
- [x] The changelog has a Behind the scenes line in plain words
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

- 2026-12-08: Done on the trim-codebase integration branch (PR to follow). Production count of briefings with no category or one outside the known list: 0 (of every stored briefing), so the tab was removed. The "count not zero" box doesn't apply. The build box is left unticked on purpose: the Web and iPhone builds differ only in the Briefings category code (plus the iPhone build's recorded commit), but the backend comparison is not empty. The `mcp` and `notify` functions bundle `src/lib/briefings.ts`, so their code hashes changed: `notify`'s bundled code is byte for byte the same and only its source map (which embeds that file) differs; `mcp`'s code differs only by the removed constant (one `var` merged). No other template difference. Listed in the pull request. One `npm test` run under heavy machine load failed two timing-only tests in files this ticket doesn't touch (`briefingPreview` 350 KB speed check, `runtime.test.ts`); both pass alone and on a re-run.
