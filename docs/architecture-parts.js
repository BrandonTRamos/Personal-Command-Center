// The parts and connections drawn by docs/architecture.html, which loads this file as an ordinary script (no imports or exports).
// Change it, and docs/architecture.svg, when a function, table, schedule or outside service is added, renamed, removed or changed.
// Grid: columns 0-5, rows 0-5, top to bottom: the app and agents · sign-in and the agents' door · data · background
// functions · timers and outside services · Apple push. `span` makes a node wider (AppSync is the bar every data call goes through).

// oxlint-disable-next-line no-unused-vars -- docs/architecture.html uses it
const GROUPS = {
  frontend: { label: 'App & hosting', color: '--g-frontend' },
  api: { label: 'Auth & API', color: '--g-api' },
  storage: { label: 'Storage', color: '--g-storage' },
  compute: { label: 'Lambda & scheduling', color: '--g-compute' },
  outside: { label: 'Outside services', color: '--g-outside' },
}

// oxlint-disable-next-line no-unused-vars -- docs/architecture.html uses it
const COMPONENTS = [
  {
    id: 'agents', name: 'External agents', sub: 'Grokbot and others', group: 'outside', col: 0, row: 0,
    desc: 'AI agents that run outside AWS on their own schedules. They read and write Command Center only through the MCP endpoint, each with its own key.',
    files: ['docs/connect-grokbot.txt'],
  },
  {
    id: 'cognito', name: 'Cognito', sub: 'one user · sign-in', group: 'api', col: 1, row: 1,
    desc: 'The user pool behind sign-in, with required authenticator-app MFA and admin-only account creation. Its tokens authorise the app\'s calls to AppSync and last 24 hours, so most launches skip a token refresh.',
    files: ['amplify/auth/resource.ts', 'amplify/backend.ts', 'src/SignInScreen.tsx'],
  },
  {
    id: 'pwa', name: 'App (PWA)', sub: 'React · offline · push', group: 'frontend', col: 2, row: 0, span: 2,
    desc: 'The Vite + React + TypeScript app on phone and desktop, installed to the home screen. The service worker precaches the app, shows the update banner, receives push notifications and sets the icon badge. Briefing pages, plus the last-known tasks, brief and events, are cached for instant launch and offline reading.',
    files: ['src/App.tsx', 'src/AppLayout.tsx', 'src/lib/usePanels.ts', 'src/desktop/', 'public/push-sw.js', 'vite.config.ts'],
  },
  {
    id: 'hosting', name: 'Amplify Hosting', sub: 'CloudFront · CI/CD', group: 'frontend', col: 4, row: 0,
    desc: 'Builds and serves the app. Every push to main runs amplify.yml: npm ci, npm test (a failure stops the deploy), the backend deploy, then the app build.',
    files: ['amplify.yml'],
  },
  {
    id: 'github', name: 'GitHub', sub: 'push to main deploys', group: 'outside', col: 5, row: 0,
    desc: 'The code, in a public repo. Amplify watches main through the Amplify GitHub App, so a push to main starts a deploy. Pull requests also start the checks, and with pushes to main the iPhone app\'s workflows, in GitHub Actions.',
    files: ['CHANGELOG.md'],
  },
  {
    id: 'iphone', name: 'iPhone app', sub: 'Capacitor · same screens', group: 'frontend', col: 2, row: 1,
    desc: 'The same web code as the App, built without the service worker, the home-screen install pieces and the Refresh banner, and bundled inside a native shell (Capacitor) named Command. Its page carries the live site\'s content security policy itself, since hosting\'s headers don\'t reach bundled files. It talks to the same Cognito and AppSync as the App, keeps Cognito tokens in the iPhone keychain (TokenItem.swift / TokensPlugin.swift / iphoneSession.ts), checks confirmed main releases natively to show a TestFlight update banner (UpdatesPlugin.swift / BuildBanner.tsx), and reaches native code only through the native bridge (src/native/, started via main.tsx → iphoneStart.ts) over our own Swift plugins. Notifications register as an Apple PushDevice row, route cold and live taps to their screens (notificationTaps.ts), clear the icon badge on open/return, track address rotation and clean up completely on sign-out.',
    files: ['capacitor.config.json', 'ios/App/', 'vite.config.ts', 'scripts/iphone/page.ts', 'src/native/', 'src/components/BuildBanner.tsx'],
  },
  {
    id: 'actions', name: 'GitHub Actions', sub: 'checks · iPhone builds', group: 'outside', col: 3, row: 1,
    desc: 'Checks every pull request on Linux (ci.yml runs npm run check, the same command as on a computer: Prettier formatting, index size, reference doc line length, files named in the docs, a changelog line for any change beyond notes, color tokens instead of fixed colors, only the shared text sizes and weights, which folders may import which, no circular imports, Oxlint correctness (accessibility included), suspicious and performance checks with warnings treated as failures, the tests, type checks for the app and the backend, and the functions\' Node.js version; beside it, npm run check:browser opens every page and the briefing sandbox in Chromium on demo data), with no secrets and no AWS access; main only takes a pull request that passed. Coordinates iPhone builds on GitHub Macs or, after enrollment, Xcode Cloud. During confirmed quota exhaustion GitHub takes over until renewal. Every pull request builds its web code, and one that changes what the app is compiled from compiles it unsigned, with no secrets. On main, GitHub compares the iPhone app with the last upload before starting a signed release. A daily check requests renewal after 45 days without a successful main build. Manual releases bypass it. Main releases confirm internal availability before the iPhone app sees a successful run. A build of main first waits until the live site\'s deployed-commit.txt shows this commit is deployed, then reads production\'s configuration back out of the live app\'s scripts.',
    files: ['.github/workflows/ci.yml', '.github/actions/packages/action.yml', 'scripts/check.ts', 'scripts/check-browser.ts', 'scripts/check-docs.ts', 'scripts/check-colors.ts', 'scripts/check-text.ts', '.oxlintrc.json', '.github/workflows/iphone.yml', '.github/workflows/iphone-push.yml', '.github/workflows/iphone-release.yml', '.github/workflows/iphone-web.yml', 'scripts/iphone/', 'ios/App/ci_scripts/'],
  },
  {
    id: 'testflight', name: 'TestFlight', sub: 'Apple · delivers builds', group: 'outside', col: 1, row: 0,
    desc: 'Apple\'s beta delivery. Each signed build goes to an internal group with only Brandon in it, and installs on his iPhone without App Review. A build lasts 90 days.',
    files: ['scripts/iphone/release.sh', 'scripts/iphone/setup.sh'],
  },
  {
    id: 'mcp', name: 'MCP endpoint', sub: 'Lambda · Function URL', group: 'compute', col: 0, row: 1,
    desc: 'The agents\' door in: a public Function URL speaking MCP over HTTP. Checks key expiry, tool permissions and an atomic per-key quota before data access. Limits: 60 requests/key/minute, 512 KiB, 10 messages/batch, 2 tools at once per request, 5 Lambda requests at once.',
    files: ['amplify/functions/mcp/server.ts', 'amplify/functions/mcp/handler.ts'],
  },
  {
    id: 'appsync', name: 'AppSync data API', sub: 'GraphQL · live subscriptions · user pool + IAM auth', group: 'api', col: 1, row: 2, span: 4,
    desc: 'Every read and write of app data goes through here: from the app (signed in with Cognito, with live updates over subscriptions) and from the Lambda functions (IAM). Defined by the data schema.',
    files: ['amplify/data/resource.ts', 'src/lib/backend.ts'],
  },
  {
    id: 'dynamodb', name: 'DynamoDB', sub: 'tables · Task stream', group: 'storage', col: 5, row: 2,
    desc: 'One table per model: Task, Summary (brief items), Decision (agent questions), Note, NoteFollowUp (questions about research findings), Order, HomeFact (Home profile facts), Vendor (companies hired for home upkeep), NetWorthAccount and NetWorthBalance (the Net worth page\'s Accounts and their dated Balances), FidelityLink (which Account each Fidelity account number goes to), NetWorthHoldings (an Account\'s Holdings on a day a Fidelity file was uploaded, indexed by Account), NetWorthSettings (single row "default" holding the shared Net worth history start date), Event, CalendarSync, Briefing, BriefingBody, PushDevice, NotificationSettings, NotificationLog, Ec2Instance, AmplifyApp, AwsCost. Task also stores home-maintenance occurrences linked by a stable root ID, with permanent completion history. The Task table streams its changes to task-repeat.',
    files: ['amplify/data/resource.ts'],
  },
  {
    id: 'agentKeysFn', name: 'agent-keys', sub: 'Lambda', group: 'compute', col: 1, row: 3,
    desc: 'Makes, lists, revokes and deletes revoked agent keys for Settings > Agent keys, behind the createAgentKey / listAgentKeys / revokeAgentKey / deleteRevokedAgentKeys operations. A new key is returned once; only its SHA-256 hash is stored.',
    files: ['amplify/functions/agent-keys/handler.ts', 'amplify/functions/agent-keys/keys.ts'],
  },
  {
    id: 'cleanup', name: 'cleanup', sub: 'Lambda · daily', group: 'compute', col: 2, row: 3,
    desc: 'Daily housekeeping: deletes brief items and questions older than 90 days, briefings older than 3 days, notification records older than 14 days and ordinary completed repeat occurrences older than 90 days. Maintenance history is retained. Runs first the safety net for repeating tasks: a completion whose next occurrence task-repeat never made (its stream retries ran out) gets it.',
    files: ['amplify/functions/cleanup/handler.ts', 'amplify/functions/cleanup/resource.ts', 'amplify/functions/task-repeat/repair.ts'],
  },
  {
    id: 'calendarSync', name: 'calendar-sync', sub: 'Lambda · every 10 min', group: 'compute', col: 3, row: 3,
    desc: 'Every 10 minutes, or when Sync now is pressed (one run at a time), copies events from the Google account\'s calendars and from the work Outlook calendar\'s published feed into the Event table, and records each source\'s sync time or error in CalendarSync. One source failing leaves the other\'s events alone. After an hour of failures it posts one brief item.',
    files: ['amplify/functions/calendar-sync/google.ts', 'amplify/functions/calendar-sync/outlook.ts', 'amplify/functions/calendar-sync/handler.ts'],
  },
  {
    id: 'notify', name: 'notify', sub: 'Lambda · every 5 min', group: 'compute', col: 4, row: 3,
    desc: 'Decides what to push right now (morning brief, event reminders, task reminders, waiting-task follow-ups, new briefings, agents\' order updates, research, House bookings, failed Amplify builds; it reads Vendor names for bookings and AmplifyApp rows for builds), then hands it to delivery (deliver.ts), which sends it to every subscribed device with its own badge count through a sender for each kind of device (webPush.ts for browsers, appleSender.ts straight to Apple APNs for the iPhone app), logs it only once at least one device got it so nothing goes twice and a failed send is tried again next run, and forgets a device whose address the push service says is gone. Unset or placeholder Apple secrets skip iPhone-app devices only (logged once per run). If the NotificationSettings row can\'t be read it sends nothing that run (no guessing with the defaults) and tries again on the next.',
    files: ['amplify/functions/notify/plan.ts', 'amplify/functions/notify/deliver.ts', 'amplify/functions/notify/webPush.ts', 'amplify/functions/notify/appleSender.ts', 'amplify/functions/notify/apple.ts', 'amplify/functions/notify/appleHttp.ts', 'amplify/functions/notify/handler.ts'],
  },
  {
    id: 'decision', name: 'decision', sub: 'Lambda · responses', group: 'compute', col: 5, row: 4,
    desc: 'Checks the signed-in identity from AppSync and records a choice, dismissal or snooze with one conditional update on the Decision table. Returns the saved outcome even if another device won the race. The same identity check protects a strongly consistent read after an uncertain save.',
    files: ['amplify/functions/decision/handler.ts', 'amplify/functions/decision/resource.ts', 'amplify/backend.ts'],
  },
  {
    id: 'taskRepeat', name: 'task-repeat', sub: 'Lambda · on task edits', group: 'compute', col: 5, row: 3,
    desc: 'Runs on the Task table\'s stream. When a repeating task is completed it creates the next occurrence (and removes it again if the task is unchecked), whichever device or agent made the change. Maintenance uses deterministic successors and projects root archive state; concurrent completion and Undo use conditional writes.',
    files: ['amplify/functions/task-repeat/decide.ts', 'amplify/functions/task-repeat/series.ts', 'amplify/functions/task-repeat/handler.ts'],
  },
  {
    id: 'keysTable', name: 'Agent keys table', sub: 'DynamoDB · hashes only', group: 'storage', col: 0, row: 3,
    desc: 'SHA-256 hashes of agent keys, with names, allowed tools, expiry, last use and atomic quota counters. Outside the data schema; only MCP and agent-keys access it.',
    files: ['amplify/backend.ts'],
  },
  {
    id: 'scheduler', name: 'Scheduler', sub: 'EventBridge · timers', group: 'compute', col: 1, row: 4,
    desc: 'Starts the scheduled functions: calendar-sync every 10 minutes, notify every 5 minutes, cleanup daily, aws-monitor daily at 6 AM New York time (no arrow drawn for that one; it would cross the whole diagram).',
    files: ['amplify/functions/*/resource.ts (schedule)'],
  },
  {
    id: 'google', name: 'Google Calendar', sub: 'read-only · OAuth', group: 'outside', col: 3, row: 4,
    desc: 'The source of calendar events. Read with a refresh token stored as an Amplify secret; nothing is ever written back.',
    files: ['docs/connect-google-calendar.txt', 'scripts/google-auth.mjs'],
  },
  {
    id: 'outlook', name: 'Outlook calendar', sub: 'work · published .ics', group: 'outside', col: 2, row: 4,
    desc: 'The work (Microsoft 365) calendar, shared as a published .ics link. The link is the Amplify secret OUTLOOK_ICS_URL; whoever has it can read the calendar, so it never goes in code or logs. Its events show as Work.',
    files: ['docs/connect-outlook-calendar.txt', 'amplify/functions/calendar-sync/outlook.ts'],
  },
  {
    id: 'webpush', name: 'Web Push', sub: 'Apple / Google push', group: 'outside', col: 4, row: 4,
    desc: 'The browser vendors\' push services that carry notifications to devices, even with the app closed. Messages are signed with the VAPID key.',
    files: ['docs/push-notifications.txt', 'src/lib/push.ts'],
  },
  {
    id: 'testPush', name: 'Test push script', sub: 'by hand · Brandon\'s computer', group: 'outside', col: 3, row: 5,
    desc: 'scripts/iphone/send-test-push.ts, run by Brandon for optional troubleshooting: asks for a phone\'s Apple push address, the push key\'s file and IDs, sends one notification straight to Apple\'s push service and says what Apple answered in plain words. Saves and prints no key, token or address.',
    files: ['scripts/iphone/send-test-push.ts', 'amplify/functions/notify/apple.ts', 'amplify/functions/notify/appleHttp.ts'],
  },
  {
    id: 'apns', name: 'Apple push', sub: 'APNs · to the iPhone app', group: 'outside', col: 5, row: 5,
    desc: 'Apple\'s push service, which carries notifications straight from the notify function to the iPhone app, even with the app closed: one HTTP/2 request per notification, shown a cached ES256 provider token signed with the push key (.p8) from Amplify Secrets (APPLE_PUSH_KEY, APPLE_PUSH_KEY_ID, APPLE_PUSH_TEAM_ID). TestFlight builds use the production service.',
    files: ['amplify/functions/notify/appleSender.ts', 'amplify/functions/notify/apple.ts', 'amplify/functions/notify/appleHttp.ts', 'docs/push-notifications.txt', 'ios/App/App/Push.swift'],
  },
  {
    id: 'awsMonitor', name: 'aws-monitor', sub: 'Lambda · AWS page', group: 'compute', col: 4, row: 1,
    desc: 'Behind the AWS page. Checks every region\'s EC2 instances and their status checks when the app calls checkAws (on open and every 30 s while the page shows, every 5 s while one is changing), checks every region\'s Amplify apps and their recent deploys in the same pass, starts, stops or reboots a tagged instance when the app calls controlEc2, refreshes one instance or one app when EventBridge reports an EC2 state change or an Amplify deploy status change, and once a day (6 AM New York time) sweeps both and fetches daily costs by service and project (the project cost allocation tag, in the same query) and the month\'s forecast from Cost Explorer. Writes Ec2Instance and AmplifyApp rows and the AwsCost row through AppSync so open pages update live.',
    files: ['amplify/functions/aws-monitor/handler.ts', 'amplify/functions/aws-monitor/ec2.ts', 'amplify/functions/aws-monitor/amplify.ts', 'amplify/functions/aws-monitor/costs.ts'],
  },
  {
    id: 'awsApis', name: 'AWS account APIs', sub: 'EC2 · Amplify · costs', group: 'outside', col: 5, row: 1,
    desc: 'The account\'s own AWS APIs: EC2 Describe calls and Amplify list calls (apps, branches, deploys; read-only) in every enabled region, and Cost Explorer (us-east-1, $0.01 per request). The function\'s role reads everything, and can start, stop and reboot only instances tagged command-center:control = true (no terminate). EC2 state changes and Amplify deploy status changes in us-east-1 arrive as EventBridge events (free).',
    files: ['amplify/backend.ts'],
  },
]

// from>to. `via` routes an edge around the diagram and `labelAt` moves its label off short edges (diagram coordinates).
// oxlint-disable-next-line no-unused-vars -- docs/architecture.html uses it
const EDGES = [
  { from: 'agents', to: 'mcp', label: 'MCP over HTTPS + key' },
  { from: 'mcp', to: 'keysTable', label: 'check key' },
  { from: 'mcp', to: 'appsync', label: 'data API (IAM)' },
  { from: 'pwa', to: 'cognito', label: 'sign in' },
  { from: 'cognito', to: 'appsync', label: 'tokens' },
  { from: 'pwa', to: 'appsync', label: 'queries · writes · live updates', labelAt: [615, 248] },
  { from: 'github', to: 'hosting', label: 'push to main', labelAt: [1015, 104] },
  { from: 'hosting', to: 'pwa', label: 'serves app', labelAt: [815, 104] },
  { from: 'appsync', to: 'dynamodb', label: 'read / write', labelAt: [1015, 260] },
  { from: 'appsync', to: 'agentKeysFn', label: 'key operations' },
  { from: 'agentKeysFn', to: 'keysTable', label: 'store hashes', labelAt: [215, 384] },
  { from: 'appsync', to: 'decision', label: 'reply / check', via: [[1015, 357], [1015, 512], [1070, 512]], labelAt: [1015, 512] },
  { from: 'decision', to: 'dynamodb', label: 'write / read', via: [[1207, 518], [1207, 312]], labelAt: [1150, 512] },
  { from: 'dynamodb', to: 'taskRepeat', label: 'Task stream', labelAt: [1155, 377] },
  { from: 'taskRepeat', to: 'appsync', label: 'next occurrence', labelAt: [1040, 377] },
  { from: 'scheduler', to: 'cleanup', label: 'daily' },
  { from: 'scheduler', to: 'calendarSync', label: 'every 10 min' },
  { from: 'scheduler', to: 'notify', label: 'every 5 min' },
  { from: 'calendarSync', to: 'google', label: 'read events' },
  { from: 'calendarSync', to: 'outlook', label: 'read .ics' },
  { from: 'appsync', to: 'calendarSync', label: 'Sync now', labelAt: [818, 381] },
  { from: 'calendarSync', to: 'appsync', label: 'events · sync status' },
  { from: 'notify', to: 'appsync', label: 'read · log sends' },
  { from: 'cleanup', to: 'appsync', label: 'delete old rows' },
  { from: 'notify', to: 'webpush', label: 'send (VAPID)' },
  { from: 'notify', to: 'apns', label: 'send (APNs)' },
  { from: 'appsync', to: 'awsMonitor', label: 'live check', labelAt: [870, 262] },
  { from: 'awsMonitor', to: 'appsync', label: 'instances · apps · costs', labelAt: [858, 234] },
  { from: 'awsMonitor', to: 'awsApis', label: 'describe · start/stop · costs', labelAt: [1015, 127] },
  { from: 'awsApis', to: 'awsMonitor', label: 'EC2 · deploy events', labelAt: [1125, 226] },
  { from: 'webpush', to: 'pwa', label: 'deliver to device', via: [[1215, 572], [1215, 8], [740, 8]] },
  { from: 'github', to: 'actions', label: 'pull requests · main', via: [[1080, 84], [1080, 132], [760, 132]], labelAt: [985, 132] },
  { from: 'actions', to: 'hosting', label: 'deployed commit', via: [[800, 150], [800, 118], [860, 118]], labelAt: [800, 122] },
  { from: 'actions', to: 'testflight', label: 'signed build', via: [[680, 150], [680, 118], [300, 118]], labelAt: [540, 118] },
  { from: 'testflight', to: 'iphone', label: 'installs', labelAt: [400, 140] },
  { from: 'iphone', to: 'actions', label: 'release', labelAt: [615, 225] },
  { from: 'iphone', to: 'cognito', label: 'sign in', labelAt: [415, 197] },
  { from: 'iphone', to: 'appsync', label: 'same data API', labelAt: [465, 246] },
  { from: 'testPush', to: 'apns', label: 'one test push (HTTP/2)' },
]
