# Security hardening

Implement the six security-review recommendations approved in this conversation, on a new branch and deliver a PR. Preserve the task/calendar/briefing layouts and interactive briefing scripts. No production deployment in this task.

## Approach

Harden the existing Amplify/Cognito/Lambda/PWA boundaries. Replacing auth or serving briefings from a new service would add migration risk without being necessary for these fixes. The user approved implementation after reviewing the expected login, logout and agent-key behavior changes; implementation details below are engineering choices.

- Put the briefing CSP ahead of all untrusted HTML; preserve inline interactivity, styles and external images. Keep the opaque-origin iframe sandbox.
- Add host CSP, anti-framing, HSTS, nosniff and referrer restrictions while allowing Amplify HTTP/WebSocket connections and the existing PWA. The host CSP must permit inline scripts because srcdoc inherits it; the briefing's stricter policy restricts its network access.
- Require Cognito TOTP MFA and provide explicit sign-out. Signing out clears cached briefing content and disables local push; auth-loss cleanup also prevents old content from being reused. Do not treat ordinary network loss as logout.
- Limit MCP body size (512 KiB), batches (10), concurrent tools (2), and requests per key (60/minute). Enforce limits across Lambda instances with atomic DynamoDB updates. Keep reserved Lambda concurrency as an additional cap. Deny before tool work; fail closed on storage errors.
- New keys expire in 90 days and carry explicit allowed tool names. Existing keys get a documented 30-day rotation window from their first authenticated use after rollout. Existing keys retain current tool permissions during that window. Settings exposes expiration and tool permissions. Use consistent reads for revocation.
- Refresh vulnerable build dependencies selectively, preserve npm 10 lockfile compatibility, verify changes and document any upstream findings that cannot safely be fixed.

## Verification

Regression coverage: malformed briefing markup and early scripts, oversized/parallel MCP batches, missing/expired/revoked/scoped credentials, atomic rate-limit conditions, and logout cache/push cleanup including failures and in-flight requests. Full tests, lint, build, and local browser checks. Independently review the branch before opening the PR.
