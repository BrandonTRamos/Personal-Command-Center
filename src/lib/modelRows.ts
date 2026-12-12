// Keep the same fields and null handling in the app and MCP. Only allowlisted fields reach saved copies.
import type { Schema } from '../../amplify/data/resource'
import type { Decision, HomeFact, Note, NoteFollowUp, Order, Vendor } from '../data/types'

export function toDecision(row: Schema['Decision']['type']): Decision {
  return {
    id: row.id,
    source: row.source,
    text: row.text,
    choices: row.choices.map(({ id, label }) => ({ id, label })),
    links: row.links?.flatMap(link => link ? [{ label: link.label, url: link.url }] : []),
    expiresAt: row.expiresAt,
    choiceId: row.choiceId,
    answeredAt: row.answeredAt,
    dismissedAt: row.dismissedAt,
    snoozedUntil: row.snoozedUntil,
    revision: row.revision ?? 0,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }
}

export function toNote(n: Schema['Note']['type']): Note {
  return {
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
  }
}

export function toFollowUp(f: Schema['NoteFollowUp']['type']): NoteFollowUp {
  return {
    id: f.id,
    noteId: f.noteId,
    question: f.question,
    answer: f.answer ?? undefined,
    answeredBy: f.answeredBy ?? undefined,
    answeredAt: f.answeredAt ?? undefined,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  }
}

export function toOrder(o: Schema['Order']['type']): Order {
  return {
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
  }
}

export function toHomeFact(f: Schema['HomeFact']['type']): HomeFact {
  return {
    id: f.id,
    label: f.label,
    value: f.value,
    area: f.area,
    source: f.source ?? undefined,
    createdAt: f.createdAt,
    updatedAt: f.updatedAt,
  }
}

export function toVendor(v: Schema['Vendor']['type']): Vendor {
  return {
    id: v.id,
    name: v.name,
    phone: v.phone ?? undefined,
    email: v.email ?? undefined,
    services: v.services ?? undefined,
    notes: v.notes ?? undefined,
    source: v.source ?? undefined,
    createdAt: v.createdAt,
    updatedAt: v.updatedAt,
  }
}
