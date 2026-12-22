// Placeholder data, generated relative to today so every screen has content.
// Replace with Amplify `client.models.*` queries once the backend exists.
import { addDays, startOfDay, toISODate } from '../lib/dates'
import { toCalendarEvents } from '../lib/events'
import type { JobBooking } from '../lib/maintenanceStore'
import type {
  Briefing,
  CalendarEvent,
  Decision,
  HomeFact,
  Note,
  NoteFollowUp,
  Order,
  Summary,
  Task,
  Vendor,
} from './types'

export function mockTasks(now: Date): Task[] {
  const day = (n: number) => toISODate(addDays(startOfDay(now), n))
  // When it was added, `daysAgo` days back at the given time.
  const at = (daysAgo: number, h: number, m = 0) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo, h, m).toISOString()
  return [
    {
      id: 'o1',
      priority: 'high',
      createdAt: at(5, 9, 15),
      title: 'Renew car registration',
      category: 'Errands',
      due: day(-2),
      done: false,
      description:
        'Renew online through the DMV site. Needs the insurance card and the plate number.\n\nReminder letter came in the mail last week. Fee is about $120.',
    },
    {
      id: 'a1',
      priority: 'high',
      createdAt: at(0, 8, 42),
      title: 'Reply to inbox flags',
      due: day(0),
      done: false,
      note: '3 emails',
      source: 'Inbox agent',
    },
    {
      id: 'a2',
      createdAt: at(1, 19, 5),
      title: 'Order groceries',
      category: 'Home',
      description: 'Milk, eggs, coffee and bread.\nUse the delivery slot after 6 PM: https://example.com/groceries',
      dueTime: '18:00',
      remindBefore: 30,
      due: day(0),
      done: false,
      note: 'Tonight',
    },
    {
      id: 'b1',
      createdAt: at(2, 12, 30),
      title: 'Submit daycare form',
      category: 'Family',
      due: day(1),
      done: false,
      description: 'Annual enrollment form, both signatures needed.',
    },
    {
      id: 'b2',
      priority: 'high',
      createdAt: at(0, 7, 5),
      title: 'Prep vendor demo questions',
      due: day(1),
      done: false,
      note: 'Before Thu 11 AM',
      source: 'Calendar',
    },
    {
      id: 'c1',
      priority: 'low',
      createdAt: at(3, 16, 20),
      title: 'Book oil change',
      category: 'Car',
      due: day(3),
      done: false,
    },
    { id: 'c2', createdAt: at(4, 10, 0), title: 'Set up MCP endpoint', due: day(4), done: false },
    {
      id: 'e1',
      priority: 'low',
      createdAt: at(9, 21, 45),
      title: 'Plan holiday travel',
      category: 'Family',
      due: day(14),
      done: false,
    },
    {
      id: 'r1',
      createdAt: at(6, 8, 0),
      title: 'Take vitamins',
      category: 'Health',
      dueTime: '08:00',
      remindAt: '07:45',
      due: day(0),
      done: false,
      repeat: 'FREQ=DAILY',
      repeatFrom: 'due',
    },
    {
      id: 'r2',
      createdAt: at(20, 9, 0),
      title: 'Water the plants',
      category: 'Home',
      due: day(2),
      done: false,
      repeat: 'FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,TH',
      repeatFrom: 'due',
      source: 'Grokbot',
    },
    {
      id: 'r3',
      createdAt: at(40, 18, 0),
      title: 'Oil change',
      due: day(5),
      done: false,
      repeat: 'FREQ=MONTHLY;INTERVAL=3',
      repeatFrom: 'done',
    },
    // Waiting on someone: one to follow up today, one still waiting.
    {
      id: 'w1',
      createdAt: at(6, 10, 0),
      title: 'Get quote for fence repair',
      category: 'Home',
      due: null,
      done: false,
      waitingSince: at(4, 15, 30),
      waitingOn: 'Ace Fencing',
      followUp: day(0),
    },
    {
      id: 'w2',
      createdAt: at(2, 9, 0),
      title: 'Expense report approval',
      due: day(3),
      done: false,
      waitingSince: at(1, 11, 0),
      waitingOn: 'Dana',
      followUp: day(2),
    },
    { id: 'd1', title: 'Review Lambda cost report', due: day(0), done: true, doneAt: day(0) },
    { id: 'd2', title: 'Pay water bill', due: day(-1), done: true, doneAt: day(-1) },
  ]
}

export function mockDecisions(now: Date): Decision[] {
  return [
    {
      id: 'inspection',
      source: 'House agent',
      text: 'Which inspection visit should I request?',
      createdAt: new Date(now.getTime() - 25 * 60_000).toISOString(),
      expiresAt: new Date(now.getTime() + 6 * 3_600_000).toISOString(),
      choices: [
        { id: 'tue', label: 'Tuesday morning, with the full furnace and thermostat check' },
        { id: 'fri', label: 'Friday afternoon, with the same inspection' },
        { id: 'skip', label: 'Skip this visit' },
      ],
      links: [
        { label: 'Review the inspection estimate', url: 'https://example.org/inspection' },
        { label: 'Visit details', url: 'https://example.org/visits' },
      ],
    },
  ]
}

export function mockSummaries(now: Date): Summary[] {
  const at = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString()
  const date = toISODate(now)
  return [
    {
      id: 's1',
      createdAt: at(40),
      date,
      source: 'Calendar agent',
      text: 'Daycare pickup overlaps your 5:15 call. Move the call or ask for coverage?',
    },
    {
      id: 's2',
      createdAt: at(30),
      date,
      source: 'Inbox agent',
      text: '3 emails flagged for a reply, one waiting since yesterday.',
      links: [
        { label: 'Open inbox', url: 'https://mail.google.com' },
        { label: 'Oldest one', url: 'https://mail.google.com/#search/is:starred' },
      ],
    },
    {
      id: 's3',
      createdAt: at(20),
      date,
      source: 'Spending agent',
      text: 'Spending is on pace for the week. No unusual charges.',
      kind: 'update',
    },
    {
      id: 's4',
      createdAt: at(10),
      date,
      source: 'Tasks agent',
      text: 'Car registration is two days overdue.',
      kind: 'update',
    },
  ]
}

export function mockNotes(now: Date): Note[] {
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()
  return [
    {
      id: 'n1',
      source: 'Inbox agent',
      createdAt: at(35),
      updatedAt: at(35),
      title: 'Contractor quotes so far',
      text: 'Deck repair: Ridgeline $4,800 (2 weeks out), Hammer & Co $5,350 (can start Monday).\nBoth include permits. Thread: https://mail.google.com',
    },
    {
      id: 'n4',
      createdAt: at(3 * 60),
      updatedAt: at(3 * 60),
      research: true,
      title: 'Heat pump or new furnace?',
      text: 'The furnace is 18 years old. Is a heat pump worth it in our climate, and what rebates are there?',
    },
    {
      id: 'n5',
      createdAt: at(30 * 60),
      updatedAt: at(50),
      research: true,
      title: 'Winter tires',
      text: 'Do we need winter tires for the commute, or are all-seasons fine?',
      researchSource: 'Research agent',
      researchedAt: at(50),
      findings:
        'All-seasons are fine for your commute; winter tires pay off mainly with regular snow or ice, or below about 45°F.\n\n- All-season grip drops noticeably below 45°F\n- Winter tires stop up to 20% shorter on ice\n- Expect $600–900 a set, plus a second set of rims\n\nSources:\nhttps://www.consumerreports.org/cars/tires/winter-tires\nhttps://www.tirerack.com/tires/tiretech',
    },
    {
      id: 'n2',
      createdAt: at(26 * 60),
      updatedAt: at(26 * 60),
      text: 'Ask the vet about switching to the senior food at the next visit.',
    },
    {
      id: 'n3',
      createdAt: at(4 * 24 * 60),
      updatedAt: at(4 * 24 * 60),
      title: 'Gift ideas for Mom',
      text: 'Pottery class for two\nThe blue scarf from the market\nFramed photo from the lake trip',
    },
  ]
}

/** A follow-up on the winter tires note, answered. */
export function mockFollowUps(now: Date): NoteFollowUp[] {
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()
  return [
    {
      id: 'f1',
      noteId: 'n5',
      question: 'Would all-weather tires like the CrossClimate 2 cover both?',
      createdAt: at(40),
      updatedAt: at(20),
      answer:
        'Mostly, yes. All-weather tires carry the snowflake rating, so they grip far better than all-seasons in cold and light snow, and you keep them on all year (no second set of rims).\n\n- About 10% shorter tread life than all-seasons\n- Still behind dedicated winter tires on ice\n\nhttps://www.tirerack.com/tires/tiretech',
      answeredBy: 'Research agent',
      answeredAt: at(20),
    },
  ]
}

/** Demo Home profile: facts under the imported Jobs' areas, one added by an agent. */
export function mockHomeFacts(now: Date): HomeFact[] {
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString()
  return [
    {
      id: 'hf1',
      label: 'Furnace filter size',
      value: '16×25×1',
      area: 'Heating & cooling',
      createdAt: at(30),
      updatedAt: at(30),
    },
    {
      id: 'hf2',
      label: 'Furnace model',
      value: 'Carrier 59SC5, installed 2018',
      area: 'Heating & cooling',
      source: 'House agent',
      createdAt: at(12),
      updatedAt: at(12),
    },
    {
      id: 'hf3',
      label: 'Water heater',
      value: 'Rheem 50 gal gas, installed 2019',
      area: 'Plumbing / water heater',
      createdAt: at(20),
      updatedAt: at(20),
    },
    {
      id: 'hf4',
      label: 'Wood-burning fireplace',
      value: 'Yes',
      area: 'Fireplace / chimney',
      createdAt: at(20),
      updatedAt: at(20),
    },
  ]
}

/**
 * Demo bookings, applied to the House checklist once it's imported: the AC service To book by the agent with Pine State,
 * and the chimney check Booked with Chimney Sweeps three days from now at 9 AM.
 */
export function mockBookings(now: Date): JobBooking[] {
  return [
    {
      jobId: 'home-maintenance-v1-row-9',
      change: { state: 'to_book', booker: 'agent', vendorId: 'v2' },
      by: 'House agent',
    },
    {
      jobId: 'home-maintenance-v1-row-18',
      change: {
        state: 'booked',
        date: toISODate(addDays(startOfDay(now), 3)),
        time: '09:00',
        booker: 'brandon',
        vendorId: 'v3',
      },
    },
  ]
}

/** Demo Vendors (555 numbers and example.com addresses), one added by an agent. */
export function mockVendors(now: Date): Vendor[] {
  const at = (daysAgo: number) => new Date(now.getTime() - daysAgo * 86_400_000).toISOString()
  return [
    {
      id: 'v1',
      name: 'Lawn Doctor',
      phone: '(555) 201-4410',
      email: 'service@lawndoctor.example.com',
      services: 'Lawn care, aeration, overseeding',
      notes: 'Ask for Dave. Spring and fall visits.',
      createdAt: at(40),
      updatedAt: at(40),
    },
    {
      id: 'v2',
      name: 'Pine State Heating & Air',
      phone: '(555) 318-0099',
      email: 'office@pinestatehvac.example.com',
      services: 'Furnace and AC tune-ups',
      createdAt: at(25),
      updatedAt: at(25),
    },
    {
      id: 'v3',
      name: 'Chimney Sweeps of Maine',
      phone: '(555) 772-1200 ext. 3',
      services: 'Chimney sweep and inspection',
      source: 'House agent',
      createdAt: at(6),
      updatedAt: at(6),
    },
  ]
}

export function mockOrders(now: Date): Order[] {
  const day = (n: number) => toISODate(addDays(startOfDay(now), n))
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()
  return [
    {
      id: 'o1',
      item: 'Noise-cancelling headphones',
      store: 'Amazon',
      status: 'out_for_delivery',
      carrier: 'Amazon',
      orderNumber: '112-4409318-7726614',
      orderUrl: 'https://www.amazon.com/your-orders',
      source: 'Inbox agent',
      statusAt: at(90),
      createdAt: at(3 * 24 * 60),
      updatedAt: at(90),
    },
    {
      id: 'o2',
      item: 'Running shoes',
      store: 'REI',
      status: 'shipped',
      eta: day(2),
      carrier: 'UPS',
      tracking: '1Z999AA10123456784',
      source: 'Inbox agent',
      statusAt: at(26 * 60),
      createdAt: at(2 * 24 * 60),
      updatedAt: at(26 * 60),
    },
    {
      id: 'o3',
      item: 'Bookshelf',
      store: 'Wayfair',
      status: 'delayed',
      eta: day(-2),
      carrier: 'FedEx',
      tracking: '771234567890',
      notes: 'Freight delivery: they call to book a window.',
      statusAt: at(5 * 60),
      createdAt: at(9 * 24 * 60),
      updatedAt: at(5 * 60),
    },
    {
      id: 'o4',
      item: 'Coffee beans (2 bags)',
      store: 'Trade',
      status: 'ordered',
      eta: day(4),
      etaLatest: day(6),
      createdAt: at(4 * 60),
      updatedAt: at(4 * 60),
      statusAt: at(4 * 60),
    },
    {
      id: 'o5',
      item: 'Birthday card for Mom',
      store: 'Etsy',
      status: 'ordered',
      createdAt: at(30),
      updatedAt: at(30),
      statusAt: at(30),
    },
    {
      id: 'o6',
      item: 'Phone case',
      store: 'Apple',
      status: 'arrived',
      carrier: 'USPS',
      source: 'Inbox agent',
      statusAt: at(28 * 60),
      createdAt: at(6 * 24 * 60),
      updatedAt: at(28 * 60),
    },
    {
      id: 'o7',
      item: 'Desk lamp',
      store: 'Target',
      status: 'returned',
      statusAt: at(4 * 24 * 60),
      createdAt: at(12 * 24 * 60),
      updatedAt: at(4 * 24 * 60),
    },
  ]
}

/** Work events stand in for the Outlook calendar, so their ids carry its prefix as synced ones do. */
export function mockEvents(now: Date): CalendarEvent[] {
  const monday = addDays(startOfDay(now), -((now.getDay() + 6) % 7))
  const at = (offset: number) => toISODate(addDays(monday, offset))
  const atTime = (offset: number, hour: number) => new Date(addDays(monday, offset).setHours(hour)).toISOString()
  const standup = (offset: number): CalendarEvent => ({
    id: `outlook:standup-${offset}`,
    date: at(offset),
    time: '9:30 – 9:45 AM',
    start: 570,
    end: 585,
    title: 'Standup',
    where: 'Zoom',
    calendar: 'Work',
    allDay: false,
  })
  return [
    standup(0),
    {
      id: 'outlook:e-mon-1',
      date: at(0),
      time: '3:00 – 4:00 PM',
      start: 900,
      end: 960,
      title: 'Architecture review',
      where: 'Conf room B',
      calendar: 'Work',
      allDay: false,
    },
    standup(1),
    {
      id: 'outlook:e-tue-1',
      date: at(1),
      time: '2:00 – 2:45 PM',
      start: 840,
      end: 885,
      title: 'Sprint planning',
      where: 'Zoom',
      calendar: 'Work',
      allDay: false,
      meetingUrl: 'https://zoom.us/j/5551234567',
      description: 'Agenda: https://docs.google.com/document/d/sprint-agenda\nBring the vendor questions.',
    },
    {
      id: 'outlook:e-tue-2',
      date: at(1),
      time: '4:15 – 4:45 PM',
      start: 975,
      end: 1005,
      title: '1:1 sync',
      where: 'Office',
      calendar: 'Work',
      allDay: false,
    },
    {
      id: 'e-tue-3',
      date: at(1),
      time: '5:30 PM',
      start: 1050,
      end: 1080,
      title: 'Daycare pickup',
      where: 'Daycare',
      calendar: 'Family',
      allDay: false,
    },
    standup(2),
    // The same event on two calendars, with different titles: shown as one (src/lib/mergeEvents.ts).
    {
      id: 'outlook:kickoff:wed',
      date: at(2),
      time: '4:30 – 5:20 PM',
      start: 990,
      end: 1040,
      title: 'Harbor Project Kickoff',
      where: 'Microsoft Teams Meeting',
      calendar: 'Work',
      allDay: false,
      meetingUrl: 'https://teams.microsoft.com/l/meetup-join/demo',
    },
    {
      id: 'e-wed-kickoff',
      date: at(2),
      time: '4:30 – 5:30 PM',
      start: 990,
      end: 1050,
      title: 'Brandon Kickoff',
      where: '',
      calendar: 'Family',
      allDay: false,
    },
    {
      id: 'e-wed-1',
      date: at(2),
      time: '5:30 – 6:30 PM',
      start: 1050,
      end: 1110,
      title: 'Gym',
      where: 'Downtown',
      calendar: 'Personal',
      allDay: false,
    },
    standup(3),
    {
      id: 'outlook:e-thu-1',
      date: at(3),
      time: '11:00 AM – 12:00 PM',
      start: 660,
      end: 720,
      title: 'Vendor demo',
      where: 'Zoom',
      calendar: 'Work',
      allDay: false,
    },
    standup(4),
    {
      id: 'e-fri-1',
      date: at(4),
      time: '4:00 PM',
      start: 960,
      end: 990,
      title: 'Early daycare pickup',
      where: 'Daycare',
      calendar: 'Family',
      allDay: false,
    },
    {
      id: 'e-sun-1',
      date: at(6),
      time: 'All day',
      start: 0,
      end: 0,
      title: "Grandma's birthday",
      where: '',
      calendar: 'Family',
      allDay: true,
    },
    // Google's Birthdays and Holidays: Grandma's merges with the Family copy above, Jake's is on today.
    {
      id: 'me@gmail.com:bday-grandma',
      date: at(6),
      time: 'All day',
      start: 0,
      end: 0,
      title: 'Grandma’s birthday',
      where: '',
      calendar: 'Birthdays',
      allDay: true,
    },
    {
      id: 'me@gmail.com:bday-jake',
      date: toISODate(now),
      time: 'All day',
      start: 0,
      end: 0,
      title: 'Jake’s birthday',
      where: '',
      calendar: 'Birthdays',
      allDay: true,
    },
    {
      id: 'en.usa#holiday@group.v.calendar.google.com:veterans',
      date: at(2),
      time: 'All day',
      start: 0,
      end: 0,
      title: 'Veterans Day',
      where: '',
      calendar: 'Holidays',
      allDay: true,
      description: 'Public holiday',
    },
    {
      id: 'e-sat-1p',
      date: at(5),
      time: '10:00 – 11:30 AM',
      start: 600,
      end: 690,
      title: 'Farmers market',
      where: 'Town square',
      calendar: 'Personal',
      allDay: false,
    },
    {
      id: 'e-sat-1',
      date: at(5),
      time: '10:00 – 11:30 AM',
      start: 600,
      end: 690,
      title: 'Farmers market',
      where: 'Town square',
      calendar: 'Family',
      allDay: false,
    },
    // Timed events that run past midnight show on every day they cover (src/lib/events.ts).
    ...toCalendarEvents([
      {
        id: 'outlook:migration',
        calendar: 'Work',
        title: 'Server migration',
        location: 'Remote',
        allDay: false,
        startsAt: atTime(3, 22),
        endsAt: atTime(4, 2),
      },
      {
        id: 'e-trip',
        calendar: 'Personal',
        title: 'Camping trip',
        location: 'Lake George',
        allDay: false,
        startsAt: atTime(4, 15),
        endsAt: atTime(6, 11),
      },
    ]),
  ]
}

export function mockBriefings(now: Date): Briefing[] {
  const at = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3_600_000).toISOString()
  return [
    { id: 'br1', title: 'News Briefing — Evening Edition', source: 'Grokbot', publishedAt: at(1), category: 'news' },
    { id: 'br2', title: 'X Trends Briefing', source: 'Grokbot', publishedAt: at(5), readAt: at(4), category: 'social' },
    { id: 'br4', title: 'Weekend Box Office Preview', source: 'Grokbot', publishedAt: at(9), category: 'film' },
    {
      id: 'br3',
      title: 'News Briefing — Morning Edition',
      source: 'Grokbot',
      publishedAt: at(14),
      readAt: at(13),
      category: 'news',
    },
    {
      id: 'br5',
      title: 'Weekly Spending Recap',
      source: 'Finance agent',
      publishedAt: at(28),
      readAt: at(27),
      category: 'personal',
    },
    {
      id: 'br6',
      title: 'New Trailers This Week',
      source: 'Grokbot',
      publishedAt: at(31),
      readAt: at(30),
      category: 'film',
    },
    {
      id: 'br7',
      title: 'News Briefing — Evening Edition',
      source: 'Grokbot',
      publishedAt: at(49),
      readAt: at(48),
      category: 'news',
    },
  ]
}

// Each demo page's opening paragraph, so the Briefings screen has a preview and a read time to show.
const MOCK_LEDES: Record<string, string> = {
  br1: 'Rates held steady as markets closed slightly higher; a regional rail expansion vote passed, and two big tech earnings land after the bell tomorrow.',
  br2: 'Three topics climbed fast this afternoon: a surprise product launch, a viral cooking clip and a long thread about city bike lanes.',
  br3: 'Overnight futures were flat ahead of the jobs report; cloud providers announced new regions, and the city council meets tonight on the transit budget.',
  br4: 'Two wide releases open Friday against a holdover hit, with early tracking pointing to a close race for the top spot and a strong weekend for the animated sequel.',
  br5: 'Spending came in under budget this week: groceries and dining were down, one annual subscription renewed, and a refund is still pending.',
  br6: 'Four new trailers dropped this week, including a first look at a long-awaited space drama and a teaser for the summer heist comedy.',
  br7: 'Markets slipped late in the day on rate worries; storms are expected over the weekend, and the library extends its hours starting Monday.',
}

/** Stand-in pages: one follows light/dark and uses a script, one is always dark with inline handlers. */
export function mockBriefingHtml(id: string, title = 'Evening Edition'): string {
  const lede = MOCK_LEDES[id] ? `<p class="lede">${MOCK_LEDES[id]}</p>` : ''
  const story = (n: number) =>
    `<article><h2>Story ${n}: markets steady as the week winds down</h2><p>Analysts expect a quiet session after a run of mixed earnings. Full coverage at <a href="https://example.com/story-${n}">example.com</a>.</p></article>`
  if (id === 'br2') {
    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>X Trends Briefing</title>
<style>body{margin:0;padding:20px;background:#0f1115;color:#e7e9ee;font:16px/1.5 system-ui,sans-serif}.card{background:#181b22;border-radius:12px;padding:14px;margin:12px 0}.more{display:none;color:#9aa3b2}.open .more{display:block}button{background:#2a2f3a;color:#e7e9ee;border:0;border-radius:8px;padding:8px 12px}a{color:#7cc4ff}</style></head>
<body><h1>X Trends Briefing</h1>${lede}${[1, 2, 3].map((n) => `<div class="card"><b>#Trend${n}</b> is climbing.<p class="more">More detail on trend ${n}, with a <a href="https://x.com/search?q=trend${n}">search link</a>.</p><button onclick="this.parentNode.classList.toggle('open');this.textContent=this.textContent==='Expand'?'Collapse':'Expand'">Expand</button></div>`).join('')}</body></html>`
  }
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>News Briefing</title>
<style>:root{--bg:#fbfaf7;--fg:#1d1c1a;--muted:#6b6a65}@media (prefers-color-scheme:dark){:root{--bg:#141413;--fg:#eceae4;--muted:#a19f98}}body{margin:0;padding:20px;background:var(--bg);color:var(--fg);font:17px/1.55 Georgia,serif}h1{font-size:26px}h2{font-size:19px;margin-bottom:4px}p{color:var(--muted)}a{color:inherit}</style></head>
<body><h1>${title}</h1>${lede}<p><a href="#s3">Jump to story 3</a> · <button onclick="tg()">Toggle summaries</button></p>${[1, 2, 3, 4, 5].map((n) => story(n).replace('<article>', `<article id="s${n}">`)).join('')}
<script>function tg(){document.querySelectorAll('article p').forEach(function(p){p.hidden=!p.hidden})}</script></body></html>`
}
