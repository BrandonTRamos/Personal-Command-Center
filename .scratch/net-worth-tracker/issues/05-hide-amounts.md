# 05: Hide amounts

**Spec:** `.scratch/net-worth-tracker/spec.md`. Terms in capitals are defined in `GLOSSARY.md`.

**What to build:** A button in the page's header hides every dollar figure, so Brandon can open the page on a shared screen. One tap swaps the Net worth figure, the change line's amount, the Assets and Debts totals, every subtotal and Balance, the chart's scale and its readout, and the amounts in an Account's history for dots. The choice is remembered on that device, and the page opens showing amounts unless they were last hidden.

**Blocked by:** 02

**Status:** done

- [x] With amounts hidden, no dollar figure is visible anywhere on the page or in an Account's sheet history, including the chart's scale labels and its readout
- [x] The chart's line, the Kind bar and its percentages, names, dates and Out of date marks stay visible
- [x] The box for typing a new Balance still shows what is typed
- [x] The choice is remembered on the device across reloads, and the page still works when the browser won't store it
- [x] The button's label says what a tap will do (Hide amounts or Show amounts) and its state is announced to screen readers
- [x] `AGENTS.md`, `docs/architecture.html` and `CHANGELOG.md` are updated as the Working preferences in `AGENTS.md` require
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass, and the change has been looked at in demo mode at phone and desktop widths in both themes

## Comments

- 2026-11-26: Built in PR #66 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/66).
