# 08: The shared rules are checked on every pull request

Spec: [spec.md](../spec.md), with mockups beside it.

**What to build:** The rest of the spec's "Testing Decisions": the new browser check joins the required ones, and the finished screens are compared with their mockups.

**Blocked by:** 04, 05, 06, 07

**Status:** ready-for-agent

- [ ] The new check covers everything the spec lists for it and passes on all pages as finished.
- [ ] It has passed 10 times in a row on GitHub, then runs on every pull request. If it takes much over a minute, only Light on the phone does.
- [ ] Each drawn screen has been compared with its mockup at the same width, in demo mode on the checks' fixed day, and also in WebKit, with Reduce Motion, and by keyboard inside the brief.
