# 07: Color tokens only

Spec: `.scratch/agent-efficiency/spec.md`

**What to build:** A fixed hex color outside a token definition fails the check command, so Light and Dark stay right. No color on screen changes.

**Blocked by:** 01 (One check command)

**Status:** done

- [x] The check refuses a fixed hex color in a stylesheet or component unless it defines a color token. Icons, the web manifest and the launch screen's inline styles are exempt
- [x] The message names the file, line and fix
- [x] An exception needs a comment with a reason on the same line or the line above
- [x] The rule is a pure module with tests beside it, and runs as part of `npm run check`
- [x] Every existing case (about 53 lines outside the main stylesheet on 2026-12-22, plus the main stylesheet and components) uses a token with the same value in both themes, gets a new named token, or carries a reason
- [x] Computed colors on the screens touched are compared before and after, in Light and Dark, and match
- [x] A deliberate fixed color fails the check, is quoted in the pull request and is then removed
- [x] The changelog has a "Behind the scenes" line, and the testing and deploy reference docs match the change where they mention it

## Comments

- 2026-12-22: Done in PR #142.
