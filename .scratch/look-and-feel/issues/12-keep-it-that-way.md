# 12: Keep it that way

Spec: [spec.md](../spec.md), sections Colour; Text, corners and spacing; Order of work, data and cost.

Build to: [shared rules](../mockup-shared-rules.html). The spec's "How to use them" says how, and its text wins where they differ.

**What to build:** The shared rules hold after this work ends. A pull request that adds an eighth text size, a green selection or a title at a new height fails before it merges.

**Blocked by:** 01, 03, 04, 08, 09, 10 and 11 (which include 02, 05, 06 and 07)

**Status:** ready-for-agent

- [ ] The browser check covers all ten phone pages and nine desktop pages, in Light and Dark, for every rule in the spec's Testing Decisions, with no page left out.
- [ ] It takes about a minute. If it can't, Light on the phone runs on every pull request and the rest by hand.
- [ ] It joins the browser checks on every pull request after passing 10 times in a row on GitHub.
- [ ] A failure names the page, the rule and what it found.
- [ ] Colour, size and corner tokens nothing uses are gone, with the old switch, pill, tile, Up next card and Back row styles.
- [ ] A short reference on the look (each colour's job, the sizes, the header and the switch) is in the reference docs and listed in the index, within its size limits. Older rules it replaces are removed.
- [ ] The app looks the same before and after this ticket.
- [ ] The spec is marked done.
