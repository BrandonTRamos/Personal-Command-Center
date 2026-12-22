import type { Booker, BookingState } from '../lib/booking'
import type { RepeatFrom } from '../lib/repeat'

type Timestamps = { createdAt?: string; updatedAt?: string }
export type Priority = 'low' | 'normal' | 'high'

export type Task = Timestamps & {
  id: string
  title: string
  due: string | null
  dueTime?: string
  remindBefore?: number
  remindAt?: string
  done: boolean
  doneAt?: string
  note?: string
  source?: string
  description?: string
  notes?: string
  priority?: Priority
  category?: string
  sortOrder?: number
  repeat?: string
  repeatFrom?: RepeatFrom
  repeatOf?: string
  nextId?: string
  maintenanceId?: string
  maintenanceArea?: string
  maintenanceWho?: string
  maintenanceTags?: string[]
  maintenanceFrequency?: string
  maintenanceArchived?: boolean
  maintenanceError?: string
  usualVendorId?: string
  serviceBy?: string
  serviceVendorId?: string
  serviceCost?: number
  serviceNotes?: string
  bookingState?: BookingState
  booker?: Booker
  bookingVendorId?: string
  bookingBy?: string
  bookingAt?: string
  waitingSince?: string
  waitingOn?: string
  followUp?: string
}

export type BriefLink = { label: string; url: string }
export type Summary = Timestamps & {
  id: string
  date: string
  source: string
  text: string
  /** Needs nothing from Brandon. Without it, the item needs him. */
  kind?: 'update'
  completedAt?: string
  links?: BriefLink[]
  snoozedUntil?: string
  taskId?: string
}
export type Decision = {
  id: string
  source: string
  text: string
  choices: { id: string; label: string }[]
  links?: BriefLink[]
  expiresAt: string
  expired?: boolean
  createdAt: string
  choiceId?: string | null
  answeredAt?: string | null
  dismissedAt?: string | null
  snoozedUntil?: string | null
  updatedAt?: string
  revision?: number | null
}
export type Note = Timestamps & {
  id: string
  title?: string
  text: string
  source?: string
  taskId?: string
  research?: boolean
  findings?: string
  researchSource?: string
  researchedAt?: string
  researchSeenAt?: string
}
export type NoteFollowUp = Timestamps & {
  id: string
  noteId: string
  question: string
  answer?: string
  answeredBy?: string
  answeredAt?: string
}

export type OrderStatus = 'ordered' | 'shipped' | 'out_for_delivery' | 'delayed' | 'arrived' | 'returned' | 'cancelled'
export type Order = Timestamps & {
  id: string
  item: string
  store?: string
  status: OrderStatus
  eta?: string
  etaLatest?: string
  carrier?: string
  tracking?: string
  trackingUrl?: string
  orderNumber?: string
  orderUrl?: string
  notes?: string
  source?: string
  statusAt?: string
  statusBy?: string
}

export type HomeFact = Timestamps & { id: string; label: string; value: string; area: string; source?: string }
export type Vendor = Timestamps & {
  id: string
  name: string
  phone?: string
  email?: string
  services?: string
  notes?: string
  source?: string
}

export type AccountKind = 'retirement' | 'investments' | 'cash' | 'property' | 'debt'
export type UpdateRhythm = 1 | 3 | 6 | 12
export type Account = Timestamps & {
  id: string
  name: string
  kind: AccountKind
  heldAt?: string
  updateEvery?: UpdateRhythm
  closedOn?: string | null
}
export type Balance = Timestamps & { id: string; accountId: string; date: string; amount: number; source?: string }
export type Holding = {
  name: string
  symbol: string
  quantity: number | null
  price: number | null
  value: number | null
  costBasis: number | null
}
export type HoldingsRecord = Timestamps & {
  id: string
  accountId: string
  date: string
  total: number
  holdings: Holding[]
}
export type FidelityLink = Timestamps & { id: string; accountId?: string; ignored?: boolean; name: string }
export type NetWorthSettings = Timestamps & { id: string; startDate: string | null }

export type Briefing = {
  id: string
  title: string
  source: string
  publishedAt: string
  readAt?: string
  category?: string
}

export type NewTask = {
  title: string
  due: string | null
  dueTime?: string
  remindBefore?: number
  remindAt?: string
  description?: string
  priority?: Priority
  category?: string
  repeat?: string
  repeatFrom?: RepeatFrom
  source?: string
}
export type Waiting = { on: string; followUp: string | null }
export type TaskPatch = {
  title: string
  due: string | null
  dueTime: string | null
  remindBefore: number | null
  remindAt: string | null
  description: string
  priority: Priority
  category: string
  repeat: string | null
  repeatFrom: RepeatFrom
  waiting: Waiting | null
}

export type CalendarName = 'Work' | 'Family' | 'Personal' | 'Birthdays' | 'Holidays'
export type EventSpan = { startsAt: string; endsAt: string }
export type EventCopy = { id: string; calendar: CalendarName; title: string; time: string }
export type CalendarEvent = {
  id: string
  date: string
  time: string
  allDay: boolean
  start: number
  end: number
  title: string
  where: string
  calendar: CalendarName
  link?: string
  description?: string
  meetingUrl?: string
  copies?: EventCopy[]
  span?: EventSpan
}
