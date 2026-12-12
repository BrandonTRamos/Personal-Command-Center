// Mirrors the Amplify models in AGENTS.md (Task, Summary) so the swap is mechanical.
import type { Booker, BookingState } from '../lib/booking'
import type { RepeatFrom } from '../lib/repeat'

export type Priority = 'low' | 'normal' | 'high'

export type Task = {
  id: string
  title: string
  /** `YYYY-MM-DD`, or null for undated tasks. */
  due: string | null
  /** "HH:MM" (24-hour, local), only with a due date. */
  dueTime?: string
  /** Push reminder this many minutes before `dueTime` (0 = at the time). Only one of this and `remindAt`. */
  remindBefore?: number
  /** Push reminder at this "HH:MM" on the due date. */
  remindAt?: string
  done: boolean
  /** Set when the task is marked done, `YYYY-MM-DD`. */
  doneAt?: string
  /** Free-text secondary line, e.g. "3 emails". Falls back to the due date. */
  note?: string
  /** Who created it when not the user, e.g. "Inbox agent". */
  source?: string
  /** What the task is, in a sentence or two. */
  description?: string
  /** A House Job's notes (its instructions are `description`). An ordinary task's Notes are all in `description`. */
  notes?: string
  /** Tasks created before priorities existed have none and count as normal. */
  priority?: Priority
  /** Free-form, one per task, e.g. "Home" or "Errands" (tidied by `matchCategory` in src/lib/tasks.ts). */
  category?: string
  /** Where the user dragged it in its list: lower first; unset = after those, in the default order. */
  sortOrder?: number
  /** ISO datetime the task was added. */
  createdAt?: string
  /** ISO datetime of the last change. Equal to createdAt until the task is edited. */
  updatedAt?: string
  /** Repeat rule (src/lib/repeat.ts), e.g. "FREQ=WEEKLY;BYDAY=MO". */
  repeat?: string
  repeatFrom?: RepeatFrom
  /** The completed occurrence this one was created from. */
  repeatOf?: string
  /** On a completed occurrence: the next one (set by the task-repeat function). */
  nextId?: string
  /** Stable retained root ID for one home-maintenance job and all its occurrences. */
  maintenanceId?: string
  maintenanceArea?: string
  maintenanceWho?: string
  maintenanceFrequency?: string
  /** The retained root owns this state; open occurrences project it for backend readers. */
  maintenanceArchived?: boolean
  /** Retryable recurrence reconciliation failure, displayed in House. */
  maintenanceError?: string
  /** On a Job's open Occurrence: the Vendor it usually uses. Carried to the next Occurrence; cleared when the Vendor is removed. */
  usualVendorId?: string
  /**
   * Service details, on a completed Occurrence only (src/lib/serviceDetails.ts). Who did it, as the name at the time
   * (unset = Brandon), so removing a Vendor never changes history; with the Vendor's id when one was picked.
   */
  serviceBy?: string
  serviceVendorId?: string
  /** What it cost, in dollars (0 to 1,000,000, cents at most). */
  serviceCost?: number
  /** Notes on the visit, separate from the Job's own notes. */
  serviceNotes?: string
  /**
   * Booking, on a Job's open Occurrence (src/lib/booking.ts): To book or Booked (unset = none). Booked means the due date
   * and due time are the appointment. Never carried to the next Occurrence.
   */
  bookingState?: BookingState
  /** Who is arranging it with the Vendor. */
  booker?: Booker
  /** The Vendor booked (defaults to the usual one); cleared when that Vendor is removed. */
  bookingVendorId?: string
  /** The agent that last changed the booking; unset when Brandon did, in the app (like an Order's statusBy). */
  bookingBy?: string
  /** ISO datetime the booking last changed. */
  bookingAt?: string
  /** ISO datetime it started waiting on someone else; unset when open (src/lib/waiting.ts). Kept once completed. */
  waitingSince?: string
  /** Who or what it's waiting on, e.g. "Mike". */
  waitingOn?: string
  /** While waiting: the day (`YYYY-MM-DD`) to follow up. */
  followUp?: string
}

export type Summary = {
  id: string
  date: string
  source: string
  text: string
  /** ISO datetime the user checked it off. Completed items leave the brief. */
  completedAt?: string
  createdAt?: string
  updatedAt?: string
  /** Buttons the agent attached. */
  links?: BriefLink[]
  /** Hidden until this ISO time, then shown on that day's brief. */
  snoozedUntil?: string
  /** Set when the user turned it into a task. */
  taskId?: string
}

export type Decision = {
  id: string
  source: string
  text: string
  choices: { id: string; label: string }[]
  links?: BriefLink[]
  expiresAt: string
  /** A server-confirmed expiry takes precedence over a slow device clock. */
  expired?: boolean
  createdAt: string
  choiceId?: string | null
  answeredAt?: string | null
  dismissedAt?: string | null
  snoozedUntil?: string | null
  updatedAt?: string
  revision?: number | null
}

export type BriefLink = { label: string; url: string }

/** A note on the Notes screen, the user's or an agent's (MCP add_note). */
export type Note = {
  id: string
  title?: string
  text: string
  /** The agent that added it; unset when the user wrote it. */
  source?: string
  /** Set when the user turned it into a task; it then leaves the Notes screen. */
  taskId?: string
  /** The Research switch: the user wants an agent to research it (MCP get_research_requests). */
  research?: boolean
  /** What the agent found (MCP post_research), shown under the note. */
  findings?: string
  /** The agent that posted the findings. */
  researchSource?: string
  /** ISO datetime the findings were posted. */
  researchedAt?: string
  /**
   * The newest research the user has opened the note to see: the latest of `researchedAt` and its follow-ups'
   * `answeredAt` when the note was last opened (src/lib/notes.ts `newResearch`). Unset = never opened since findings came.
   */
  researchSeenAt?: string
  createdAt?: string
  updatedAt?: string
}

/** A question the user asked about a note's research findings, and the agent's answer once it comes (src/lib/notes.ts). */
export type NoteFollowUp = {
  id: string
  noteId: string
  question: string
  /** Unset while waiting for an agent (MCP get_research_requests / post_research with follow_up_id). */
  answer?: string
  answeredBy?: string
  /** ISO datetime the answer was posted. */
  answeredAt?: string
  /** When it was asked. */
  createdAt?: string
  updatedAt?: string
}

/** Where an order is (src/lib/orders.ts). The first four are outstanding; the rest are done. */
export type OrderStatus = 'ordered' | 'shipped' | 'out_for_delivery' | 'delayed' | 'arrived' | 'returned' | 'cancelled'

/** Something bought and not yet (or recently) delivered, on the Orders screen (More > Orders). */
export type Order = {
  id: string
  /** What was ordered. */
  item: string
  /** Where from, e.g. "Amazon". */
  store?: string
  status: OrderStatus
  /** Expected arrival, `YYYY-MM-DD`; with `etaLatest`, the start of a window. */
  eta?: string
  /** End of an arrival window ("Nov 18 – 20"), `YYYY-MM-DD`. */
  etaLatest?: string
  carrier?: string
  tracking?: string
  /** A tracking page; without one, a link is made from the carrier and tracking number when it's a known carrier. */
  trackingUrl?: string
  orderNumber?: string
  orderUrl?: string
  notes?: string
  /** The agent that added it; unset when the user did. */
  source?: string
  /** When the status last changed (e.g. when it arrived). */
  statusAt?: string
  /** The agent that last set the status; unset when the user did. Agents' changes are pushed (notify function). */
  statusBy?: string
  createdAt?: string
  updatedAt?: string
}

/** One labelled fact in the Home profile (House > Home), filed under a Job area. Rules: src/lib/homeFacts.ts. */
export type HomeFact = {
  id: string
  /** What the fact is about, e.g. "Furnace filter size". */
  label: string
  /** The fact itself, e.g. "16×25×1". Yes/no facts are "Yes" or "No". */
  value: string
  /** The Job area it's filed under, e.g. "Heating & cooling" (spelled like an existing area when it differs only by case). */
  area: string
  /** The agent that added it; unset when Brandon did. */
  source?: string
  createdAt?: string
  updatedAt?: string
}

/** A company or person Brandon hires for home upkeep (House > Home). Rules: src/lib/vendors.ts. */
export type Vendor = {
  id: string
  /** e.g. "Lawn Doctor"; unique ignoring case. */
  name: string
  phone?: string
  email?: string
  /** What they do, e.g. "Lawn care, aeration". */
  services?: string
  notes?: string
  /** The agent that added it; unset when Brandon did. */
  source?: string
  createdAt?: string
  updatedAt?: string
}

/** The one group an Account belongs to (Net worth). Debt Accounts are Debts; the rest are Assets. */
export type AccountKind = 'retirement' | 'investments' | 'cash' | 'property' | 'debt'

/** How often an Account's Balance should be updated, in months; past it the Account is Out of date. */
export type UpdateRhythm = 1 | 3 | 6 | 12

/** One thing with a dollar value that counts toward Net worth (Net worth page). Rules: src/lib/netWorth.ts. */
export type Account = {
  id: string
  /** e.g. "Fidelity 401k"; unique among open Accounts, ignoring case. */
  name: string
  kind: AccountKind
  /** Where it's held, e.g. "Fidelity". */
  heldAt?: string
  /** Its update rhythm; unset = the Kind's default (`rhythmOf`: monthly, every 6 months for Property). */
  updateEvery?: UpdateRhythm
  /** The day it was Closed, `YYYY-MM-DD`; from then on it counts as nothing. Unset (or null) while open. */
  closedOn?: string | null
  createdAt?: string
  updatedAt?: string
}

/**
 * An Account's dollar value on a day; a Debt's is the positive amount owed. One per Account per day: the id is built
 * from the two (`balanceId`), so recording again replaces it on every device.
 */
export type Balance = {
  id: string
  accountId: string
  /** `YYYY-MM-DD`, today in the app's timezone or earlier. */
  date: string
  /** Dollars, 0 to 1,000,000,000, at most 2 decimal places. */
  amount: number
  /** The agent that recorded it; unset when Brandon did. */
  source?: string
  createdAt?: string
  updatedAt?: string
}

/** One thing in an Account on a day, as Fidelity's positions file listed it (a fund, stock, coin, cash or pending activity). */
export type Holding = {
  /** Fidelity's description ("FIDELITY 500 INDEX FUND"), or "Pending activity". */
  name: string
  /** Without Fidelity's trailing `*` marks (SPAXX** → SPAXX); '' when it has none. */
  symbol: string
  quantity: number | null
  price: number | null
  /** Dollars; may be negative for a single Holding (pending activity, a debit balance). Null when unreadable. */
  value: number | null
  costBasis: number | null
}

/**
 * An Account's Holdings on one day, from one Fidelity file. Its id is that day's Balance's (`balanceId`), and it counts
 * only while that Balance is still the file's, for the same amount (`holdingsCount` in src/lib/holdings.ts).
 */
export type HoldingsRecord = {
  id: string
  accountId: string
  /** `YYYY-MM-DD`, the Balance's day. */
  date: string
  /** What the Holdings add up to, in dollars: the Balance the file recorded. */
  total: number
  holdings: Holding[]
  createdAt?: string
  updatedAt?: string
}

/**
 * A remembered choice for one Fidelity account in the positions file: the Account its Balances go to, or (issue 02)
 * that it's ignored. One per Fidelity account number. Rules: src/lib/fidelityUpload.ts.
 */
export type FidelityLink = {
  /** Fidelity's account number, in full. Never shown unmasked, searched, logged or given to an agent. */
  id: string
  /** The Account it goes to; unset when ignored. A link to a deleted Account counts as no link. */
  accountId?: string
  /** Left out of the review for good (issue 02). */
  ignored?: boolean
  /** Fidelity's name for the account, refreshed on each upload. */
  name: string
  createdAt?: string
  updatedAt?: string
}

/** Single shared row (id "default") for Net worth settings (src/lib/netWorthSettings.ts). */
export type NetWorthSettings = {
  id: string
  /** Earliest day shown in the chart, change line and agent history (`YYYY-MM-DD`), or null for the first Balance. */
  startDate: string | null
  createdAt?: string
  updatedAt?: string
}

/** An HTML briefing an agent published. The page itself is loaded separately (useBriefings `load`). */
export type Briefing = {
  id: string
  title: string
  /** The agent that published it. */
  source: string
  /** ISO datetime. */
  publishedAt: string
  /** ISO datetime the user first opened it. */
  readAt?: string
  /** "news", "film", "social" or "personal" (BRIEFING_CATEGORIES in src/lib/briefings.ts); none on older ones. */
  category?: string
}

/** What the add-task sheet hands back. */
export type NewTask = {
  title: string
  /** `YYYY-MM-DD`, or null for undated. */
  due: string | null
  dueTime?: string
  remindBefore?: number
  remindAt?: string
  description?: string
  priority?: Priority
  category?: string
  repeat?: string
  repeatFrom?: RepeatFrom
  /** Who it came from when not the user, e.g. the agent behind a brief item turned into a task. */
  source?: string
}

/** What the task detail sheet hands back. Empty strings clear a text field. */
export type TaskPatch = {
  title: string
  /** `YYYY-MM-DD`, or null for undated. */
  due: string | null
  /** "HH:MM", or null for no time (which also clears the reminder). */
  dueTime: string | null
  remindBefore: number | null
  remindAt: string | null
  description: string
  priority: Priority
  /** Empty clears it. */
  category: string
  /** Null stops it repeating. */
  repeat: string | null
  repeatFrom: RepeatFrom
  /** Set to put it (or keep it) in waiting; null for open. */
  waiting: Waiting | null
}

/** A task waiting on someone else: who (empty for unsaid) and an optional day to follow up (`YYYY-MM-DD`). */
export type Waiting = { on: string; followUp: string | null }

/** Birthdays and Holidays are Google's read-only ones: background days, not plans (`isBackground`, src/lib/calendars.ts). */
export type CalendarName = 'Work' | 'Family' | 'Personal' | 'Birthdays' | 'Holidays'

export type CalendarEvent = {
  id: string
  /** `YYYY-MM-DD` */
  date: string
  /** Display string, e.g. "2:00 – 2:45 PM", or "All day" */
  time: string
  /** All-day events have no time of day: `start` and `end` are 0 and they stay out of the hourly timelines. */
  allDay: boolean
  /** Minutes since midnight. Also the sort key. */
  start: number
  /** Minutes since midnight. Equals `start + 30` when the event has no end time. */
  end: number
  title: string
  /** Empty when the event has no location. */
  where: string
  calendar: CalendarName
  /** Link to the event in Google Calendar. */
  link?: string
  /** The event's notes from Google, plain text. */
  description?: string
  /** Video meeting link (Google Meet, Zoom...). */
  meetingUrl?: string
  /**
   * Set when the same event is on several calendars and shown as one (`src/lib/mergeEvents.ts`): every copy, the one
   * whose title is shown first. `calendar` is that first copy's.
   */
  copies?: EventCopy[]
  /**
   * Set on each day's part of a timed event that runs past midnight (`toCalendarEvents`): the whole event's start and
   * end (ISO). `start`/`end` are that day's part.
   */
  span?: EventSpan
}

/** The whole time of a timed event that runs past midnight: its start and end, ISO datetimes. */
export type EventSpan = { startsAt: string; endsAt: string }

/** One calendar's copy of a merged event. */
export type EventCopy = { id: string; calendar: CalendarName; title: string; time: string }
