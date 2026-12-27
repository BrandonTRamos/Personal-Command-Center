# AWS page

`src/screens/Aws.tsx` lazy-loads with `src/aws.css`. EC2 and cost rules live in `src/lib/aws.ts`. Amplify mapping, sorting and links live in `src/lib/amplifyApps.ts`. Read `docs/security.md` for the control boundary.

## Dashboard cards, navigation and status

- On phone open full-screen from More and return there with Back. Desktop puts AWS after Net worth in the rail (`TABS` in `src/components/tabs.ts`). Keep appearance, notifications, agent keys and sign-out in Settings.
- Apps, EC2 and Costs use independent disclosures. Reopen expanded except phone Costs, which comes first and starts collapsed to the month total (`asRow`). Always show counts and summaries.
- Pair status words with dots. Red means failed or unhealthy, normal text colour means running or deployed, grey otherwise.

## Problems and actions

- `Problems` in `src/screens/Aws.tsx` shows only when needed, first on the page. Use `awsProblems` in `src/lib/awsProblems.ts` for both dashboard and `awsHubSummary` on More.
- List failed production deploys newest first, then running instances with failing health checks. Ignore cancelled runs. Keep a failure through a newer queued or running job with a `next` line.
- `problemText` gives failure time or instance check time, falling back to row `updatedAt` (“Last updated”) before checks reach every region.
- `problemActions` provides labels, targets and URLs. Only offer Open app when `appUrl` resolves. Render `Details` at `AwsScreen` level so opening a deploy or instance survives the problem clearing.

## EC2 instances, health and controls

- Cover all regions, running first. `LiveStatus`, `Instances` and `InstanceCard` in `src/screens/Aws.tsx` use Name or ID. Tap for `src/components/InstanceSheet.tsx` (phone sheet, desktop dialog).
- `InstanceHealth` shows both running checks and uptime, accounting for stops from the app. Include Elastic IP, Auto Scaling group, last action and EC2 console link.
- Control requires `command-center:control` = true (`CONTROL_TAG`, case-insensitive value). Show tagging instructions otherwise. App only, behind MFA. No terminate or MCP control.
- Start stopped instances directly. Confirm Stop and Reboot on running instances. `confirmFor` in `src/lib/aws.ts` warns on Stop about a changed public IP without Elastic IP and replacement by Auto Scaling.
- Close on AWS acceptance. Show Starting/Stopping on the row. On failure keep the sheet open with a red reason.

## Amplify apps and deploys

- Show Apps above EC2 in the desktop left column. Include Amplify, independent Live checked status (`check.appsError`) and all regions.
- `AppCard` uses `deployInfo`, `deployTiming` and `appSummary` in `src/lib/amplifyApps.ts`. `commitTitle` shortens GitHub merges and identifies manual deploys. Sort deploying first, then by latest deploy.
- `productionBranchOf` prefers the configured production branch, then PRODUCTION stage, main, then the sole branch.
- `src/components/AppSheet.tsx` links via `appUrl` and `repoLink`. Ellipsize the address on one line. Show five production deploys and each other branch's latest. Hide empty sections.
- Read-only. Exclude redeploy, cancel and logs. See Failed builds in `notifications.md` for push.

## Live checks, refresh and saved copies

- `useAws` in `src/lib/useAws.ts` calls `checkAws` on open, return and every 30 seconds while visible. Use five seconds (`CHECK_CHANGING_MS`) while an instance starts or stops. Deploys do not accelerate polling.
- EventBridge pushes us-east-1 state and deployment changes. Live `Ec2Instance` and `AmplifyApp` subscriptions update devices.
- Header Refresh checks EC2 and fetches costs unless younger than 15 minutes (`COST_REFRESH_MINUTES`). Each Cost Explorer request costs $0.01.
- Use `dataCache` for `ec2`, `amplifyApps` and `awsCost` without delaying launch. `src/data/mockAws.ts` simulates actions locally.

## Costs, daily bars and projects

- Use Cost Explorer unblended costs including credits and UTC days. Yesterday and 7 days exclude today. Month starts on the first and includes today's incomplete data.
- Show total, forecast or daily average, daily bars, By service list and footer with last fetch, up-to-a-day lag and Cost Explorer link.
- `DailyBars` in `src/screens/Aws.tsx` keeps the whole plot visible. Month shows faded today and empty future days. Other periods show seven days highlighting yesterday. Tap or hover for date and amount.
- Below 44px per column (Month, or seven days under 320px including six 2px gaps) provide equivalent date buttons in a horizontally scrolling row below. Future bars stay disabled without buttons. Only that row scrolls.
- Use `serviceLabel` and share bars. Group services under half a cent in absolute value or beyond six under Other. `serviceSlots` ranks account-wide spend across all fetched days, keeping colours across periods and projects (`--series-1` through `--series-6` and grey `--series-other` in `src/index.css`).
- A native select above the period switch chooses All projects, a `project` tag or Unallocated (empty tag). `projectView` drives totals, bars, service list and summary. Selected projects show this month's daily average via `periodNote`. Only whole-account views show forecast.
- `projectLabel` keeps `wellbeing` and `wellbeing-app` distinct. `projectOptions` handles ordering and collisions. Missing project after refresh resets to All projects. For legacy null `projects` explain that the next update supplies project data. Never assign legacy costs to Unallocated.

## Backend triggers and inventory sweeps

- `amplify/functions/aws-monitor` has five triggers (`triggerOf` in `ec2.ts`). Synchronous `checkAws(costs)` returns `checkedAt`, `error`, `appsError` and cost result updated/recent/failed. `controlEc2(instanceId, region, action)` handles controls.
- Regional `Ec2StateChange` and `AmplifyDeployChange` in `amplify/backend.ts` push only us-east-1 updates. Refresh the affected app or remove it if deleted. Other regions use checks and sweeps.
- EventBridge Scheduler runs both sweeps and a forced cost fetch daily at 6 AM America/New_York (`0 6 * * ?`, the final ? is required).
- `inventory.ts` shares `sweep` and enabled-region discovery. Amplify retries independently on lookup failure. `diffRecords` writes only changes through the data API for subscriptions. Remove rows only for responding regions.
- Cache `DescribeRegions` for an hour. Read `DescribeInstances` and `DescribeInstanceStatus` (IncludeAllInstances) across regions in parallel.
- `amplify.ts` and `refreshApp` in `handler.ts` use `ListApps` per region (no Amplify endpoint means none), `ListBranches` per app and `ListJobs` (five production, one per other branch). These inventory reads are free.

## EC2 control checks in the backend

- `control` in `handler.ts` uses `controlRequest`, `controlRefusal`, `controlError` and `actionsFor` in `ec2.ts`. Validate arguments and region, describe the instance, require the tag and check state before each action.
- Call `StartInstances` only for stopped state. Call `StopInstances` or `RebootInstances` only for running state. Save AWS's returned state with `lastAction` and `lastActionAt`. Sweeps preserve both.
- Return state and error. Replace permission errors' encoded blob. Detect Elastic IP by public IP `IpOwnerId` other than amazon and Auto Scaling via `aws:autoscaling:groupName`.

## Cost Explorer and forecasts

- `costs.ts` calls daily `GetCostAndUsage` from the earlier of month start and seven days ago through today (UTC). Group by SERVICE and `project` (`PROJECT_TAG`), the two-grouping limit. Page one grouped query across all projects.
- `GetCostForecast` covers today through month end. Add spend before today to get `monthForecast`.
- `toCostBreakdown` sums project days into account days, keeping credits and dropping only amounts rounding to zero at $0.000001. Return null projects if a tag key is absent.
- Store JSON in `AwsCost.days` and `AwsCost.projects` (project plus days, empty label for untagged). A month at 15 pairs/day is roughly 20 KB against AppSync 240 KB and DynamoDB 400 KB. On fetch failure keep old data and record `error`.

## IAM controls and API costs

- `amplify/backend.ts` permits `ec2:DescribeRegions`, `ec2:DescribeInstances`, `ec2:DescribeInstanceStatus`, `ce:GetCostAndUsage`, `ce:GetCostForecast`, `amplify:ListApps`, `amplify:GetApp`, `amplify:ListBranches` and `amplify:ListJobs` on all resources.
- Limit `ec2:StartInstances`, `ec2:StopInstances` and `ec2:RebootInstances` to this account's instances with `aws:ResourceTag/command-center:control` equal to true ignoring case. No terminate, tagging or Amplify writes.
- Control API calls are free. Two scheduled Cost Explorer requests per day at $0.01 each estimate about $0.60/month plus $0.02 per eligible Refresh and $0.01 per extra page. Lambda and EventBridge costs are negligible at this volume.
