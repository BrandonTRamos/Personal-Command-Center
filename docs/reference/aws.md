# AWS page

## Screen

`src/screens/Aws.tsx`, lazy-loaded with its own `src/aws.css`

- Problem card (`Problems` in `src/screens/Aws.tsx`), above everything and absent when nothing is wrong: production deploys whose latest finished run failed (newest failure first), then running instances failing a health check.
  - `awsProblems` in `src/lib/awsProblems.ts` is the only rule for what counts, shared with `awsHubSummary` on More, so the two agree. Change it there, never in a screen.
  - A cancelled deploy fixes nothing, so a failure before it stays listed. A failure also stays while a newer deploy is queued or running, with a line saying so (`next`).
  - `problemText` always gives a time: when the deploy failed; for an instance, the last check, or its row's `updatedAt` ("Last updated") until a check has reached every region.
  - `problemActions` in the same file gives each problem's button wording, whose details it opens and the app's address.
  - See deploy and See instance open the usual sheets, which `AwsScreen` renders (`Details`) so they stay open if the problem clears. Open app shows only when `appUrl` gives an address.
- Apps, EC2 instances and Costs are separate Radar cards with independent native disclosures, open each time the dashboard opens; tap a heading to toggle it.
  - On the phone, Costs comes first and starts closed, as one row with the month so far (`asRow`); it opens to the full section.
  - Counts and summaries stay visible while closed.
- On the phone it opens full screen from More > AWS dashboard (Back returns to More); on desktop AWS is the last destination in the rail, directly after Net worth (`TABS` in `src/components/tabs.ts`).
  - Settings holds appearance, notifications, agent keys and sign-out.
- EC2 covers every region of this account, running first.
  See `LiveStatus`, `Instances` and `InstanceCard` in `src/screens/Aws.tsx` for live status and row fields (Name tag falls back to ID).
  - `InstanceHealth` in `src/components/InstanceSheet.tsx` handles the two running checks and uptime, including stops from the app.
  - Tap for details in that file (bottom sheet on phone, dialog on desktop), including Elastic IP, Auto Scaling group, last app action and the EC2 console link.
- Apps (above EC2; on desktop both are in the left column): a section with its own "Live · checked" line (`check.appsError`) and an "Amplify" label over one row per Amplify app (every region):
  - See `AppCard` in `src/screens/Aws.tsx` for the production branch's latest deploy and `src/lib/amplifyApps.ts` for labels, timing and counts (`deployInfo`, `deployTiming`, `appSummary`).
  - `commitTitle` shortens GitHub merge commits and identifies manual deploys.
  - Deploying apps first, then by latest deploy.
  - The production branch is Amplify's production branch, else the one staged PRODUCTION, else `main`, else the only branch (`productionBranchOf`)
- Tap an app for `src/components/AppSheet.tsx` (sheet/dialog like the instance one).
  See `appUrl` and `repoLink` in `src/lib/amplifyApps.ts` for links.
  Keep the web address on one line with an ellipsis.
  Show the last 5 production deploys and each other branch's latest deploy, hiding that section if empty.
  - Read-only: no redeploy/cancel, no build logs.
  - A failed build is pushed (see Failed builds in `notifications.md`).
  - Logic: `src/lib/amplifyApps.ts`
- Status dots are red for failed or unhealthy, the text colour for running or deployed, and grey otherwise. The words beside them say which.
- Controls: only for instances tagged `command-center:control` = `true` (`CONTROL_TAG`; value any case).
  - Stopped: Start (no confirmation).
  - Running: Stop and Reboot, each confirmed first (`confirmFor` in `src/lib/aws.ts`: Stop warns the public IP will change unless it's an Elastic IP, and about a replacement when it's in an Auto Scaling group).
  - The sheet closes once AWS accepts; the row shows Stopping/Starting.
  - Errors stay in the sheet in red with AWS's reason.
  - Untagged instances show how to tag them instead.
  - No terminate, and no MCP tools for this (app only, behind MFA)
- Live: the page calls `checkAws` on open, every 30 s while it's on screen (every 5 s while any instance is starting or stopping, `CHECK_CHANGING_MS`; not for deploys, whose changes are pushed) and on return to the app (`useAws` in `src/lib/useAws.ts`); EC2 state changes and Amplify deploy status changes in us-east-1 also arrive at once through EventBridge.
  - Instances and apps come from the `Ec2Instance` and `AmplifyApp` models over live subscriptions, so other devices update too
- Costs, whole account (Cost Explorer unblended cost, credits included, UTC days): Yesterday / 7 days / Month switch (7 days = the 7 days before today; Month = the 1st through today, today still filling in).
  - A total, a line under it (the month's forecast, or a daily average), daily bars (Month: the whole month, later days empty, today faded; else the last 7 days with yesterday picked out; hover or tap a bar for its day and amount), and a By service list with share bars (services under half a cent and past the first 6 go under Other; names shortened by `serviceLabel`).
  - Each service has its own colour (swatch and bar): `serviceSlots` ranks services by spend over all fetched days, so a service keeps its colour across periods; the top 6 take `--series-1`…`--series-6` (the dataviz reference palette, tokens in `src/index.css` for both themes), the rest and Other are `--series-other` grey.
  - Footer: when costs were last fetched, the up-to-a-day lag, and Open Cost Explorer
- Daily cost selection (`DailyBars` in `src/screens/Aws.tsx`, `src/aws.css`): the whole plot stays visible.
  - When a column is narrower than 44 px (Month, or a seven-day plot under 320 px including six 2 px gaps), a single horizontally scrollable row of date buttons below it gives each available day the same readout and selection as its bar.
  - Future bars remain disabled and have no date button.
  - Only the row scrolls sideways.
- Costs by project: a Project menu (native select) above the period switch: All projects (default, the account totals and forecast) or one value of the `project` cost allocation tag found in the data, plus Unallocated (charges with no tag, `project` '').
  - Total, bars and By service follow the pick for every period; service colours stay the account's (`serviceSlots(cost.days)`); the heading summary shows the project.
  - A project shows its daily average this month instead of the forecast, which is the account's (`periodNote(…, forecast = false)`).
  - Names: `projectLabel` (known tag values spelled out, others as tagged, `wellbeing` and `wellbeing-app` kept apart); order and clashes: `projectOptions`; view: `projectView`.
  - Rows or saved copies without project data (`projects` null) say "Costs by project show after the next update" instead of treating the total as Unallocated; a picked project missing after a refresh falls back to All projects
- Refresh (header): an EC2 check plus a cost fetch, unless costs were fetched in the last 15 minutes (`COST_REFRESH_MINUTES`; each Cost Explorer request costs $0.01)
- Logic: `src/lib/aws.ts` (states, checks, uptime, last action, confirmations, periods, breakdown, bars, money) and `src/lib/amplifyApps.ts` (deploy states, timing, sorting, links).
  - Demo data: `src/data/mockAws.ts` (actions play out locally in demo mode).
  - Instances, apps and costs are saved on the device (`dataCache` parts `ec2`, `amplifyApps`, `awsCost`; they don't hold the launch screen)
- CloudWatch metrics are planned later

## Backend

- `inventory.ts` in `amplify/functions/aws-monitor/` uses the same `sweep` for EC2 and Amplify.
  - They share the enabled region lookup.
  - If it fails, Amplify retries independently.
  - Only regions that answered can have rows removed.
- `amplify/functions/aws-monitor` (one function, five triggers, `triggerOf` in `ec2.ts`):
  - the `checkAws(costs)` mutation (sync; returns `checkedAt`, `error` and `appsError` for unreachable regions, `costs` = updated/recent/failed),
  - the `controlEc2(instanceId, region, action)` mutation (below),
  - EventBridge "EC2 Instance State-change Notification" events (rule `Ec2StateChange` in `amplify/backend.ts`; EventBridge rules are regional, so only us-east-1 instances push changes, other regions update on the live check or the sweep),
  - Amplify "Amplify Deployment Status Change" events (rule `AmplifyDeployChange`, us-east-1 only, refreshes that one app; a deleted app's row is removed),
  - and a daily schedule at 6 AM New York time (`{ cron: '0 6 * * ?', timezone: 'America/New_York' }`, an EventBridge Scheduler schedule; Amplify's 5-field cron needs the `?`): EC2 and Amplify sweeps plus a forced cost fetch.
- EC2: `DescribeRegions` (cached an hour), then `DescribeInstances` + `DescribeInstanceStatus` (IncludeAllInstances) in every region in parallel; `diffRecords` writes only what changed, and never removes rows for a region that couldn't be reached.
  - Writes go through the data API so subscriptions fire.
- Amplify (`amplify.ts`, pure, tested; `sweep` in `inventory.ts` and `refreshApp` in `handler.ts`): `ListApps` in every region (a region with no Amplify endpoint counts as none), then per app `ListBranches`, `ListJobs` (5) on the production branch and `ListJobs` (1) on each other branch.
  - `diffRecords` (shared with EC2) writes only changed apps and keeps rows for unreachable regions.
  - All free API calls.
- Controls (`control` in `handler.ts`; rules in `ec2.ts`: `controlRequest`, `controlRefusal`, `controlError`, `actionsFor`): checks the arguments and region, describes the instance and refuses unless it carries the control tag and its state fits (start: stopped; stop/reboot: running), then calls `StartInstances`/`StopInstances`/`RebootInstances` and writes the state AWS answered with plus `lastAction`/`lastActionAt` to its row.
  - Returns `{ state, error }`; errors are AWS's message (the encoded blob on permission errors is replaced).
  - Sweeps never write `lastAction*`, so it stays until the next action.
  - Elastic IP: the public IP's `IpOwnerId` isn't `amazon`.
  - Auto Scaling group: the `aws:autoscaling:groupName` tag.
- Costs (`costs.ts`, UTC): `GetCostAndUsage` DAILY, grouped by SERVICE and the `project` tag (`PROJECT_TAG`; Cost Explorer's two-grouping limit, so one query and its pages, no per-project requests), from the earlier of the 1st and 7 days ago through today; `GetCostForecast` from today to the month's end with every cost fetch, added to what's been spent before today as `monthForecast`.
  - Stored as JSON in `AwsCost.days` (account) and `AwsCost.projects` (`[{ project, days }]`, '' = untagged), both from the same fetch: `toCostBreakdown` builds the account days by adding up the projects so they always reconcile (credits kept; only amounts that round to zero at $0.000001 dropped) and returns null projects if a group lacks the tag key.
  - A failed fetch keeps the old days and projects and records `error`.
  - Size: roughly 20 KB of project JSON for a month with ~15 service/project pairs a day, far under AppSync's 240 KB and DynamoDB's 400 KB.
- IAM (`amplify/backend.ts`): `ec2:DescribeRegions`, `ec2:DescribeInstances`, `ec2:DescribeInstanceStatus`, `ce:GetCostAndUsage`, `ce:GetCostForecast`, `amplify:ListApps`, `amplify:GetApp`, `amplify:ListBranches`, `amplify:ListJobs` on `*`; and `ec2:StartInstances`, `ec2:StopInstances`, `ec2:RebootInstances` on this account's instances only when `aws:ResourceTag/command-center:control` equals `true` (any case).
  - Nothing else: no terminate, no tagging, no Amplify writes.
  - Start/stop/reboot calls are free.
  - Cost: 2 Cost Explorer requests a day on the schedule ($0.01 each, about $0.60/month; more only if the project grouping makes the usage result run to extra pages, $0.01 each) plus $0.02 per Refresh that fetches costs; Lambda, EventBridge and the scheduler are effectively free at this volume.
