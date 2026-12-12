// Stateless MCP server over Streamable HTTP (JSON responses only).
// Kept free of AWS imports so it can be exercised without a deployed backend; handler.ts wires the real stores.
import { DECISION_IDENTIFIER, MAX_CHOICES, MAX_LABEL_LENGTH, MIN_CHOICES } from '../decision/limits'
import { DecisionError, decisionRequest, decisionOwner, postDecision, agentDecisions, type DecisionStore } from './decisions'
import { BRIEFING_CATEGORIES, isBriefingCategory, type BriefingCategory } from '../../../src/lib/briefings'
import type { Note, NoteFollowUp, Order } from '../../../src/data/types'
import {
  checkFindings,
  checkNote,
  FINDINGS_MAX,
  followUpQueue,
  followUpRefusal,
  followUpsOf,
  NOTE_TEXT_MAX,
  NOTE_TITLE_MAX,
  researchQueue,
  researchRefusal,
} from '../../../src/lib/notes'
import {
  checkOrder,
  doneOrders,
  duplicateOrder,
  isLate,
  ORDER_CARRIER_MAX,
  ORDER_ITEM_MAX,
  ORDER_NOTES_MAX,
  ORDER_NUMBER_MAX,
  ORDER_STATUSES,
  ORDER_STORE_MAX,
  ORDER_TRACKING_MAX,
  outstandingGroups,
  statusLabel,
  trackingHref,
  type OrderFields,
  type OrderInput,
} from '../../../src/lib/orders'
import { firstOnOrAfter, parseRule, pinRule, RepeatError, type RepeatFrom } from '../../../src/lib/repeat'
import { CATEGORY_MAX, matchCategory } from '../../../src/lib/tasks'
import { cleanTime, MAX_REMIND_BEFORE } from '../../../src/lib/taskTime'
import { cleanWaitingOn, WAITING_ON_MAX } from '../../../src/lib/waiting'
import { bookHouse, createHouse, updateHouse, readHouse, houseAction, postponeHouse, recordHouseService, SERVICE_FIELDS, HouseError, validateKeys } from './house'
import { readHomeProfile, saveHomeFact, saveVendor, type HomeFactStore, type VendorStore } from './homeProfile'
import { HOME_FACT_AREA_MAX, HOME_FACT_LABEL_MAX, HOME_FACT_VALUE_MAX } from '../../../src/lib/homeFacts'
import { VENDOR_EMAIL_MAX, VENDOR_NAME_MAX, VENDOR_NOTES_MAX, VENDOR_PHONE_MAX, VENDOR_SERVICES_MAX } from '../../../src/lib/vendors'
import { DUE_SOON_DAYS } from '../../../src/lib/maintenance'
import { BALANCE_MAX, formatMoney, SWING_FLOOR, SWING_SHARE } from '../../../src/lib/netWorth'
import { getNetWorthTool, MONTHS_DEFAULT, MONTHS_MAX, NetWorthError, recordBalanceTool, type NetWorthStore } from './netWorth'
import type { MaintenanceStore } from '../../../src/lib/maintenanceStore'
import { RateLimitError, type ToolScope } from '../agent-keys/policy'

const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']

export type Agent = { name: string; scopes: ToolScope[] }

type Caller = Agent & { decisionId: ReturnType<typeof decisionOwner> }

export type Priority = 'low' | 'normal' | 'high'

export type TaskInput = {
  title: string
  due?: string
  /** "HH:MM" (24-hour) in the app's timezone; needs `due`. */
  dueTime?: string
  /** Push reminder this many minutes before `dueTime` (0 = at the time). */
  remindBefore?: number
  /** Push reminder at this "HH:MM" on the due date. */
  remindAt?: string
  note?: string
  description?: string
  priority?: Priority
  /** Free-form, one per task; spelled like an existing category when it matches apart from case. */
  category?: string
  /** Repeat rule (src/lib/repeat.ts); requires `due`, which is filled in when the agent gives none. */
  repeat?: string
  repeatFrom?: RepeatFrom
  /** Puts the task in waiting on someone else (src/lib/waiting.ts): who or what. */
  waitingOn?: string
  /** While waiting: the day to follow up, `YYYY-MM-DD`. Needs `waitingOn`. */
  followUp?: string
}

export type BriefLink = { label: string; url: string }

export type TodaySnapshot = {
  date: string
  /** Brief items on the user's Today screen. Snoozed ones are hidden until `snoozedUntil` but still count. */
  summaries: { id: string; text: string; source: string; snoozedUntil?: string }[]
  /** Brief items the user checked off (or turned into a task). Gone from the screen and must not be added again. */
  completedSummaries: { id: string; text: string; source: string; completedAt: string; movedToTask?: boolean }[]
  /** Open tasks past due or due today. Waiting ones are under `waiting` instead. */
  overdue: TaskView[]
  today: TaskView[]
  /** Tasks the user has started but is waiting on someone else for, longest waiting first. */
  waiting: (TaskView & { waitingOn: string | null; waitingSince: string; followUp: string | null })[]
  /** Every task category in use, so agents reuse them rather than inventing near-duplicates. */
  taskCategories: string[]
}

type TaskView = {
  id: string
  title: string
  due: string | null
  /** "HH:MM", or null when it has no time. */
  dueTime: string | null
  /** e.g. "15 min before", "At 8 AM", or null for none. */
  reminder: string | null
  priority: Priority
  source: string | null
  note: string | null
  category: string | null
  /** How it repeats, e.g. "Every week on Mon", or null for a one-off task. */
  repeat: string | null
}

export type Store = {
  decisions: DecisionStore
  maintenance: MaintenanceStore
  /** The Home profile's facts (House > Home). */
  homeFacts: HomeFactStore
  vendors: VendorStore
  /** Net worth's Accounts and Balances. */
  netWorth: NetWorthStore
  /** Resolves a bearer token to the agent it was issued to, or null. */
  authenticate(token: string): Promise<Agent | null>
  /** Today's date in the app's timezone, `YYYY-MM-DD`. */
  today(): string
  addSummary(input: { date: string; source: string; text: string; links?: BriefLink[] }): Promise<{ id: string }>
  addTask(input: TaskInput & { source: string }): Promise<{ id: string }>
  addNote(input: { title?: string; text: string; source: string }): Promise<{ id: string }>
  /** Notes with the Research switch on (findings or not). */
  researchNotes(): Promise<Note[]>
  getNote(id: string): Promise<Note | null>
  /** Stores an agent's findings on a note, replacing any earlier ones. */
  postResearch(input: { id: string; findings: string; source: string }): Promise<void>
  /** Every follow-up question the user asked about findings, answered or not. */
  followUps(): Promise<NoteFollowUp[]>
  getFollowUp(id: string): Promise<NoteFollowUp | null>
  /** Stores an agent's answer to a follow-up question, replacing any earlier one. */
  answerFollowUp(input: { id: string; answer: string; source: string }): Promise<void>
  /** Every order on the Orders screen, outstanding and done. */
  listOrders(): Promise<Order[]>
  getOrder(id: string): Promise<Order | null>
  addOrder(input: OrderFields & { source: string; statusAt: string; statusBy: string }): Promise<{ id: string }>
  /** Replaces the order's fields (unset ones are cleared) and returns it as saved. */
  /** `status`: when the status last changed and who changed it (kept as they were unless this call changes it). */
  updateOrder(id: string, fields: OrderFields, status: { at?: string; by?: string }): Promise<Order>
  /** Every task category in use (one spelling each). */
  taskCategories(): Promise<string[]>
  getToday(date: string): Promise<TodaySnapshot>
  /** Stores a briefing, or replaces the one with the same source and key. */
  publishBriefing(input: {
    title: string
    html: string
    source: string
    category: BriefingCategory
    key?: string
  }): Promise<{ id: string; replaced: boolean }>
}

export type HttpRequest = { method: string; headers: Record<string, string | undefined>; body: string }
export type HttpResponse = { statusCode: number; headers: Record<string, string>; body: string }

type JsonRpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }

const JSON_HEADERS = { 'content-type': 'application/json' }

/** DynamoDB items are capped at 400 KB; this leaves room for the rest of the record. */
export const MAX_BRIEFING_BYTES = 350_000
export const MAX_REQUEST_BYTES = 512 * 1024
const MAX_BATCH_MESSAGES = 10
const MAX_CONCURRENT_TOOLS = 2

/** The fields add_order and update_order take. */
const ORDER_PROPERTIES = {
  item: { type: 'string', description: `What was ordered, short, e.g. "AirPods Pro" (max ${ORDER_ITEM_MAX} characters).` },
  store: { type: 'string', description: `Where it was bought, e.g. "Amazon" (max ${ORDER_STORE_MAX}).` },
  status: {
    type: 'string',
    enum: ORDER_STATUSES.map((s) => s.id),
    description:
      'ordered (placed, not shipped yet; the default), shipped (in transit), out_for_delivery (arriving today), delayed (the carrier or store says it will be late), arrived (delivered), returned, cancelled. The last three move it off the outstanding list.',
  },
  eta: { type: 'string', description: 'Expected arrival, YYYY-MM-DD. For a window ("arriving Nov 18 - 20") this is the first day.' },
  eta_latest: { type: 'string', description: 'Last day of an arrival window, YYYY-MM-DD. Needs eta.' },
  carrier: { type: 'string', description: `e.g. UPS, USPS, FedEx, DHL, Amazon (max ${ORDER_CARRIER_MAX}).` },
  tracking_number: {
    type: 'string',
    description: `Max ${ORDER_TRACKING_MAX}. For UPS, USPS, FedEx and DHL the app makes the tracking link itself.`,
  },
  tracking_url: { type: 'string', description: 'A tracking page, https. Give it when the carrier is not UPS, USPS, FedEx or DHL.' },
  order_number: { type: 'string', description: `The store's order number (max ${ORDER_NUMBER_MAX}).` },
  order_url: { type: 'string', description: 'The order on the store’s site, https.' },
  notes: { type: 'string', description: `Anything else worth knowing, plain text (max ${ORDER_NOTES_MAX}).` },
}

/** MCP argument name for each order field. */
const ORDER_ARGS: [string, keyof OrderFields][] = [
  ['item', 'item'], ['store', 'store'], ['status', 'status'], ['eta', 'eta'], ['eta_latest', 'etaLatest'], ['carrier', 'carrier'],
  ['tracking_number', 'tracking'], ['tracking_url', 'trackingUrl'], ['order_number', 'orderNumber'], ['order_url', 'orderUrl'],
  ['notes', 'notes'],
]

const ORDER_FIELDS = ORDER_ARGS.map(([, key]) => key)

/** An order as agents see it. */
function orderView(o: Order) {
  return {
    id: o.id,
    item: o.item,
    store: o.store ?? null,
    status: o.status,
    statusLabel: statusLabel(o.status),
    eta: o.eta ?? null,
    etaLatest: o.etaLatest ?? null,
    carrier: o.carrier ?? null,
    trackingNumber: o.tracking ?? null,
    trackingUrl: trackingHref(o) ?? null,
    orderNumber: o.orderNumber ?? null,
    orderUrl: o.orderUrl ?? null,
    notes: o.notes ?? null,
    addedBy: o.source ?? 'user',
    statusUpdatedAt: o.statusAt ?? null,
    statusUpdatedBy: o.statusAt ? (o.statusBy ?? 'user') : null,
    createdAt: o.createdAt ?? null,
  }
}

/** Service details arguments, shared by house_action complete and record_house_service (rules in `house.ts`). */
const SERVICE_PROPERTIES = {
  vendor_id: { type: 'string', description: 'Who did it: a Vendor id from get_home_profile (its name is stored). Not with done_by.' },
  done_by: { type: ['string', 'null'], description: 'Who did it, by name (max 200), for someone not in the Vendors; null = the user did it themselves. Not with vendor_id.' },
  cost: { type: ['number', 'null'], description: 'What it cost in dollars, 0 to 1000000 with at most 2 decimal places; null clears it' },
  visit_notes: { type: ['string', 'null'], description: "Notes on this visit (max 5000), separate from the job's notes; null clears them" },
}
const TOOLS = [
  {
    name: 'add_summary',
    description:
      "Add one item to the user's daily brief on the Today screen. Keep it to a single short sentence that says what needs attention. The user checks items off when they no longer need them, so call get_today first and do not re-add anything listed under summaries or completedSummaries. For a time-limited question, include decision. This needs both add_summary and get_today on this key. Only the issuing key can read the question and its outcome. Only the user can answer, dismiss or snooze. Retry the same payload with the same request_key to recover its ID, even after expiry while retained. Use a fresh request_key for a different question.",
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', maxLength: 500, description: 'The brief item or question, one short sentence.' },
        decision: {
          type: 'object',
          description: 'Use a fresh request key. Give options in order with unique IDs and distinct labels (ignoring case and repeated whitespace). Questions appear immediately, independent of date.',
          properties: {
            request_key: { type: 'string', pattern: DECISION_IDENTIFIER.source },
            choices: {
              type: 'array', minItems: MIN_CHOICES, maxItems: MAX_CHOICES,
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string', pattern: DECISION_IDENTIFIER.source },
                  label: { type: 'string', minLength: 1, maxLength: MAX_LABEL_LENGTH, description: 'Plain text.' },
                },
                required: ['id', 'label'], additionalProperties: false,
              },
            },
            expires_at: { type: 'string', description: 'Future ISO timestamp with Z or an offset, at most seven days away.' },
          },
          required: ['request_key', 'choices', 'expires_at'], additionalProperties: false,
        },
        date: { type: 'string', description: 'YYYY-MM-DD. Defaults to today.' },
        links: {
          type: 'array',
          maxItems: 3,
          description:
            'Optional buttons under the item that open a page or app, e.g. [{"label": "Open inbox", "url": "https://mail.google.com"}]. Labels are short (max 30 characters); URLs are https, http or mailto.',
          items: {
            type: 'object',
            properties: { label: { type: 'string' }, url: { type: 'string' } },
            required: ['label', 'url'],
            additionalProperties: false,
          },
        },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_task',
    description:
      "Add a task to the user's task list. It is tagged with your agent name so the user can see where it came from. For something recurring, pass `repeat`: only one occurrence exists at a time and completing it schedules the next, so add a recurring task once, not once per occurrence. Give it a `category` when one fits, reusing one from `taskCategories` in get_today where possible.",
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: 'What needs doing.' },
        due: { type: 'string', description: 'YYYY-MM-DD. Omit for no due date.' },
        due_time: {
          type: 'string',
          description: 'Optional time it is due, "HH:MM" 24-hour in the user\'s timezone (America/New_York), e.g. "17:30". Needs `due`.',
        },
        remind_minutes_before: {
          type: 'integer',
          minimum: 0,
          maximum: MAX_REMIND_BEFORE,
          description: 'Optional push notification this many minutes before due_time (0 = at the time, 1440 = the day before). Needs due_time. Use this or remind_at, not both.',
        },
        remind_at: {
          type: 'string',
          description: 'Optional push notification at this "HH:MM" (24-hour) on the due date, e.g. "08:00". Needs due_time. Use this or remind_minutes_before, not both.',
        },
        note: { type: 'string', description: 'A few words shown under the title in lists, e.g. "3 emails" (max 100).' },
        notes: {
          type: 'string',
          description: 'Longer notes: details, steps, links (max 2000). Shown in the task\'s Notes. (Older name: description.)',
        },
        priority: { type: 'string', enum: ['low', 'normal', 'high'], description: 'Defaults to normal.' },
        category: {
          type: 'string',
          description: `Optional. One short category, e.g. "Home", "Work", "Errands" (at most ${CATEGORY_MAX} characters). Reuse an existing one from get_today's taskCategories when it fits; one that differs only in capitalisation is matched to the existing spelling.`,
        },
        repeat: {
          type: 'string',
          description:
            'Optional. How it repeats, in plain English ("every 2 weeks on Monday", "every month on the last Friday") or as an RFC 5545 RRULE ("FREQ=MONTHLY;BYDAY=-1FR", "FREQ=YEARLY;BYMONTH=5;BYDAY=2SU", "FREQ=DAILY;COUNT=10"). Daily, weekly, monthly or yearly; dates only, no times. Without `due`, the first occurrence from today is used.',
        },
        repeat_from: {
          type: 'string',
          enum: ['due', 'done'],
          description:
            '"due" (default): a fixed schedule. "done": counted from when the user completes it, e.g. repeat "every 3 months" for an oil change.',
        },
        waiting_on: {
          type: 'string',
          description: `Optional. Adds the task as already started and waiting on someone else: who or what, e.g. "Mike" or "the insurer" (at most ${WAITING_ON_MAX} characters). Waiting tasks sit in the user's Waiting list instead of Today, with due-time reminders paused.`,
        },
        follow_up: {
          type: 'string',
          description: 'Optional, with waiting_on: YYYY-MM-DD to follow up if nobody has got back by then. On that day the task comes back to Today and the user gets a notification.',
        },
      },
      required: ['title'],
      additionalProperties: false,
    },
  },
  {
    name: 'add_note',
    description:
      "Add a note to the Notes screen of the user's app: something worth keeping that isn't a task or a brief item, such as a reference, an idea, a summary of a thread, or details to look at later. Each note shows as its own card, tagged with your agent name, and stays until the user deletes it; the user can turn one into a task. Web addresses in the text become links.",
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: `The note itself; line breaks are kept (max ${NOTE_TEXT_MAX} characters).` },
        title: { type: 'string', description: `Optional short heading shown above the text (max ${NOTE_TITLE_MAX} characters).` },
      },
      required: ['text'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_research_requests',
    description:
      "List the research the user is waiting for, oldest first. `notes`: notes they switched Research on for on the Notes screen of their app; look into each one (what the note asks or is about), then post what you found with post_research. A note leaves this list once it has findings. `followUps`: questions the user asked about findings already posted; each comes with its note, the findings and earlier questions and answers. Answer each with post_research, passing its note_id and follow_up_id, and the answer as `findings`. A question leaves this list once it's answered.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'post_research',
    description:
      `Post your research findings on a note from get_research_requests. They show under the note in the user's app, tagged with your agent name, and replace any earlier findings on it. With follow_up_id, \`findings\` is instead your answer to that follow-up question: it shows under the question and leaves the findings as they are. Write plain text, not Markdown: lead with the answer, keep it short and scannable, use line breaks and "- " bullets, and put source links (full https URLs) on their own lines; they become tappable. The user gets a notification. Max ${FINDINGS_MAX} characters.`,
    inputSchema: {
      type: 'object',
      properties: {
        note_id: { type: 'string', description: 'The note\'s id from get_research_requests.' },
        findings: { type: 'string', description: 'What you found (or your answer to the follow-up question), as plain text with line breaks.' },
        follow_up_id: {
          type: 'string',
          description: 'To answer a follow-up question from get_research_requests `followUps`: its id. Leave out when posting findings.',
        },
      },
      required: ['note_id', 'findings'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_orders',
    description:
      "List the user's outstanding orders from the Orders screen of their app (things bought and not yet delivered), soonest to arrive first, with each one's status, expected arrival (eta, or an eta..etaLatest window), carrier, tracking and order details. `late` is true when the expected day has passed. Call this before add_order so you don't add an order twice, and to find the order_id for update_order. Pass include_done for arrived, returned and cancelled orders too (most recent 50).",
    inputSchema: {
      type: 'object',
      properties: {
        include_done: { type: 'boolean', description: 'Also list done orders (arrived, returned, cancelled) under `done`. Defaults to false.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'add_order',
    description:
      "Add an order to the Orders screen of the user's app, for example from an order confirmation or shipping email. Tagged with your agent name. One order per item or shipment the user would track separately. Refused when the same item from the same store (and order number) is already tracked; update that one with update_order instead. The user gets a push notification for each new order.",
    inputSchema: {
      type: 'object',
      properties: ORDER_PROPERTIES,
      required: ['item'],
      additionalProperties: false,
    },
  },
  {
    name: 'update_order',
    description:
      "Change an order on the Orders screen, e.g. when a shipping or delivery email arrives: set status (shipped, out_for_delivery, delayed, arrived …), a new eta, or tracking details. Only the fields you pass change; pass \"\" (or null) to clear one, except item and status. Get the order_id from get_orders. A new status sends the user a push notification, so set it only when it really changed.",
    inputSchema: {
      type: 'object',
      properties: { order_id: { type: 'string', description: 'The order’s id from get_orders.' }, ...ORDER_PROPERTIES },
      required: ['order_id'],
      additionalProperties: false,
    },
  },
  {
    name: 'get_house',
    description: `Read House maintenance jobs, including current occurrence, schedule, archive state and retained service history. Use IDs from this result for changes. Each job has a \`status\` from its current occurrence's due date (today in the user's timezone): \`overdue\` (due before today; \`daysOverdue\` says by how many days), \`due_today\`, \`due_soon\` (due 1 to ${DUE_SOON_DAYS} days ahead, always that window), \`later\` (further out), or \`needs_scheduling\` (no due date yet: it is not overdue, so ask the user for a date instead of reminding them to do it). \`daysUntilDue\` counts days until a dated job is due (0 = today). A job whose next occurrence is waiting on a retry has \`pending: true\` and status null. Pass \`within_days\` to get only jobs that need attention: not archived and overdue, due today, due within that many days, needing scheduling, or pending a retry. Without it every job is returned, archived ones included. Each history entry carries \`service\`: \`{ doneBy, vendorId, cost, visitNotes }\` (doneBy is the name of who did it as stored then, or "user" when the user did it; vendorId the Vendor picked then, which may since have been removed; cost in dollars; null = not recorded). Change it with record_house_service. Each job also carries \`booking\` (its current occurrence's booking, null when none: \`{ state: "to_book" | "booked", booker: "agent" | "user", vendor: { id, name, phone } | null, appointment: { date, time } | null (set once booked: the due date and time), changedBy (the agent that last changed it, or "user" when the user did in the app), changedAt }\`; jobs whose booking has booker "agent" and state "to_book" are yours to book) and \`waiting\` (null, or \`{ on, since, followUp }\`: who it is waiting on, when that started and the day to follow up). Change them with book_house.`,
    inputSchema: { type: 'object', properties: {
      within_days: { type: 'integer', minimum: 0, maximum: 365, description: 'Only jobs that are overdue, due within this many days, needing a date, or pending a retry (archived jobs left out). E.g. 14 for a weekly check.' },
    }, additionalProperties: false },
  },
  {
    name: 'add_house',
    description: 'Create a House maintenance job. Read get_house first to avoid duplicates. Frequency controls the units for interval; seasonal jobs use an anchor date.',
    inputSchema: { type: 'object', properties: {
      title: { type: 'string' }, area: { type: 'string' }, who: { type: 'string', description: 'DIY or Pro guidance' },
      frequency: { type: 'string', enum: ['Monthly', 'Every 3 months', 'Yearly', 'Every few years', 'Spring', 'Fall'] },
      description: { type: 'string', description: 'Instructions' }, notes: { type: 'string' }, due: { type: ['string', 'null'] },
      last_done: { type: ['string', 'null'] }, interval: { type: ['integer', 'null'], description: 'Months for monthly jobs; years otherwise' }, anchor: { type: ['string', 'null'] },
    }, required: ['title', 'area', 'who', 'frequency'], additionalProperties: false },
  },
  {
    name: 'update_house',
    description: 'Update only supplied editable fields of a current House item. Use get_house first. Null clears dates or an optional interval; last_done is available only before history exists. who (DIY or Pro) changes who usually does the job: the current occurrence and the ones after it, never completed history.',
    inputSchema: { type: 'object', properties: {
      id: { type: 'string' }, title: { type: 'string' }, description: { type: 'string' }, notes: { type: 'string' }, who: { type: 'string', enum: ['DIY', 'Pro'] },
      due: { type: ['string', 'null'] }, last_done: { type: ['string', 'null'] }, interval: { type: ['integer', 'null'] }, anchor: { type: ['string', 'null'] },
    }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'house_action',
    description: "Complete a maintenance job using its exact current occurrence ID, undo a completion, archive, restore, or retry its next occurrence. Undo requires the exact completion ID. Completion dates cannot be in the future. complete also takes the visit's Service details, saved with the completion: who did it (vendor_id for a Vendor from get_home_profile, whose name is stored; or done_by with a name; done_by null = the user did it themselves), cost and visit_notes. Who did it left out defaults as in the app: the job's usual Vendor when the job is Pro, else the user. These fields are refused with any other action; use record_house_service to change them later.",
    inputSchema: { type: 'object', properties: {
      id: { type: 'string' }, action: { type: 'string', enum: ['complete', 'undo', 'archive', 'restore', 'retry'] }, completed_on: { type: 'string', description: 'Completion date YYYY-MM-DD; defaults to today' },
      ...SERVICE_PROPERTIES,
    }, required: ['id', 'action'], additionalProperties: false },
  },
  {
    name: 'postpone_house',
    description: "Postpone a House job: move its current occurrence's due date later without recording it as done. Give either days (1 to 365, counted from the current due date) or a date after the current due date. The anchor and repeat rule are unchanged, so the occurrence after it is scheduled as before. A job with no due date (set one with update_house) and an archived job are refused. `booking_cleared` says whether a booking was cleared.",
    inputSchema: { type: 'object', properties: {
      id: { type: 'string', description: 'The job ID or its current occurrence ID from get_house' },
      days: { type: 'integer', minimum: 1, maximum: 365 }, date: { type: 'string', description: 'New due date YYYY-MM-DD' },
    }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'get_home_profile',
    description: "Read the user's Home profile: facts about their house (furnace filter size, water heater model and install year, whether there's a fireplace …), grouped by area (the same areas as House jobs). Each fact has its id, label, value, area and addedBy (the agent that added it, or \"user\"). Read this before guessing any equipment detail, size or model, and use the ids here to edit or remove a fact with save_home_fact. Also returns `vendors`: the companies and people the user hires, by name, each with id, name, phone, email, services (what they do), notes, addedBy and `jobs` (the House jobs that usually use it: id, title, archived). Use those ids with save_vendor.",
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'save_home_fact',
    description: "Save a fact about the user's house to their Home profile (shown in House > Home, tagged with your agent name). Whenever the user states one (\"the furnace filter is 16x25x1\", \"we have a gas fireplace\"), save it so no one has to guess later. Read get_home_profile first. Without id: adds a fact (label, value and area all required). With id: edits that fact; only the fields you pass change. With id and remove: true: removes it. A fact with the same label in the same area (ignoring case) is refused with the existing fact's id: edit that one instead of adding a second.",
    inputSchema: { type: 'object', properties: {
      id: { type: 'string', description: 'A fact id from get_home_profile, to edit or remove that fact. Leave out to add one.' },
      label: { type: 'string', description: `What the fact is about, e.g. "Furnace filter size" (max ${HOME_FACT_LABEL_MAX} characters).` },
      value: { type: 'string', description: `The fact, e.g. "16×25×1"; "Yes" or "No" for yes/no facts (max ${HOME_FACT_VALUE_MAX}).` },
      area: { type: 'string', description: `Where it's filed (max ${HOME_FACT_AREA_MAX}): a House job area from get_house when one fits, e.g. "Heating & cooling". An area that differs from an existing one only by case takes the existing spelling.` },
      remove: { type: 'boolean', enum: [true], description: 'true with id (and nothing else) removes the fact.' },
    }, additionalProperties: false },
  },
  {
    name: 'save_vendor',
    description: "Save a company or person the user hires for the house (a Vendor, shown in House > Home, tagged with your agent name) and say which House jobs usually use it. Whenever the user mentions one (\"Lawn Doctor does the lawn, 555-123-4567\"), save it. Read get_home_profile first: it lists the Vendors with their ids and jobs. Without id: adds a Vendor (name required). With id: edits it; only the fields you pass change, and \"\" or null clears an optional one. With id and remove: true: removes it and clears it from every job that used it. usual_for makes this the usual Vendor of those jobs (replacing any other); clear_usual_for takes it off those jobs. A Vendor with the same name (ignoring case) is refused with the existing Vendor's id: edit that one instead of adding a second.",
    inputSchema: { type: 'object', properties: {
      id: { type: 'string', description: 'A Vendor id from get_home_profile, to edit or remove that Vendor. Leave out to add one.' },
      name: { type: 'string', description: `The company or person, e.g. "Lawn Doctor" (max ${VENDOR_NAME_MAX} characters).` },
      phone: { type: ['string', 'null'], description: `A phone number, e.g. "(555) 123-4567", optionally with an extension "x12" (max ${VENDOR_PHONE_MAX}).` },
      email: { type: ['string', 'null'], description: `An email address (max ${VENDOR_EMAIL_MAX}).` },
      services: { type: ['string', 'null'], description: `What they do, e.g. "Lawn care, aeration" (max ${VENDOR_SERVICES_MAX}).` },
      notes: { type: ['string', 'null'], description: `Anything else worth keeping (max ${VENDOR_NOTES_MAX}).` },
      usual_for: { type: 'array', items: { type: 'string' }, description: 'House job ids (or their current occurrence ids) from get_house to make this their usual Vendor.' },
      clear_usual_for: { type: 'array', items: { type: 'string' }, description: 'House job ids whose usual Vendor is this one, to clear it. Jobs that use a different Vendor are left alone.' },
      remove: { type: 'boolean', enum: [true], description: 'true with id (and nothing else) removes the Vendor.' },
    }, additionalProperties: false },
  },
  {
    name: 'record_house_service',
    description: "Set the Service details on a completed House entry (an id from a job's history in get_house, including initial last-done entries and archived jobs): who did it (vendor_id or done_by; done_by null = the user did it themselves), cost and visit_notes. Only the fields you pass change; null clears one. Use it when an invoice or receipt arrives after the job was marked done. The open occurrence is refused: pass the details to house_action complete instead. Returns the job and the changed entry.",
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: "A completed entry's id from a job's history in get_house" }, ...SERVICE_PROPERTIES }, required: ['id'], additionalProperties: false },
  },
  {
    name: 'book_house',
    description: "Track booking a House job (its current occurrence) with a Vendor. Mark a job to_book only after the user has said yes to booking it: before that, record nothing (no \"needs approval\" state). state to_book: someone needs to arrange it; booker (\"agent\" = you are arranging it, the default; \"user\" = the user is), vendor_id (a Vendor from get_home_profile; left out keeps the booked Vendor, else the job's usual Vendor; null = none), and optionally waiting_on (who you are waiting to hear back from, e.g. the Vendor's name, max 60; null = no longer waiting) with follow_up (YYYY-MM-DD, the day to chase it; needs waiting_on), all saved in one write. state booked: the appointment is arranged; date (YYYY-MM-DD, today or later) and time (HH:MM, 24-hour, the user's timezone) are required and become the job's due date and time; booking ends any waiting; vendor_id and booker as for to_book. state clear: removes the booking and its time, keeping the date. A booker left out is you. Every change records you as who last changed it (booking.changedBy). Archived jobs, unknown Vendors and past appointment dates are refused. Moving a booked job's date (postpone_house, update_house due) clears the booking. Returns the job, with `booking` and `waiting` as in get_house.",
    inputSchema: { type: 'object', properties: {
      id: { type: 'string', description: 'The job ID or its current occurrence ID from get_house' },
      state: { type: 'string', enum: ['to_book', 'booked', 'clear'] },
      booker: { type: 'string', enum: ['agent', 'user'], description: 'Who arranges it; left out = agent' },
      vendor_id: { type: ['string', 'null'], description: 'A Vendor id from get_home_profile; null = no Vendor' },
      date: { type: 'string', description: 'booked only: the appointment day, YYYY-MM-DD' },
      time: { type: 'string', description: 'booked only: the appointment time, HH:MM (24-hour)' },
      waiting_on: { type: ['string', 'null'], description: 'to_book only: who the job is waiting on (max 60); null = no longer waiting' },
      follow_up: { type: 'string', description: 'to_book only, with waiting_on: the day to follow up, YYYY-MM-DD' },
    }, required: ['id', 'state'], additionalProperties: false },
  },
  {
    name: 'get_today',
    description:
      "Get today's brief, the user's open tasks that are overdue or due today, and tasks waiting on someone else (`waiting`, with who and since when; e.g. tell the user when a reply they're waiting for arrives). `summaries` are brief items still on screen. `completedSummaries` are items the user already checked off because they no longer need them (or turned into a task, marked `movedToTask`), so never add those again. A summary with `snoozedUntil` is hidden until then but still on the brief; don't re-add it. Use this to avoid duplicating anything. The separate decisions list covers this key only, newest activity first, regardless of date. It includes pending or snoozed questions and the last seven days of answered, dismissed or expired results. Each has id, requestKey, text, choices, expiresAt and status. Only snoozed has snoozedUntil. Wait until then for the same question to return to pending with its original deadline. Only answered has choiceId, choiceLabel and answeredAt. Reads repeat. A choice records a preference only. An explicit Skip is an answer. Neither dismissal nor silence gives permission to act. Track processed IDs and recheck availability and deadlines before acting.",
    inputSchema: {
      type: 'object',
      properties: { date: { type: 'string', description: 'YYYY-MM-DD. Defaults to today.' } },
      additionalProperties: false,
    },
  },
  {
    name: 'publish_briefing',
    description:
      "Publish an HTML briefing (a news digest, report and so on) to the Briefings tab of the user's app. Send one complete, self-contained HTML document: inline CSS and scripts, images as https or data: URLs. Inside the app the page cannot make network requests (fetch, XHR) and links open in the browser. Briefings are kept for 3 days. Give each one a `category`: the app files briefings under a tab per category. To publish a corrected version of a briefing, pass the same `key` again and it replaces the earlier one.",
    inputSchema: {
      type: 'object',
      properties: {
        html: { type: 'string', description: `The full HTML document, at most ${MAX_BRIEFING_BYTES / 1000} KB.` },
        title: { type: 'string', description: "Shown in the list. Defaults to the page's <title>." },
        category: {
          type: 'string',
          enum: BRIEFING_CATEGORIES.map((c) => c.id),
          description:
            'Which tab the briefing goes under: news (current events, markets), film (movies, trailers, box office), social (social media trends, X), personal (the user\'s own life: money, health, family, plans).',
        },
        key: {
          type: 'string',
          description: 'Optional. Publishing again with the same key replaces that briefing instead of adding another, e.g. "news-2026-10-21-evening".',
        },
      },
      required: ['html', 'category'],
      additionalProperties: false,
    },
  },
  {
    name: 'record_balance',
    description: `Record the balance of one of the user's Net worth accounts (investment, bank, the house, a loan or mortgage) on a day, tagged with your agent name. Record only a figure the user gave you or one you read from a statement, never an estimate. Call it with no arguments first: that records nothing and lists the open accounts (id, name, kind, heldAt, lastUpdated = the date of the latest balance or null for none yet, outOfDate). It never shows amounts. To record, pass account (an id from that list, or the name exactly, ignoring case), amount in dollars (a debt as the positive amount owed) and optionally date (default today). One balance per account per day: recording again that day replaces it (the result says replaced). An amount more than ${SWING_SHARE * 100}% and more than ${formatMoney(SWING_FLOOR)} away from the account's balance around that date is refused as a likely typo; if the user confirms the figure, send the same call again with confirm: true. A closed account (not in the list) is refused for days on or after its closing day, but its name still records a balance for an earlier day, to fill in its history. This tool can't add, rename, close or delete accounts: the user does that in the app.`,
    inputSchema: {
      type: 'object',
      properties: {
        account: { type: 'string', description: 'An account id from the list, or its name exactly (ignoring case), e.g. "Fidelity 401k".' },
        amount: { type: ['number', 'string'], description: `Dollars, 0 to ${BALANCE_MAX.toLocaleString('en-US')}, at most 2 decimal places, e.g. 268400.5 or "$268,400.50". A debt is entered as the positive amount owed.` },
        date: { type: 'string', description: 'YYYY-MM-DD, today or earlier (e.g. a statement date). Defaults to today.' },
        confirm: { type: 'boolean', description: 'true to record an amount the swing check refused, once the user has confirmed it.' },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'get_net_worth',
    description: `Read the user's Net worth (what they own minus what they owe) as of today, in dollars. Read-only: it changes nothing. Returns asOf, startDate (the configured history start date, YYYY-MM-DD, or null when unset), netWorth (assets minus debts), assets, debts, byKind (the total per kind of account: retirement, investments, cash, property, debt; a debt as the positive amount owed), accounts (each open account: id, name, kind, heldAt, balance and date = its latest balance on or before today, null for none yet, recordedBy = the agent that recorded it or "user", outOfDate = its latest balance is older than its update rhythm), closedAccounts (id, name, kind, heldAt, closedOn; they count as nothing from that day) and history (netWorth at each month end, oldest first, for the last months month ends; none before startDate or the first balance). The totals add up from the accounts. With holdings: true, each open account also has holdings: { date, items: [{ name, symbol, quantity, price, value, costBasis }] } from its newest balance read from a Fidelity positions file, largest value first, missing values null, or null when it has none. Holdings are as of the day given (when the file was downloaded), not live prices; the account's balance may be newer. These are private figures: share them only with the user.`,
    inputSchema: {
      type: 'object',
      properties: {
        months: { type: 'integer', minimum: 1, maximum: MONTHS_MAX, description: `How many month ends of history, 1 to ${MONTHS_MAX}. Defaults to ${MONTHS_DEFAULT}.` },
        holdings: { type: 'boolean', description: 'true to add each open account\'s newest holdings (what it held on that day). Defaults to false.' },
      },
      additionalProperties: false,
    },
  },
]

// The named entities likely in a title; anything else is left as written.
const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  mdash: '—', ndash: '–', middot: '·', bull: '•', hellip: '…',
  lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
}

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code[0] === '#') {
      const n = code[1].toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : Number(code.slice(1))
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match
    }
    return ENTITIES[code.toLowerCase()] ?? match
  })
}

/** The document's <title>, as plain text. */
export function htmlTitle(html: string): string | undefined {
  const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)
  const title = match ? decodeEntities(match[1]).replace(/\s+/g, ' ').trim() : ''
  return title || undefined
}

const DATE = /^\d{4}-\d{2}-\d{2}$/

function isDate(value: unknown): value is string {
  if (typeof value !== 'string' || !DATE.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value)
}

class ToolError extends Error {}

function priority(value: unknown): Priority | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (value !== 'low' && value !== 'normal' && value !== 'high') throw new ToolError('priority must be low, normal or high')
  return value
}

function text(value: unknown, field: string, max: number, required: boolean): string | undefined {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ToolError(`${field} is required`)
    return undefined
  }
  if (typeof value !== 'string') throw new ToolError(`${field} must be a string`)
  const trimmed = value.trim()
  if (!trimmed && required) throw new ToolError(`${field} is required`)
  if (trimmed.length > max) throw new ToolError(`${field} must be at most ${max} characters`)
  return trimmed || undefined
}

function links(value: unknown): BriefLink[] | undefined {
  if (value === undefined || value === null) return undefined
  if (!Array.isArray(value)) throw new ToolError('links must be an array of {label, url}')
  if (value.length > 3) throw new ToolError('links can have at most 3 items')
  return value.map((item, i) => {
    if (typeof item !== 'object' || item === null) throw new ToolError(`links[${i}] must be {label, url}`)
    const { label, url } = item as Record<string, unknown>
    const text = (v: unknown, field: string, max: number) => {
      if (typeof v !== 'string' || !v.trim()) throw new ToolError(`links[${i}].${field} is required`)
      if (v.trim().length > max) throw new ToolError(`links[${i}].${field} must be at most ${max} characters`)
      return v.trim()
    }
    const href = text(url, 'url', 2000)
    if (!/^(https?:\/\/|mailto:)\S+$/i.test(href)) throw new ToolError(`links[${i}].url must start with https://, http:// or mailto:`)
    return { label: text(label, 'label', 30), url: href }
  })
}

function date(value: unknown, field: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined
  if (!isDate(value)) throw new ToolError(`${field} must be a valid date in YYYY-MM-DD format`)
  return value
}

/** due_time and a reminder, checked: a time needs a date, a reminder needs a time, and only one kind of reminder. */
function timeAndReminder(args: Record<string, unknown>, due: string | undefined): Pick<TaskInput, 'dueTime' | 'remindBefore' | 'remindAt'> {
  const given = (v: unknown) => v !== undefined && v !== null && v !== ''
  if (!given(args.due_time)) {
    if (given(args.remind_minutes_before) || given(args.remind_at)) throw new ToolError('A reminder needs due_time')
    return {}
  }
  const dueTime = cleanTime(args.due_time)
  if (!dueTime) throw new ToolError('due_time must be "HH:MM" in 24-hour time, e.g. "17:30"')
  if (!due) throw new ToolError('due_time needs due (the date)')
  if (given(args.remind_minutes_before) && given(args.remind_at)) {
    throw new ToolError('Give remind_minutes_before or remind_at, not both')
  }
  if (given(args.remind_minutes_before)) {
    const m = args.remind_minutes_before
    if (typeof m !== 'number' || !Number.isInteger(m) || m < 0 || m > MAX_REMIND_BEFORE) {
      throw new ToolError(`remind_minutes_before must be a whole number from 0 to ${MAX_REMIND_BEFORE}`)
    }
    return { dueTime, remindBefore: m }
  }
  if (given(args.remind_at)) {
    const at = cleanTime(args.remind_at)
    if (!at) throw new ToolError('remind_at must be "HH:MM" in 24-hour time, e.g. "08:00"')
    return { dueTime, remindAt: at }
  }
  return { dueTime }
}

function repeat(
  args: Record<string, unknown>,
  due: string | undefined,
  today: string,
): Pick<TaskInput, 'repeat' | 'repeatFrom' | 'due'> {
  const given = text(args.repeat, 'repeat', 500, false)
  const from = args.repeat_from ?? 'due'
  if (from !== 'due' && from !== 'done') throw new ToolError('repeat_from must be due or done')
  if (!given) {
    if (args.repeat_from !== undefined) throw new ToolError('repeat_from needs repeat')
    return {}
  }
  try {
    const anchor = due ?? today
    const rule = from === 'due' ? pinRule(parseRule(given), anchor) : parseRule(given)
    const first = firstOnOrAfter(rule, anchor)
    if (!first) throw new RepeatError('This rule never happens (or has already ended).')
    // Counted from completion: the first one is due when asked (or today); later ones follow from when it's done.
    return { repeat: rule, repeatFrom: from, due: due ?? (from === 'done' ? anchor : first) }
  } catch (err) {
    if (err instanceof RepeatError) throw new ToolError(`repeat: ${err.message}`)
    throw err
  }
}

async function callTool(store: Store, agent: Caller, name: string, args: Record<string, unknown>): Promise<unknown> {
  switch (name) {
    case 'get_house': return readHouse(store.maintenance, args, store.today(), await store.vendors.list())
    case 'add_house': return { job: await createHouse(store.maintenance, args, store.today(), agent.name) }
    case 'update_house': {
      const id = text(args.id, 'id', 200, true)!
      const { id: _id, ...fields } = args
      return { job: await updateHouse(store.maintenance, id, fields, store.today(), await store.vendors.list()) }
    }
    case 'house_action': {
      validateKeys(args, ['id', 'action', 'completed_on', ...SERVICE_FIELDS])
      const id = text(args.id, 'id', 200, true)!
      const action = text(args.action, 'action', 30, true)!
      if (args.completed_on !== undefined && action !== 'complete') throw new ToolError('completed_on is only valid for complete')
      const { id: _id, action: _action, completed_on: _on, ...service } = args
      return { job: await houseAction(store.maintenance, id, action, date(args.completed_on, 'completed_on'), store.today(), await store.vendors.list(), service) }
    }
    case 'record_house_service': {
      const id = text(args.id, 'id', 200, true)!
      const { id: _id, ...fields } = args
      return recordHouseService(store.maintenance, id, fields, store.today(), await store.vendors.list())
    }
    case 'book_house': {
      const id = text(args.id, 'id', 200, true)!
      const { id: _id, ...fields } = args
      return { job: await bookHouse(store.maintenance, id, fields, store.today(), await store.vendors.list(), agent.name) }
    }
    case 'postpone_house': {
      const id = text(args.id, 'id', 200, true)!
      const { id: _id, ...fields } = args
      const { job, bookingCleared } = await postponeHouse(store.maintenance, id, fields, store.today(), await store.vendors.list())
      return { job, booking_cleared: bookingCleared }
    }
    case 'get_home_profile': return readHomeProfile(store.homeFacts, store.vendors, store.maintenance, args)
    case 'save_home_fact': return saveHomeFact(store.homeFacts, store.maintenance, args, agent.name)
    case 'save_vendor': return saveVendor(store.vendors, store.maintenance, args, agent.name)
    case 'record_balance': return recordBalanceTool(store.netWorth, args, store.today(), agent.name)
    case 'get_net_worth': return getNetWorthTool(store.netWorth, args, store.today())
    case 'add_summary': {
      const summaryText = text(args.text, 'text', 500, true)!
      const requestDate = date(args.date, 'date')
      if (args.decision !== undefined) {
        if (!agent.scopes.includes('get_today')) throw new ToolError('A decision requires both add_summary and get_today')
        if (Object.keys(args).some(key => !['text', 'links', 'date', 'decision'].includes(key))) {
          throw new ToolError('Only text, links and date may accompany a decision')
        }
        const request = decisionRequest(args.decision)
        const id = agent.decisionId(request.requestKey)
        return postDecision(store.decisions, {
          ...request, id, requestDate, source: agent.name, text: summaryText, links: links(args.links),
        })
      }
      const day = requestDate ?? store.today()
      const { id } = await store.addSummary({ date: day, source: agent.name, text: summaryText, links: links(args.links) })
      return { id, date: day, source: agent.name }
    }
    case 'add_task': {
      const input: TaskInput = {
        title: text(args.title, 'title', 200, true)!,
        due: date(args.due, 'due'),
        note: text(args.note, 'note', 100, false),
        // `description` is the older name for notes; still accepted.
        description: text(args.notes ?? args.description, 'notes', 2000, false),
        priority: priority(args.priority),
        ...repeat(args, date(args.due, 'due'), store.today()),
      }
      Object.assign(input, timeAndReminder(args, input.due))
      const category = text(args.category, 'category', CATEGORY_MAX, false)
      if (category) input.category = matchCategory(category, await store.taskCategories())
      const waitingOn = text(args.waiting_on, 'waiting_on', WAITING_ON_MAX, false)
      const followUp = date(args.follow_up, 'follow_up')
      if (followUp && !waitingOn) throw new ToolError('follow_up needs waiting_on')
      if (waitingOn) Object.assign(input, { waitingOn: cleanWaitingOn(waitingOn), followUp })
      const { id } = await store.addTask({ ...input, source: agent.name })
      return {
        id,
        source: agent.name,
        ...(input.category ? { category: input.category } : {}),
        ...(input.waitingOn ? { waitingOn: input.waitingOn } : {}),
      }
    }
    case 'add_note': {
      if (args.text !== undefined && typeof args.text !== 'string') throw new ToolError('text must be a string')
      if (args.title !== undefined && args.title !== null && typeof args.title !== 'string') throw new ToolError('title must be a string')
      const note = checkNote({ title: args.title as string | undefined, text: args.text as string | undefined })
      if (!note.ok) throw new ToolError(note.error)
      const { id } = await store.addNote({ title: note.title, text: note.text, source: agent.name })
      return { id, source: agent.name }
    }
    case 'get_research_requests': {
      const [notes, followUps] = await Promise.all([store.researchNotes(), store.followUps()])
      // Follow-ups can be on notes whose Research switch is now off, so their notes are looked up one by one.
      const asked = [...new Set(followUps.filter((f) => !f.answer).map((f) => f.noteId))]
      const askedNotes = (await Promise.all(asked.map((id) => store.getNote(id)))).filter((n): n is Note => n !== null)
      return {
        notes: researchQueue(notes).map((n) => ({
          id: n.id,
          title: n.title ?? null,
          text: n.text,
          addedBy: n.source ?? 'user',
          createdAt: n.createdAt ?? null,
        })),
        followUps: followUpQueue(askedNotes, followUps).map(({ followUp, note }) => ({
          id: followUp.id,
          noteId: note.id,
          question: followUp.question,
          askedAt: followUp.createdAt ?? null,
          note: { title: note.title ?? null, text: note.text, findings: note.findings ?? null, findingsBy: note.researchSource ?? null },
          earlier: followUpsOf(note.id, followUps)
            .filter((f) => f.answer && (f.createdAt ?? '') <= (followUp.createdAt ?? ''))
            .map((f) => ({ question: f.question, answer: f.answer!, answeredBy: f.answeredBy ?? null })),
        })),
      }
    }
    case 'post_research': {
      const id = text(args.note_id, 'note_id', 100, true)!
      const followUpId = text(args.follow_up_id, 'follow_up_id', 100, false)
      const findings = checkFindings(args.findings)
      if (!findings.ok) throw new ToolError(findings.error)
      if (followUpId) {
        const [followUp, note] = await Promise.all([store.getFollowUp(followUpId), store.getNote(id)])
        const refusal = followUpRefusal(followUp, note, id)
        if (refusal) throw new ToolError(refusal)
        await store.answerFollowUp({ id: followUpId, answer: findings.findings, source: agent.name })
        return { id, followUpId, source: agent.name }
      }
      const refusal = researchRefusal(await store.getNote(id))
      if (refusal) throw new ToolError(refusal)
      await store.postResearch({ id, findings: findings.findings, source: agent.name })
      return { id, source: agent.name }
    }
    case 'get_orders': {
      if (args.include_done !== undefined && args.include_done !== null && typeof args.include_done !== 'boolean') {
        throw new ToolError('include_done must be true or false')
      }
      const all = await store.listOrders()
      const today = store.today()
      const outstanding = outstandingGroups(all).flatMap((g) => g.orders)
      return {
        today,
        outstanding: outstanding.map((o) => ({ ...orderView(o), late: isLate(o, today) })),
        ...(args.include_done ? { done: doneOrders(all).slice(0, 50).map(orderView) } : {}),
      }
    }
    case 'add_order': {
      const input: OrderInput = {}
      for (const [arg, key] of ORDER_ARGS) input[key] = args[arg]
      const check = checkOrder(input)
      if (!check.ok) throw new ToolError(check.error)
      const existing = duplicateOrder(await store.listOrders(), check.fields)
      if (existing) {
        throw new ToolError(
          `That order is already tracked (order_id ${existing.id}, ${statusLabel(existing.status).toLowerCase()}). Use update_order with that order_id to change it.`,
        )
      }
      const { id } = await store.addOrder({ ...check.fields, source: agent.name, statusAt: new Date().toISOString(), statusBy: agent.name })
      return { id, source: agent.name, status: check.fields.status }
    }
    case 'update_order': {
      const id = text(args.order_id, 'order_id', 100, true)!
      const order = await store.getOrder(id)
      if (!order) throw new ToolError('No order with that id')
      const merged: OrderInput = Object.fromEntries(ORDER_FIELDS.map((key) => [key, order[key]]))
      const given = ORDER_ARGS.filter(([arg]) => arg in args)
      if (!given.length) throw new ToolError('Nothing to change: pass at least one field')
      for (const [arg, key] of given) {
        const value = args[arg]
        if ((key === 'item' || key === 'status') && (value === null || value === '')) throw new ToolError(`${arg} can't be cleared`)
        merged[key] = value === null ? undefined : value
      }
      // Clearing the date clears its window too, unless a new end was given.
      if ('eta' in args && !merged.eta && !('eta_latest' in args)) merged.etaLatest = undefined
      const check = checkOrder(merged)
      if (!check.ok) throw new ToolError(check.error)
      // A new status is stamped with the time and this agent, which the notify function pushes.
      const status =
        check.fields.status !== order.status
          ? { at: new Date().toISOString(), by: agent.name }
          : { at: order.statusAt, by: order.statusBy }
      return { order: orderView(await store.updateOrder(id, check.fields, status)) }
    }
    case 'get_today': {
      const [snapshot, rows] = await Promise.all([store.getToday(date(args.date, 'date') ?? store.today()), store.decisions.list()])
      return { ...snapshot, decisions: agentDecisions(rows, agent.decisionId) }
    }
    case 'publish_briefing': {
      if (typeof args.html !== 'string' || !args.html.trim()) throw new ToolError('html is required')
      const html = args.html
      const bytes = new TextEncoder().encode(html).length
      if (bytes > MAX_BRIEFING_BYTES) {
        throw new ToolError(
          `html is ${Math.ceil(bytes / 1000)} KB; the limit is ${MAX_BRIEFING_BYTES / 1000} KB. Shrink it (smaller or fewer embedded images, less inline data) and try again.`,
        )
      }
      const title = text(args.title, 'title', 200, false) ?? htmlTitle(html)?.slice(0, 200) ?? 'Briefing'
      const key = text(args.key, 'key', 100, false)
      const category = typeof args.category === 'string' ? args.category.trim().toLowerCase() : ''
      if (!isBriefingCategory(category)) {
        throw new ToolError(`category is required: one of ${BRIEFING_CATEGORIES.map((c) => c.id).join(', ')}`)
      }
      const { id, replaced } = await store.publishBriefing({ title, html, source: agent.name, category, key })
      return { id, title, category, replaced }
    }
    default:
      throw new Error(`Unknown tool: ${name}`)
  }
}

const rpcResult = (id: JsonRpcRequest['id'], result: unknown) => ({ jsonrpc: '2.0', id, result })
const rpcError = (id: JsonRpcRequest['id'], code: number, message: string) => ({
  jsonrpc: '2.0',
  id: id ?? null,
  error: { code, message },
})

const json = (statusCode: number, body: unknown, extra: Record<string, string> = {}): HttpResponse => ({
  statusCode,
  headers: { ...JSON_HEADERS, ...extra },
  body: JSON.stringify(body),
})

async function handleMessage(store: Store, agent: Caller, msg: JsonRpcRequest): Promise<unknown | null> {
  // Messages without an id are notifications and get no response.
  const isNotification = msg.id === undefined
  switch (msg.method) {
    case 'initialize': {
      const requested = msg.params?.protocolVersion
      const version = typeof requested === 'string' && PROTOCOL_VERSIONS.includes(requested) ? requested : PROTOCOL_VERSIONS[0]
      return rpcResult(msg.id, {
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'command-center', version: '1.0.0' },
        instructions: `You are connected as ${agent.name}. Items you add are tagged with that name.`,
      })
    }
    case 'ping':
      return rpcResult(msg.id, {})
    case 'tools/list':
      return rpcResult(msg.id, { tools: TOOLS.filter((tool) => agent.scopes.includes(tool.name as ToolScope)) })
    case 'tools/call': {
      const name = msg.params?.name
      if (typeof name !== 'string') return rpcError(msg.id, -32602, 'Missing tool name')
      if (!TOOLS.some((t) => t.name === name)) return rpcError(msg.id, -32602, `Unknown tool: ${name}`)
      if (!agent.scopes.includes(name as ToolScope)) return rpcError(msg.id, -32602, 'This key does not allow that tool')
      const args = msg.params?.arguments === undefined ? {} : msg.params.arguments
      if (!isRecord(args)) return rpcError(msg.id, -32602, 'Tool arguments must be an object')
      try {
        const result = await callTool(store, agent, name, args)
        return rpcResult(msg.id, {
          content: [{ type: 'text', text: JSON.stringify(result) }],
          structuredContent: result,
        })
      } catch (err) {
        // Tool failures are reported inside the result so the agent can read and correct them.
        const readable = err instanceof DecisionError || err instanceof ToolError || err instanceof HouseError || err instanceof NetWorthError
        const message = readable ? err.message : 'Internal error'
        if (!readable) {
          // Storage diagnostics can contain private request or row data.
          if (name === 'get_today' || (name === 'add_summary' && args.decision !== undefined)) {
            console.error('Tool call failed', name)
          } else console.error('Tool call failed', name, err)
        }
        return rpcResult(msg.id, { content: [{ type: 'text', text: message }], isError: true })
      }
    }
    default:
      if (isNotification) return null
      return rpcError(msg.id, -32601, `Method not found: ${msg.method}`)
  }
}

function bearerToken(headers: HttpRequest['headers']): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(headers.authorization ?? '')
  return match ? match[1] : null
}

export async function handleRequest(store: Store, req: HttpRequest): Promise<HttpResponse> {
  const token = bearerToken(req.headers)
  let agent: Agent | null
  try {
    // Authentication also consumes the distributed per-key quota, including initialize and malformed requests.
    agent = token ? await store.authenticate(token) : null
  } catch (err) {
    if (err instanceof RateLimitError) return json(429, { error: 'Too many requests' }, { 'retry-after': String(err.retryAfter) })
    return json(503, { error: 'Authentication temporarily unavailable' })
  }
  if (!agent || !token) return json(401, { error: 'Unauthorized' }, { 'www-authenticate': 'Bearer' })
  // Stateless: only POST is supported. Authenticated requests still consume quota for other methods.
  if (req.method !== 'POST') return json(405, { error: 'Method not allowed' }, { allow: 'POST' })
  if (new TextEncoder().encode(req.body).length > MAX_REQUEST_BYTES) return json(413, { error: 'Request body too large' })

  let parsed: unknown
  try {
    parsed = JSON.parse(req.body)
  } catch {
    return json(400, rpcError(null, -32700, 'Parse error'))
  }

  const batch = Array.isArray(parsed)
  const messages = (batch ? parsed : [parsed]) as JsonRpcRequest[]
  if (messages.length === 0 || messages.length > MAX_BATCH_MESSAGES || messages.some((m) =>
    !isRecord(m) || m.jsonrpc !== '2.0' || typeof m.method !== 'string' ||
    (m.params !== undefined && !isRecord(m.params)) ||
    (m.id !== undefined && m.id !== null && typeof m.id !== 'string' && typeof m.id !== 'number'))) {
    return json(400, rpcError(null, -32600, 'Invalid Request'))
  }

  const caller = { ...agent, decisionId: decisionOwner(token) }
  const results: (unknown | null)[] = new Array(messages.length)
  let next = 0
  const worker = async () => {
    while (next < messages.length) {
      const index = next++
      results[index] = await handleMessage(store, caller, messages[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(MAX_CONCURRENT_TOOLS, messages.length) }, worker))
  const responses = results.filter((r) => r !== null)
  // Only notifications in, nothing to return.
  if (responses.length === 0) return { statusCode: 202, headers: {}, body: '' }
  return json(200, batch ? responses : responses[0])
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
