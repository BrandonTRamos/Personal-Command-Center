# 03: The notify function is handed its senders

**Spec:** `.scratch/iphone-app/spec.md` ("Seams": delivery).

**What to build:** A prefactor, backend only. Nothing changes for Brandon: the same notifications reach the same devices at the same times.

Today the notify function plans what to send, which is tested, and then sends it inline, which isn't. The sending part becomes **delivery**: a rule that is handed the planned notifications, the devices, and a sender for each kind of device, and decides who gets what, what counts as sent, and which devices are forgotten. The function passes it the real web push sender. There is one kind of device for now. Ticket 07 adds the second.

Delivery keeps today's behaviour exactly:

- Every device is sent every planned notification, each with that device's own badge count
- A notification counts as sent, and is logged so that it isn't sent again, only when at least one device got it. Otherwise the next run tries again
- A device whose address the push service says is gone is forgotten. Any other failure is logged and the device kept
- One device failing doesn't stop the others
- With no devices, or with push not set up, nothing is planned or sent, as now

This keeps its value if the gate (ticket 06) fails: sending gets tests for the first time.

**Infrastructure:** none. No schema, secret or function changes. The notify function's behaviour is unchanged.

**Blocked by:** None (can start immediately)

**Status:** done

- [x] Delivery is a rule with no AWS or web push imports: it is handed its senders, the log and the way to forget a device
- [x] The notify function passes it the real web push sender and behaves as before
- [x] Tests, with stand-in senders: every device gets every notification; each device's badge count is its own; one device failing leaves the others delivered and the notification logged; none delivered means not logged; a gone address forgets the device; another failure keeps it; no devices sends nothing
- [x] What is sent to web push is unchanged: the same title, body, tap address, tag, badge and 15-minute expiry
- [x] The planning tests pass unchanged
- [x] `AGENTS.md` and `docs/architecture.html` describe delivery where they describe the notify function; `CHANGELOG.md` has a line under Behind the scenes
- [x] `npm test`, `npm run lint`, `npm run build` and `npx tsc --noEmit -p amplify/tsconfig.json` pass

## Comments

2026-12-05: done in PR #76 (https://github.com/BrandonTRamos/Personal-Command-Center/pull/76).

Delivery is `amplify/functions/notify/deliver.ts` (`deliver({ notes, devices, senders, markSent, forget, report })`), the web push sender `amplify/functions/notify/webPush.ts`; tests beside them. One small difference from before: a device forgotten during a run is sent nothing more that run, and a failed forget is logged instead of ending the run.
