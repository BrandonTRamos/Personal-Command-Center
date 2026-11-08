# Personal-Command-Center
Personal Command Center Webapp

- [Grok Bot MCP setup, troubleshooting, and key rotation](docs/connect-grokbot.md)

House tracks the 27-item home-maintenance checklist: one-time import, due dates, recurring schedules, completion history, and archive/restore. Scheduled jobs also appear in Today and Tasks.

For local UI work, `VITE_DEMO=1 npm run dev` uses in-memory demo data even when backend outputs exist. The switch applies only to the development server. Open House and import the checklist to try it.

With that demo server running, `node scripts/maintenance-browser-check.mjs` checks the phone/desktop maintenance workflow. It requires Playwright Chromium (`npx playwright install chromium`).
