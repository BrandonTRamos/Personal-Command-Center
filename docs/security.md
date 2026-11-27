# Security and rollout

## Sign-in and local data

Cognito requires an authenticator app (TOTP) after this change is deployed. Amplify's sign-in screen handles setup for an existing account without a configured authenticator. Keep the account's recovery email accessible; account creation remains admin-only.

Settings > Account > Sign out removes this device's saved briefings and its saved copies of tasks, the brief, events and merge choices (`src/lib/dataCache.ts`), clears its badge/notifications and unsubscribes push. Re-enable notifications after signing back in. The sign-in screen isn't saved for offline use; if it can't load after signing out (a newer version was deployed meanwhile), the app switches to the new version and reloads once without asking, since nothing unsaved is left, and otherwise shows a Try again message (`src/lib/signInLoad.ts`). Confirmed credential loss also clears private state; an ordinary temporary network failure preserves offline reading. Cache writes are session-bound so an old request cannot restore content after logout.

Sign-in tokens (access and ID) last 24 hours, Cognito's maximum, set on the user pool client in `amplify/backend.ts`; the refresh token keeps its default 30 days. The longer life avoids a token refresh on app launches more than an hour apart. The cost: AppSync checks only a token's signature and expiry, so a copied access token keeps working for up to a day (not an hour) after Sign out, a password change or disabling the account. The refresh token sits in the same device storage and lasts longer, so someone who can read that storage gains little from this. To cut access off sooner, lower the two lifetimes and deploy; tokens already issued still run to their original expiry.

Net worth > Import from Fidelity reads Fidelity's positions file in the browser: the file is never uploaded, stored or logged. What is saved is one Balance per Fidelity account and a `FidelityLink` row per Fidelity account number, which holds the number in full (so later uploads know where each account goes) beside Fidelity's name for it. The app shows numbers masked to their last four characters ("Fidelity ••0001"). Links are part of the Net worth saved copy on the device (`cc-data-fidelityLinks`) and are cleared at sign-out with the rest. They are never searched, put in a notification, written to a log (the subscription's error log names no rows) or returned by an agent tool; the MCP function never reads the model, although like every model it sits under the schema-wide function grant. Deleting an Account deletes its link. Each upload also saves a `NetWorthHoldings` record per Account (the Holdings and their total, keyed by the Balance's id): it holds no Fidelity account number.

## Agent access

New agent keys last 90 days. Settings shows their expiration and allowed tools; select only the tools each agent needs. Configure the agent's actual MCP connection to send the new key in its Authorization header, verify a tool call, then revoke the old key. Saving the key in a general secret store alone does not establish that the connector uses it. The CLI setup script also issues expiring keys. For Grok Bot's private connector form and its unverified credential-editing support, see [Grok Bot setup and rotation](connect-grokbot.md).

Net worth permissions are opt-in. `record_balance` (record a Balance on an open Account; it never returns a dollar amount, and its swing check refuses a figure far from the earlier one without stating that figure) starts unticked in Settings' new-key form, and every "all tools" default leaves it out: a key made without a list (`createAgentKey` with no scopes, `scripts/new-agent-key.sh` with no tool list) and an old-style key given its permissions on first use. One list holds these opt-in tools (`OPT_IN_SCOPES` in `amplify/functions/agent-keys/policy.ts`; `DEFAULT_SCOPES` is every other tool); `get_net_worth` is the second. Grant it only to an agent that should record figures, and only on a new key: existing keys can't use it.

`get_net_worth` is the other opt-in Net worth permission and the only tool that returns Brandon's figures: Net worth, Assets and Debts, every open Account's Balance, Closed Accounts and up to 120 month ends of history. It is read-only and follows the same defaults: unticked in Settings, left out of a key made without a list and of an old-style key's first-use permissions. Settings labels the two so the difference is plain ("Record net worth balances (no amounts shown)" and "Read net worth figures"). A key holding only `record_balance` can't read the figures, and one holding only `get_net_worth` can't record. Grant it only to an agent Brandon is happy to show his finances to; whatever that agent's own provider logs or retains is outside this app's control.

Balances read from Fidelity's positions file are recorded by "Fidelity file", so no agent key can have that name (any case or spacing; `agentName` in `amplify/functions/agent-keys/keys.ts` and `scripts/new-agent-key.sh` refuse it).

Existing keys continue to work with all four tools. Their first use after rollout starts a fixed 30-day rotation window, persisted in DynamoDB. Settings marks these keys for replacement. Keys with malformed access-policy fields are rejected rather than treated as legacy.

The MCP endpoint accepts at most 512 KiB per request and 10 messages per batch, runs at most two tools concurrently per request, and admits 60 requests per key per UTC minute. Quotas are atomic across Lambda instances. A 429 includes `Retry-After`; clients should wait and retry. Authentication/storage failures run no tools. Key reads are strongly consistent for revocation. Reserved Lambda concurrency (5) remains an additional bound.

The Function URL remains public with bearer authentication inside Lambda. Per-key quotas do not stop floods of invalid keys before invocation; edge filtering/API Gateway is a future option if this small personal endpoint attracts sustained abuse.

## AWS page

The `aws-monitor` function's role reads `ec2:DescribeRegions`, `ec2:DescribeInstances`, `ec2:DescribeInstanceStatus`, `ce:GetCostAndUsage` and `ce:GetCostForecast` on `*` (these actions don't support narrower resources). It can also call `ec2:StartInstances`, `ec2:StopInstances` and `ec2:RebootInstances`, but only on instances in this account tagged `command-center:control` = `true` (an IAM `aws:ResourceTag` condition, case-insensitive on the value). It cannot terminate, modify or tag instances, so it can't make an instance controllable itself: the tag is added by hand in the EC2 console. The function checks the tag again before acting and validates the instance id, region and action.

Controls are app-only: the `controlEc2` mutation needs a Cognito user (MFA), and there is no MCP tool for it. Stop and Reboot are confirmed in the app. CloudTrail records each call under the function's role; the app keeps the last action on the instance's row. The page shows instance ids, public and private IPs and the account's costs to the signed-in user; the `Ec2Instance` and `AwsCost` models are read-only to app users, written only by the function.

## Briefing and hosting policy

Every briefing begins with a trusted CSP before any untrusted markup. The iframe keeps an opaque origin: never add `allow-same-origin`, use a blob URL, or render briefing HTML directly in the app. Inline interactive scripts/styles, HTTPS images/fonts/media, and ordinary outbound links remain supported. Fetches, embedded frames, form submissions and external scripts are blocked. External media can still contact its host; a briefing is not an air-gapped document.

`customHttp.yml` sets anti-framing, HSTS, nosniff, referrer and permissions headers. Its host CSP permits the US East 1 Cognito and AppSync HTTP/WebSocket endpoints. Update that allowlist when changing regions/services. Inline scripts are allowed because the existing interactive `srcdoc` briefings inherit the host policy; their own stricter policy supplies the additional restrictions. Eliminating host inline-script permission would require a separate-origin briefing renderer or a change to supported briefing interactivity.

Run `npm run test:browser` with Chromium installed (`npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`) to exercise the actual renderer and CSP in a browser. The test intercepts all fixture network traffic and uses no AWS credentials. After deployment, verify the response headers on the Amplify URL; local checks cannot prove hosting configuration has rolled out.

## Dependency maintenance

Use npm 10 for lockfile edits and validate with `npx -y npm@10 ci --dry-run`. The checked-in overrides patch Handlebars, Immutable 3, Lodash, MySQL2 and serialize-javascript without forcing a new major API. Reassess/remove overrides as upstream Amplify releases adopt the fixes.

The production-only npm audit has no advisories at the time of this change. Build dependencies still have upstream findings, including bundled Amplify copies and packages whose fixes require incompatible majors (notably Zod 3 and GraphQL Tools). A dev classification does not prove code cannot reach a Lambda bundle. Review each advisory's actual execution path; do not use `npm audit fix --force` to silently downgrade Amplify or replace APIs it requires.
