# 08: The shared rules are checked on every pull request

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** The rest of the spec's "Testing Decisions": the new browser check joins the required ones, and the finished screens are compared with their mockups.

**Blocked by:** 04, 05, 06, 07

**Status:** done

- [x] The new check covers everything the spec lists for it and passes on all pages as finished.
- [x] It has passed 10 times in a row on GitHub, then runs on every pull request. If it takes much over a minute, only Light on the phone does.
- [x] Each drawn screen has been compared with its mockup at the same width, in demo mode on the checks' fixed day, and also in WebKit, with Reduce Motion, and by keyboard inside the brief.

## Notes

- The check is in `scripts/check-browser.ts` as `shared-look`, so `Checks` runs it once this is merged. All of it runs, on the phone and desktop in Light and Dark: it takes about 10 seconds on four cores.
- The check gained one rule: with larger text, no letter may be cut off. It found task details, Up next and note titles, all fixed.
- Differences from the mockups that stay, all from the spec's text or an earlier ticket: folded brief items keep their icon, task rows keep the agent's note and name, More's AWS row says what's deploying, Net worth shows the monthly reminder, and desktop rows keep their buttons. Filter chips are 6px apart, not 8px, so all of Briefings' fit.
- `briefings-notes.mjs` now expects four whole editions on the phone's first screen, not five: the shared text sizes and header take more room.

## Comments

- 2026-12-22: Done in #145. The 10 passes in a row on GitHub, and one on each of ten machines: https://github.com/BrandonTRamos/Personal-Command-Center/actions/runs/51180942416
