// Served only to the isolated browser in live-lists.mjs. Stand in for the generated client at its public boundary.
// A list read sees writes even when no subscription message was delivered.
const subscription = () => ({ unsubscribe() {} })
const quiet = () => ({ subscribe: subscription })
const list = (items = []) => ({
  observeQuery: () => ({
    subscribe({ next }) {
      next({ items, isSynced: true })
      return subscription()
    },
  }),
})
const feed = { onCreate: quiet, onUpdate: quiet, onDelete: quiet }
const problem = { errors: [{ message: 'Disconnected' }] }
const now = () => new Date().toISOString()

export const backendConfigured = true
export const mcpUrl = 'https://tools.example.org/'
const demo = (window.demo = {
  notes: null,
  edition: 'First edition',
  offline: false,
  writes: [],
  answers: [],
})

const appointment = {
  id: 'visit',
  maintenanceId: 'visit',
  title: 'Booked inspection',
  maintenanceWho: 'Pro',
  maintenanceArea: 'Outside',
  maintenanceFrequency: 'Every year',
  done: false,
  bookingState: 'booked',
  due: '2026-12-11',
  dueTime: '17:00',
  createdAt: now(),
  updatedAt: now(),
}
const questions = ['First visit?', 'Second visit?'].map((text, i) => ({
  id: String(i),
  text,
  source: 'Planner',
  choices: [
    { id: 'am', label: 'Morning' },
    { id: 'pm', label: 'Afternoon' },
  ],
  links: [{ label: 'i', url: 'https://example.org/info' }],
  createdAt: new Date(Date.now() - (2 - i) * 60_000).toISOString(),
  expiresAt: new Date(Date.now() + 8 * 60 * 60_000).toISOString(),
}))
export async function submitDecision({ id, createdAt, choiceId }) {
  demo.answers.push(id)
  if (id === '0') throw new Error('Confirmation lost')
  return { id, createdAt, choiceId, answeredAt: now(), revision: 1, expired: false }
}

const create = async (row) => {
  demo.writes.push(row)
  return demo.offline ? problem : { data: { ...row, updatedAt: now() } }
}

export const client = {
  models: {
    Event: list(),
    CalendarSync: list(),
    EventLink: list(),
    Summary: list(),
    Vendor: list(),
    HomeFact: list(),
    NoteFollowUp: list(),
    Note: {
      observeQuery: () => ({
        subscribe({ next }) {
          demo.sendNotes = () => next({ items: demo.notes, isSynced: true })
          if (demo.notes) demo.sendNotes()
          return {
            unsubscribe: () => {
              demo.sendNotes = null
            },
          }
        },
      }),
    },
    Task: { ...feed, list: async () => ({ data: [appointment] }), create },
    NotificationSettings: {
      get: async () =>
        demo.offline
          ? problem
          : { data: { briefEnabled: false, briefTime: '09:15', remindersEnabled: true, reminderMinutes: 15 } },
    },
    Decision: { list: async () => ({ data: questions }) },
    Briefing: {
      ...feed,
      list: async () => {
        if (demo.offline) return { ...problem, data: [] }
        return { data: [{ id: 'edition', source: 'Editor', title: demo.edition, publishedAt: now() }] }
      },
    },
    BriefingBody: { get: async () => ({ data: { html: '<p>Fictional news</p>' } }) },
    Ec2Instance: list(
      ['running', 'pending', 'stopping'].map((state) => ({
        id: 'instance-' + state,
        region: 'us-east-1',
        state,
        controllable: false,
      })),
    ),
    AmplifyApp: list(),
    AwsCost: list(),
    NetWorthAccount: { ...list(), create },
    NetWorthBalance: { ...list(), create },
    FidelityLink: list(),
    NetWorthSettings: list(),
  },
  queries: {
    listAgentKeys: async () => ({ data: [{ id: 'key-id', agent: 'Demo reader', scopes: ['get_today'] }] }),
    decisionStatus: async () => problem,
  },
  mutations: { checkAws: async () => ({ data: { checkedAt: now() } }) },
}
