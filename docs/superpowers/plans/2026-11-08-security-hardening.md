# Security Hardening Implementation Plan

> **For agentic workers:** Follow test-first implementation and verify each deliverable. Independent remediation domains may be dispatched in parallel under the dispatching-parallel-agents skill; integration and review stay with the parent.

**Goal:** Close the reviewed security gaps and open a tested PR.
**Architecture:** Keep Amplify/Cognito, the MCP Function URL and sandboxed srcdoc briefings; harden their boundaries in place.
**Tech Stack:** React/TypeScript, Amplify Gen 2, Cognito, DynamoDB, Vitest, Vite PWA.
**Spec:** `docs/superpowers/specs/2026-11-08-security-hardening-design.md`

## Global constraints

- Preserve ordinary UI and agent workflows; make MFA, logout and key expiry changes explicit.
- npm 10 lockfile; no secrets in source, logs or PRs; no push to main or deployment.
- Limits: 512 KiB request, 10 messages/batch, 2 concurrent tools, 60 requests/key/minute; new keys 90 days, legacy rotation window 30 days from first use.

## Review focus

- Host CSP inherited by srcdoc, including interactive scripts and fragment links.
- Auth expiry vs temporary offline operation; late requests cannot repopulate cleared caches.
- Revocation and quotas under concurrent Lambda requests; failures must not grant access.
- Legacy keys and setup script stay compatible during rotation; malformed security attributes fail closed.
- Cognito existing-user TOTP enrollment and AppSync/WebSocket allowlists.

## Tasks

- [x] Baseline: branch, install with npm 10, run suite.
- [x] Briefing/hosting: regressions first; trusted CSP prefix; compatible headers; browser checks.
- [x] Auth/logout: required TOTP; tested cache/push cleanup; Settings sign-out UI.
- [x] MCP/keys: request bounds and concurrency regressions; distributed quota, expiry/scopes; schema and Settings/CLI integration.
- [x] Dependencies: targeted updates/overrides, fresh audit, npm 10 clean install check.
- [x] Documentation: operations/security notes, architecture, changelog.
- [x] Verify: full suite/lint/build, local browser checks, independent branch review and fixes.
- [ ] Commit, push feature branch, create PR, link PR to this thread.

## Verification evidence

- Baseline: 270 tests; final: 339 tests across 32 files. Lint, frontend build and backend TypeScript checks pass.
- npm 10 clean install passes. Production-only audit: zero findings. Full audit: 52 findings, zero critical (previously 61 / four critical); upstream limitations documented in `docs/security.md`.
- Chromium verifies hostile HTML, fetch/parent isolation, interactive scripts, styles, HTTPS images, anchors and allowed AWS connections. Mobile/desktop Settings scope selection and key creation checked in isolated demo mode.
- Independent review found no remaining blocker after narrowing the Immutable override to major 3, preserving Relay Compiler 13's major 5 dependency.
- No deployment or live AWS mutation. Cognito enrollment, production response headers and actual distributed DynamoDB execution still require rollout verification.
