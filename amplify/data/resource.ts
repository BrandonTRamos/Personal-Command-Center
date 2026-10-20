import { a, defineData, type ClientSchema } from '@aws-amplify/backend'

const schema = a.schema({
  Task: a
    .model({
      title: a.string().required(),
      due: a.date(),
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
    })
    .authorization((allow) => [allow.authenticated()]),

  Summary: a
    .model({
      date: a.date().required(),
      source: a.string().required(),
      text: a.string().required(),
    })
    .authorization((allow) => [allow.authenticated()]),
})

export type Schema = ClientSchema<typeof schema>

export const data = defineData({
  schema,
  authorizationModes: {
    defaultAuthorizationMode: 'userPool',
  },
})
