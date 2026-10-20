# Command Center

Personal PWA for Brandon (single user): a daily brief, Google Calendar view, and tasks.

## Stack
- Vite + React + TypeScript, with `vite-plugin-pwa` for the service worker and manifest
- AWS Amplify Gen 2 for hosting and backend (`/amplify`)
- Auth: Cognito via `defineAuth`, single user
- Data: `defineData` (AppSync + DynamoDB)
  - `Task`: title, due, done, source (e.g. "Inbox agent")
  - `Summary`: date, source, text (agent-written brief items)

## Deploy
1. `npm create vite@latest` (React + TS)
2. `npm create amplify@latest` in the app folder
3. Define auth and data in `/amplify`
4. `npx ampx sandbox` for local dev against a personal cloud backend
5. Push to GitHub, connect the repo and `main` branch in the Amplify console
6. Hosting config:
   - Rewrite `/<*>` → `/index.html` (200)
   - `Cache-Control: no-cache` on `sw.js` and `index.html`
7. Optional custom domain
8. Install to phone home screen

Every push to `main` redeploys.

## Screens
Mobile-first (390px wide). Bottom tab bar pinned on every screen: **Today, Calendar, Tasks**. Content scrolls above it.

**Today**
- Date and greeting ("Good afternoon, Brandon")
- Dark brief card: read-only bullet list from agent summaries, header "Your brief · N things need you"
- Today's events as compact cards, with a link to Calendar
- Task checklist, with an "Upcoming" link to Tasks and a + button

**Calendar**
- Title, "Synced with Google Calendar" status, + new event button
- Month label with previous/next week buttons
- 7-day strip: tap to select a day, dot on days with events
- Event cards: color bar per Google calendar (Work, Family, Personal), time · location, calendar tag
- Empty state for open days; "Open in Google Calendar" link

**Tasks**
- Title with "N open · N overdue"
- Upcoming / Completed segmented toggle
- Groups: Overdue, Today, Tomorrow, This week, Later
- Rows: checkbox, title, due date (red if overdue), source tag for agent-created tasks

**Visual style**
- Font: Manrope
- Background #F6F6F4, text #1A1A18, secondary text #5E5E58
- Cards white, 1px #E4E4DF border, 16px radius
- Brief card #1C1C1A; accent #F07A3E (decorative only, not for text)
- Touch targets at least 44px

## Not in v1
- MCP endpoint for external agents. The agents run elsewhere, never in AWS. Plan: a Lambda added with custom CDK in `amplify/backend.ts`, stateless Streamable HTTP, tools `add_summary`, `add_task`, `get_today`, per-agent API keys stored hashed.
- Google Calendar OAuth (read events)
- Web push notifications
- Action buttons on the brief (read-only for now)

## Working preferences
- Keep answers short and direct
- When troubleshooting, one command at a time
