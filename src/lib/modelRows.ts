// Explicit allowlists so only expected fields reach saved copies in app and MCP.
import type { Schema } from '../../amplify/data/resource'
import type { Decision, HomeFact, Note, NoteFollowUp, Order, Vendor } from '../data/types'

export const toDecision = (row: Schema['Decision']['type']): Decision => ({
  id: row.id,
  source: row.source,
  text: row.text,
  choices: row.choices.map(({ id, label }) => ({ id, label })),
  links: row.links?.flatMap((link) => (link ? [{ label: link.label, url: link.url }] : [])),
  expiresAt: row.expiresAt,
  choiceId: row.choiceId,
  answeredAt: row.answeredAt,
  dismissedAt: row.dismissedAt,
  snoozedUntil: row.snoozedUntil,
  revision: row.revision ?? 0,
  createdAt: row.createdAt,
  updatedAt: row.updatedAt,
})

export const toNote = (n: Schema['Note']['type']): Note => ({
  id: n.id,
  title: n.title ?? undefined,
  text: n.text,
  source: n.source ?? undefined,
  taskId: n.taskId ?? undefined,
  research: n.research ?? undefined,
  findings: n.findings ?? undefined,
  researchSource: n.researchSource ?? undefined,
  researchedAt: n.researchedAt ?? undefined,
  researchSeenAt: n.researchSeenAt ?? undefined,
  createdAt: n.createdAt,
  updatedAt: n.updatedAt,
})

export const toFollowUp = (f: Schema['NoteFollowUp']['type']): NoteFollowUp => ({
  id: f.id,
  noteId: f.noteId,
  question: f.question,
  answer: f.answer ?? undefined,
  answeredBy: f.answeredBy ?? undefined,
  answeredAt: f.answeredAt ?? undefined,
  createdAt: f.createdAt,
  updatedAt: f.updatedAt,
})

export const toOrder = (o: Schema['Order']['type']): Order => ({
  id: o.id,
  item: o.item,
  store: o.store ?? undefined,
  status: o.status ?? 'ordered',
  eta: o.eta ?? undefined,
  etaLatest: o.etaLatest ?? undefined,
  carrier: o.carrier ?? undefined,
  tracking: o.tracking ?? undefined,
  trackingUrl: o.trackingUrl ?? undefined,
  orderNumber: o.orderNumber ?? undefined,
  orderUrl: o.orderUrl ?? undefined,
  notes: o.notes ?? undefined,
  source: o.source ?? undefined,
  statusAt: o.statusAt ?? undefined,
  statusBy: o.statusBy ?? undefined,
  createdAt: o.createdAt,
  updatedAt: o.updatedAt,
})

export const toHomeFact = (f: Schema['HomeFact']['type']): HomeFact => ({
  id: f.id,
  label: f.label,
  value: f.value,
  area: f.area,
  source: f.source ?? undefined,
  createdAt: f.createdAt,
  updatedAt: f.updatedAt,
})

export const toVendor = (v: Schema['Vendor']['type']): Vendor => ({
  id: v.id,
  name: v.name,
  phone: v.phone ?? undefined,
  email: v.email ?? undefined,
  services: v.services ?? undefined,
  notes: v.notes ?? undefined,
  source: v.source ?? undefined,
  createdAt: v.createdAt,
  updatedAt: v.updatedAt,
})
