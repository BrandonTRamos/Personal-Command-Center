import { a, defineData, type ClientSchema } from '@aws-amplify/backend'
import { agentKeys } from '../functions/agent-keys/resource'
import { awsMonitor } from '../functions/aws-monitor/resource'
import { calendarSync } from '../functions/calendar-sync/resource'
import { decision } from '../functions/decision/resource'
import { cleanup } from '../functions/cleanup/resource'
import { mcp } from '../functions/mcp/resource'
import { notify } from '../functions/notify/resource'
import { taskRepeat } from '../functions/task-repeat/resource'

const schema = a.schema({
  Task: a
    .model({
      title: a.string().required(),
      due: a.date(),
      /** "HH:MM" (24-hour) in the app's timezone, only with `due`. */
      dueTime: a.string(),
      /** Push reminder this many minutes before dueTime (0 = at the time); sent by the notify function. */
      remindBefore: a.integer(),
      /** Push reminder at this "HH:MM" on the due date. Only one of remindBefore and remindAt is set. */
      remindAt: a.string(),
      done: a.boolean().required().default(false),
      doneAt: a.date(),
      /** Free-text secondary line, e.g. "3 emails". */
      note: a.string(),
      /** Who created it when not the user, e.g. "Inbox agent". */
      source: a.string(),
      /** What the task is, in a sentence or two. */
      description: a.string(),
      /** Running free-text notes about the task. */
      notes: a.string(),
      /** Rows from before priorities existed have none and count as normal. */
      priority: a.enum(['low', 'normal', 'high']),
      /** Free-form, one per task, e.g. "Home" (tidied by matchCategory in src/lib/tasks.ts). */
      category: a.string(),
      /**
       * Where the user dragged it in its list (Today, Tomorrow, …): lower first. Unset = after the arranged ones, in
       * the default order (sortTasks in src/lib/tasks.ts). Cleared when it moves to another day; repeats keep it.
       */
      sortOrder: a.float(),
      /**
       * Repeat rule in the RFC 5545 RRULE format without DTSTART, e.g. "FREQ=WEEKLY;BYDAY=MO,TH" (src/lib/repeat.ts).
       * Only one occurrence exists at a time: completing it creates the next.
       */
      repeat: a.string(),
      /** "due": fixed schedule. "done": counted from when the previous one was completed. */
      repeatFrom: a.enum(['due', 'done']),
      /** The completed occurrence this one was created from; unchecking that one removes this if untouched. */
      repeatOf: a.string(),
      /** On a completed occurrence: the next one, created by the task-repeat function. */
      nextId: a.string(),
      maintenanceId: a.string(),
      maintenanceArea: a.string(),
      maintenanceWho: a.string(),
      maintenanceFrequency: a.string(),
      maintenanceArchived: a.boolean(),
      maintenanceError: a.string(),
      /**
       * On a Job's open Occurrence: the id of the Vendor it usually uses (House > Home). Copied to the next Occurrence;
       * cleared from open Occurrences when that Vendor is removed (`clearVendorLinks`).
       */
      usualVendorId: a.string(),
      /**
       * Service details, on a completed Occurrence only (src/lib/serviceDetails.ts): who did it as the name at the
       * time (unset = Brandon) plus the Vendor's id when one was picked, the cost in dollars, and notes on the visit.
       */
      serviceBy: a.string(),
      serviceVendorId: a.string(),
      serviceCost: a.float(),
      serviceNotes: a.string(),
      /**
       * Booking, on a Job's open Occurrence (src/lib/booking.ts): to_book or booked (unset = none). Booked sets due and
       * dueTime to the appointment. Never copied to the next Occurrence.
       */
      bookingState: a.enum(['to_book', 'booked']),
      /** Who is arranging it with the Vendor. */
      booker: a.enum(['brandon', 'agent']),
      /** The Vendor booked; cleared from open Occurrences when that Vendor is removed. */
      bookingVendorId: a.string(),
      /** The agent that last changed the booking; unset when Brandon changed it in the app (like Order.statusBy). */
      bookingBy: a.string(),
      /** When the booking last changed. */
      bookingAt: a.datetime(),
      /**
       * Set while the task is waiting on someone else (src/lib/waiting.ts): when it started. Cleared when it goes back
       * to open; kept when it's completed, so unchecking it returns it to waiting.
       */
      waitingSince: a.datetime(),
      /** Who or what it's waiting on, e.g. "Mike" (optional). */
      waitingOn: a.string(),
      /** While waiting: the day to follow up. It shows on Today then, with a push at the morning brief time. */
      followUp: a.date(),
    })
    .authorization((allow) => [allow.authenticated()]),

  Summary: a
    .model({
      date: a.date().required(),
      source: a.string().required(),
      text: a.string().required(),
      /** Set when the user checks the item off the brief. Agents still see it in get_today. */
      completedAt: a.datetime(),
      /** Buttons the agent attached (MCP add_summary `links`), shown under the text. */
      links: a.ref('BriefLink').array(),
      /** Hidden from the brief until this time; it then shows on that day's brief, even if that's a later day. */
      snoozedUntil: a.datetime(),
      /** The task the user turned this item into ("Make it a task"); completedAt is set too. */
      taskId: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  DecisionChoice: a.customType({
    id: a.string().required(),
    label: a.string().required(),
  }),

  /** Agent questions are separate so a Summary mutation can never clear one. */
  Decision: a
    .model({
      requestKey: a.string().required(),
      // Only for matching retries. Questions appear immediately whatever date was supplied.
      requestDate: a.date(),
      source: a.string().required(),
      text: a.string().required(),
      choices: a.ref('DecisionChoice').required().array().required(),
      links: a.ref('BriefLink').array(),
      expiresAt: a.datetime().required(),
      choiceId: a.string(),
      answeredAt: a.datetime(),
      dismissedAt: a.datetime(),
      snoozedUntil: a.datetime(),
      revision: a.integer(),
    })
    .authorization((allow) => [allow.authenticated().to(['read'])]),

  DecisionState: a.customType({
    id: a.id().required(),
    createdAt: a.datetime().required(),
    revision: a.integer().required(),
    choiceId: a.string(),
    answeredAt: a.datetime(),
    dismissedAt: a.datetime(),
    snoozedUntil: a.datetime(),
    expired: a.boolean().required(),
  }),

  decisionStatus: a
    .query()
    .arguments({ id: a.id().required(), createdAt: a.datetime().required() })
    .returns(a.ref('DecisionState'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(decision)),

  respondToDecision: a
    .mutation()
    .arguments({
      id: a.id().required(),
      createdAt: a.datetime().required(),
      revision: a.integer().required(),
      action: a.string().required(),
      choiceId: a.string(),
      snoozedUntil: a.datetime(),
    })
    .returns(a.ref('DecisionState'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(decision)),

  /**
   * A note on the Notes screen (More > Notes), written by the user or an agent (MCP add_note). Rules for its fields
   * are in src/lib/notes.ts. Kept until the user deletes it.
   */
  Note: a
    .model({
      /** Optional heading; the card shows the text alone without one. */
      title: a.string(),
      text: a.string().required(),
      /** The agent that added it; unset when the user wrote it. */
      source: a.string(),
      /** The task the user turned it into ("Make it a task"); the note then leaves the Notes screen. */
      taskId: a.string(),
      /** The Research switch: the user wants an agent to look into it (MCP get_research_requests). */
      research: a.boolean(),
      /** What the agent found (MCP post_research), shown under the note. */
      findings: a.string(),
      /** The agent that posted the findings. */
      researchSource: a.string(),
      researchedAt: a.datetime(),
      /**
       * The newest findings or follow-up answer the user has opened the note to see (the latest researchedAt/answeredAt
       * at the time). Newer research shows as a pill on Today until the note is opened. Set only by the app.
       */
      researchSeenAt: a.datetime(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * A question the user asked about a note's research findings ("Ask a follow-up"). Agents find unanswered ones with
   * MCP get_research_requests and answer with post_research (`follow_up_id`). A row of its own, not a list on the
   * Note, so a question asked while an agent is answering another can't overwrite it. Rules in src/lib/notes.ts.
   * Deleted with its note (or its findings).
   */
  NoteFollowUp: a
    .model({
      noteId: a.id().required(),
      question: a.string().required(),
      /** The agent's answer; unset while it's waiting for one. */
      answer: a.string(),
      /** The agent that answered. */
      answeredBy: a.string(),
      answeredAt: a.datetime(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * Something bought and not yet (or recently) delivered, on the Orders screen (More > Orders). Added and updated by
   * the user or by agents (MCP add_order, update_order, get_orders). Rules for its fields are in src/lib/orders.ts.
   * Kept until the user deletes it.
   */
  Order: a
    .model({
      /** What was ordered. */
      item: a.string().required(),
      /** Where from, e.g. "Amazon". */
      store: a.string(),
      /** Outstanding: ordered, shipped, out_for_delivery, delayed. Done: arrived, returned, cancelled. */
      status: a.enum(['ordered', 'shipped', 'out_for_delivery', 'delayed', 'arrived', 'returned', 'cancelled']),
      /** Expected arrival; with etaLatest, the start of a window. */
      eta: a.date(),
      /** End of an arrival window. */
      etaLatest: a.date(),
      carrier: a.string(),
      tracking: a.string(),
      trackingUrl: a.string(),
      orderNumber: a.string(),
      orderUrl: a.string(),
      notes: a.string(),
      /** The agent that added it; unset when the user did. */
      source: a.string(),
      /** When the status last changed. */
      statusAt: a.datetime(),
      /** The agent that last set the status; unset when the user did. The notify function pushes agents' changes. */
      statusBy: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * One labelled fact in the Home profile (House > Home), filed under a Job area: "Furnace filter size: 16×25×1"
   * under Heating & cooling. Added and edited by the user and by agents (save_home_fact). Rules in src/lib/homeFacts.ts.
   * Kept until the user removes it.
   */
  HomeFact: a
    .model({
      /** What the fact is about, e.g. "Furnace filter size". */
      label: a.string().required(),
      /** The fact, e.g. "16×25×1"; yes/no facts are "Yes" or "No". */
      value: a.string().required(),
      /** The Job area it's filed under, spelled like an existing area when it differs only by case. */
      area: a.string().required(),
      /** The agent that added it; unset when the user did. */
      source: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * A company or person the user hires for home upkeep (House > Home), e.g. Lawn Doctor. Added and edited by the user
   * and by agents (save_vendor); the notify function will read it for booking pushes. Names are unique ignoring case
   * (src/lib/vendors.ts). Kept until the user removes it.
   */
  Vendor: a
    .model({
      name: a.string().required(),
      phone: a.string(),
      email: a.string(),
      /** What they do, e.g. "Lawn care, aeration". */
      services: a.string(),
      notes: a.string(),
      /** The agent that added it; unset when the user did. */
      source: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * One thing with a dollar value that counts toward Net worth (the Net worth page): an investment or bank account, the
   * house, the mortgage or a loan. `kind` is retirement, investments, cash, property or debt (debt = a Debt, the rest
   * Assets). Names are unique ignoring case (src/lib/netWorth.ts). Added and edited in the app only.
   */
  NetWorthAccount: a
    .model({
      name: a.string().required(),
      kind: a.string().required(),
      /** Where it's held, e.g. "Fidelity". */
      heldAt: a.string(),
      /** Update rhythm in months: 1, 3, 6 or 12; unset = 1, or 6 for Property (`rhythmOf`). Past it, Out of date. */
      updateEvery: a.integer(),
      /** The day it was Closed (`YYYY-MM-DD`); unset while open. From then on it counts as nothing (`isClosed`). */
      closedOn: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * An Account's dollar value on a day (a Debt's is the positive amount owed). Id: `<account id>:<YYYY-MM-DD>`
   * (`balanceId`), so recording again that day replaces it from any device. Rules: src/lib/netWorth.ts.
   */
  NetWorthBalance: a
    .model({
      accountId: a.string().required(),
      /** `YYYY-MM-DD`, today in the app's timezone or earlier. */
      date: a.string().required(),
      /** Dollars, 0 to 1,000,000,000, at most 2 decimal places. */
      amount: a.float().required(),
      /** The agent that recorded it; unset when the user did. */
      source: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /** One thing an Account held on a day (NetWorthHoldings), as Fidelity's positions file listed it. Missing values are null. */
  NetWorthHolding: a.customType({
    name: a.string().required(),
    /** Without Fidelity's trailing `*` marks; '' when it has none. */
    symbol: a.string(),
    quantity: a.float(),
    price: a.float(),
    /** Dollars; may be negative for a single Holding (pending activity). */
    value: a.float(),
    costBasis: a.float(),
  }),

  /**
   * An Account's Holdings on one day, from one Fidelity file (Net worth > Import from Fidelity). Id: that day's Balance's
   * (`balanceId`). Counts only while that Balance is still the file's for `total` (`holdingsCount` in src/lib/holdings.ts);
   * otherwise it's treated as absent and deleted as tidying. Loaded per Account when its sheet opens (the index), not
   * with the page. Holds no Fidelity account number.
   */
  NetWorthHoldings: a
    .model({
      accountId: a.string().required(),
      /** `YYYY-MM-DD`, the Balance's day. */
      date: a.string().required(),
      /** What the Holdings add up to, in dollars: the Balance the file recorded. */
      total: a.float().required(),
      holdings: a.ref('NetWorthHolding').array(),
    })
    .secondaryIndexes((index) => [index('accountId').sortKeys(['date']).queryField('listNetWorthHoldingsByAccount')])
    .authorization((allow) => [allow.authenticated()]),

  /**
   * Which Account a Fidelity account in the positions file goes to (Net worth > Import from Fidelity), or that it's
   * ignored. Id: Fidelity's account number, in full; it's shown masked and never searched, logged or given to an agent
   * (the MCP function never reads this model). Rules: src/lib/fidelityUpload.ts. Written in the app only.
   */
  FidelityLink: a
    .model({
      /** The Account (NetWorthAccount id) it goes to; unset when ignored. A deleted Account counts as no link. */
      accountId: a.string(),
      /** Left out of the review for good (issue 02). */
      ignored: a.boolean(),
      /** Fidelity's name for the account, refreshed on each upload. */
      name: a.string().required(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * Single row (id "default"): shared settings for the Net worth page and MCP get_net_worth.
   * `startDate` (`YYYY-MM-DD`, today or earlier) is the earliest day shown in the chart, change line and agent history
   * (Balances recorded earlier still carry forward). Missing row = DEFAULT_NET_WORTH_START_DATE; null on an existing
   * row = cleared (start from the earliest Balance). Rules: src/lib/netWorthSettings.ts.
   */
  NetWorthSettings: a
    .model({
      startDate: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /** A labelled link button on a brief item. */
  BriefLink: a.customType({
    label: a.string().required(),
    url: a.string().required(),
  }),

  /** Google Calendar events, written only by the calendar-sync function. */
  Event: a
    .model({
      /** Work, Family or Personal. */
      calendar: a.string().required(),
      title: a.string().required(),
      location: a.string(),
      allDay: a.boolean().required(),
      /** ISO datetime, or `YYYY-MM-DD` when all-day. */
      startsAt: a.string().required(),
      /** Same format as `startsAt`; exclusive end date when all-day. */
      endsAt: a.string().required(),
      /** Link to the event in Google Calendar. */
      link: a.string(),
      /** Google's `updated` timestamp, used to detect changes. */
      updated: a.string(),
      /** The event's notes from Google, as plain text. Often holds meeting links. */
      description: a.string(),
      /** Video meeting link (Google Meet, or a conferencing add-on such as Zoom). */
      meetingUrl: a.string(),
    })
    .authorization((allow) => [allow.authenticated().to(['read'])]),

  /**
   * A remembered choice about two event series on different calendars (src/lib/mergeEvents.ts): `same` shows their
   * copies as one event ("Same as…"), false keeps them apart ("Not the same event"). Id: the two series keys, sorted,
   * joined by "|". Display only; the events themselves are untouched.
   */
  EventLink: a
    .model({
      seriesA: a.string().required(),
      seriesB: a.string().required(),
      same: a.boolean().required(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /** One row (id "google") with the outcome of the last calendar sync. */
  CalendarSync: a
    .model({
      syncedAt: a.string().required(),
      /** Null when the last sync succeeded. */
      error: a.string(),
      eventCount: a.integer().required(),
      /** When the current run of failures began; null while syncing works. */
      failingSince: a.string(),
      /** When the "sync is failing" brief item was posted for the current run of failures. */
      alertedAt: a.string(),
    })
    .authorization((allow) => [allow.authenticated().to(['read'])]),

  /** A browser (web push) or the iPhone app (Apple push) that gets push notifications. */
  PushDevice: a
    .model({
      /** 'web' or 'apple'. Unset means 'web': the Web app saves its browser devices without one. */
      kind: a.enum(['web', 'apple']),
      /** Web push subscription URL (`kind: 'web'`) or Apple push address hex (`kind: 'apple'`). */
      endpoint: a.string().required(),
      /** Web push keys; present on `kind: 'web'` rows, omitted on `kind: 'apple'`. */
      p256dh: a.string(),
      auth: a.string(),
      userAgent: a.string(),
      /** Last time the app was open on this device. Its icon badge counts what agents added after this. */
      seenAt: a.datetime(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /** Single row (id "default"): what the notify function sends and when. Edited in Settings > Notifications. */
  NotificationSettings: a
    .model({
      briefEnabled: a.boolean().required(),
      /** "HH:MM", local time. */
      briefTime: a.string().required(),
      remindersEnabled: a.boolean().required(),
      /** Minutes before a timed event. */
      reminderMinutes: a.integer().required(),
      /** Notify when an agent publishes a briefing. Null on rows saved before briefings existed, which means off. */
      briefingsEnabled: a.boolean(),
      /** Notify when an agent adds an order or changes its status. Null on older rows, which means on. */
      ordersEnabled: a.boolean(),
      /** Notify when an agent posts research findings or answers a follow-up question. Null on older rows, which means on. */
      researchEnabled: a.boolean(),
      /** Notify when an agent marks a House Job Booked. Null on older rows, which means on. */
      bookingsEnabled: a.boolean(),
      /** Notify when an Amplify build (deploy) fails. Null on older rows, which means on. */
      buildsEnabled: a.boolean(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /**
   * An HTML briefing published by an agent (MCP publish_briefing). The page itself is in BriefingBody under the same
   * id, so listing and live updates stay small. Kept for a week (cleanup function).
   */
  Briefing: a
    .model({
      title: a.string().required(),
      /** The agent that published it. */
      source: a.string().required(),
      /** ISO datetime. Moves forward when the agent replaces the briefing. */
      publishedAt: a.datetime().required(),
      /** Set when the user first opens it; cleared when the agent replaces it. */
      readAt: a.datetime(),
      /** Agent-chosen key: publishing again with the same source and key replaces this briefing. */
      replaceKey: a.string(),
      /** "news", "film", "social" or "personal" (BRIEFING_CATEGORIES in src/lib/briefings.ts); the app's tabs. */
      category: a.string(),
    })
    .authorization((allow) => [allow.authenticated()]),

  /** The HTML of a Briefing (same id). Fetched only when the briefing is opened. */
  BriefingBody: a
    .model({
      html: a.string().required(),
    })
    .authorization((allow) => [allow.authenticated().to(['read', 'delete'])]),

  /** An agent's MCP key as shown in Settings > Agent keys. The key itself is never stored, only its hash (the id). */
  AgentKey: a.customType({
    id: a.string().required(),
    agent: a.string().required(),
    createdAt: a.string(),
    lastUsedAt: a.string(),
    revokedAt: a.string(),
    scopes: a.string().array(),
    expiresAt: a.string(),
  }),

  /** A key just made in Settings: the only time the key itself is returned (only its hash is stored). */
  NewAgentKey: a.customType({
    id: a.string().required(),
    agent: a.string().required(),
    createdAt: a.string(),
    key: a.string().required(),
    scopes: a.string().array(),
    expiresAt: a.string(),
  }),

  /** Makes a key for an agent (name: 1-40 letters, numbers, spaces, . _ -) and returns it once. */
  createAgentKey: a
    .mutation()
    .arguments({ agent: a.string().required(), scopes: a.string().array() })
    .returns(a.ref('NewAgentKey'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(agentKeys)),

  listAgentKeys: a
    .query()
    .returns(a.ref('AgentKey').array())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(agentKeys)),

  /** Stops a key working immediately. The record stays so it shows as revoked. */
  revokeAgentKey: a
    .mutation()
    .arguments({ id: a.string().required() })
    .returns(a.ref('AgentKey'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(agentKeys)),

  /** Deletes the records of all revoked keys and returns how many were deleted. Active keys are never touched. */
  deleteRevokedAgentKeys: a
    .mutation()
    .returns(a.integer())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(agentKeys)),

  /**
   * Runs the calendar sync now (the Sync now button). Returns at once (the function runs in the background); the
   * CalendarSync rows show when it has finished.
   */
  syncCalendars: a
    .mutation()
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(calendarSync).async()),

  /**
   * An EC2 instance in this AWS account, any region (id = the instance id). Written only by the aws-monitor function:
   * a live check while the AWS page is open, EC2 state changes as they happen, a daily sweep, and controlEc2.
   * Read-only for the app.
   */
  Ec2Instance: a
    .model({
      region: a.string().required(),
      /** The Name tag. */
      name: a.string(),
      instanceType: a.string(),
      /** pending, running, stopping, stopped, shutting-down or terminated. */
      state: a.string().required(),
      /** AWS's status checks: ok, impaired, initializing, insufficient-data or not-applicable. */
      systemStatus: a.string(),
      instanceStatus: a.string(),
      publicIp: a.string(),
      privateIp: a.string(),
      /** When it last started (ISO datetime). */
      launchedAt: a.string(),
      platform: a.string(),
      zone: a.string(),
      /** Tagged command-center:control = true, so the app can start, stop and reboot it. */
      controllable: a.boolean(),
      /** Its public IP is an Elastic IP (kept when it stops). */
      elasticIp: a.boolean(),
      autoScalingGroup: a.string(),
      /** The last start, stop or reboot sent from the app, and when (ISO datetime). Kept until the next one. */
      lastAction: a.string(),
      lastActionAt: a.string(),
    })
    .authorization((allow) => [allow.authenticated().to(['read'])]),

  /**
   * An Amplify Hosting app in this AWS account, any region (id = the app id), with its production branch's recent
   * deploys. Written only by the aws-monitor function: a live check while the AWS page is open, deploy status changes
   * as they happen (EventBridge), and the daily sweep. Read-only for the app.
   */
  AmplifyApp: a
    .model({
      region: a.string().required(),
      name: a.string().required(),
      /** The connected repository's URL. */
      repository: a.string(),
      /** e.g. "d2bie18ezxg8tg.amplifyapp.com"; a branch is served at <branch>.<defaultDomain>. */
      defaultDomain: a.string(),
      /** The branch the card follows (productionBranchOf in aws-monitor/amplify.ts). */
      productionBranch: a.string(),
      /** JSON array of the production branch's last 5 deploys, newest first (DeployJob in aws-monitor/amplify.ts). */
      jobs: a.string(),
      /** JSON array of the other branches, each with its latest deploy (BranchInfo). */
      branches: a.string(),
    })
    .authorization((allow) => [allow.authenticated().to(['read'])]),

  /**
   * One row (id "current"): the account's daily costs from Cost Explorer for the last 7 days and this month so far,
   * written by aws-monitor once a day (6 AM New York time) and on the AWS page's Refresh button.
   */
  AwsCost: a
    .model({
      /** Last successful fetch (ISO datetime). */
      syncedAt: a.string(),
      /** Null when the last fetch worked. */
      error: a.string(),
      /** The UTC day ("YYYY-MM-DD") the costs were fetched on: "yesterday" and "this month" count from it. */
      asOf: a.string(),
      currency: a.string(),
      /** JSON array of { date, total, services: { [service]: amount } } (CostDay in aws-monitor/costs.ts). */
      days: a.string(),
      /**
       * JSON array of { project, days } (ProjectCosts in aws-monitor/costs.ts): the same days split by the `project`
       * cost allocation tag ('' = no tag). Null on rows written before projects were fetched.
       */
      projects: a.string(),
      /** Expected total for asOf's month: spent so far plus Cost Explorer's forecast. */
      monthForecast: a.float(),
    })
    .authorization((allow) => [allow.authenticated().to(['read'])]),

  /** The outcome of a live check from the AWS page. */
  AwsCheck: a.customType({
    checkedAt: a.string().required(),
    /** Regions that couldn't be checked, or EC2 not reachable at all. */
    error: a.string(),
    /** The same for Amplify apps. */
    appsError: a.string(),
    /** With `costs`: "updated", "recent" (fetched in the last 15 minutes, so not again) or "failed". */
    costs: a.string(),
    costError: a.string(),
  }),

  /**
   * Checks every region's EC2 instances now (the AWS page calls it on open and every 30 s while it's shown); with
   * `costs`, also refetches costs unless they were fetched in the last 15 minutes (the Refresh button).
   */
  checkAws: a
    .mutation()
    .arguments({ costs: a.boolean() })
    .returns(a.ref('AwsCheck'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(awsMonitor)),

  /** What controlEc2 did: the instance's state straight after, or why nothing was done. */
  Ec2ActionResult: a.customType({
    state: a.string(),
    error: a.string(),
  }),

  /**
   * Starts, stops or reboots an EC2 instance (action: start, stop or reboot). Only instances tagged
   * command-center:control = true; the function checks the tag and its IAM policy only allows tagged ones.
   */
  controlEc2: a
    .mutation()
    .arguments({ instanceId: a.string().required(), region: a.string().required(), action: a.string().required() })
    .returns(a.ref('Ec2ActionResult'))
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(awsMonitor)),

  /** One row per notification sent; the id is a key like "brief:2026-10-21" so nothing is sent twice. */
  NotificationLog: a
    .model({
      sentAt: a.string().required(),
    })
    .authorization((allow) => [allow.authenticated().to(['read'])]),
})
  // Functions that read and write the models: external agents (mcp), Google Calendar (calendarSync),
  // push notifications (notify), the daily tidy-up (cleanup), repeating tasks (taskRepeat) and the AWS page (awsMonitor).
  .authorization((allow) => [
    allow.resource(taskRepeat).to(['query', 'mutate']),
    allow.resource(mcp).to(['query', 'mutate']),
    allow.resource(calendarSync).to(['query', 'mutate']),
    allow.resource(notify).to(['query', 'mutate']),
    allow.resource(cleanup).to(['query', 'mutate']),
    allow.resource(awsMonitor).to(['query', 'mutate']),
  ])

export type Schema = ClientSchema<typeof schema>

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
})
