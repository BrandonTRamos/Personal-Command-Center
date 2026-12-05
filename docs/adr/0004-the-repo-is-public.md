# The repo is public

The iPhone app is built on GitHub's cloud Macs, because Brandon has no Mac, and those are free only for a public repo. So this repo is made public, after an audit of its whole history, even though the app holds his finances, his house's upkeep and controls for his AWS account. A private repo would have cost a few dollars a month at the pace of late 2026 and $50 to $70 at the pace of the month before; Brandon chose free builds and the discipline that goes with them.

Being public can't be taken back: anything published may have been copied.

## Considered Options

- **Stay private and pay for build minutes**, with fewer builds and a monthly spending limit. Rejected by Brandon: a standing cost, and one that grows with how much he ships.
- **A new public repo from today's files, with no history.** Rejected: Amplify would have to be reconnected and the pull requests would stay behind in the private repo, to hide identifiers that give no access by themselves.
- **Making it public on a quick pattern search alone.** Rejected: the search found no secrets, but it doesn't read screenshots or commit messages, and the step can't be undone.
- **A shell that loads the live site**, so that builds are rare and a private repo costs almost nothing. Rejected with ADR 0005: the web code is bundled.

## Consequences

- **The audit comes first** and Brandon makes the repo public himself, after reading what it found. The history is rewritten only if the audit finds a real secret.
- **Accepted as public**: the AWS account number, the production app's address and ID, the agents' MCP address, Brandon's name and email in commits, the house upkeep list and the link to the spreadsheet it came from. None of them gives access. The MCP address was already reachable by anyone; its keys, limits and expiry are what protect it, and they are now readable by anyone too.
- **Never committed, from now on**: secrets of any kind, anything that identifies the Apple account, a signing file, the Outlook calendar link, a real Fidelity file or account number, a real Balance, and screenshots of the live app. Demo data and made-up files stay the only examples.
- **Agents' notes are public too.** `AGENTS.md`, `.scratch/`, `docs/` and the changelog are read by anyone, so they say nothing that wouldn't be said in public.
- **Outsiders can open pull requests and issues.** Their code must never reach a signing secret, an Amplify build or a deploy: signed builds don't run on pull requests, and the repo's settings are tightened as part of going public.
- **If free builds end**, or the exposure proves a mistake, the repo can be made private again and builds paid for. What was public stays known.
