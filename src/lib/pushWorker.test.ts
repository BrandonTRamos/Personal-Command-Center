/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const worker = readFileSync(new URL('../../public/push-sw.js', import.meta.url), 'utf8')

function deliverPush(subscribed: boolean, unsubscribeWhileShowing = false) {
  const state = { subscribed, notifications: 0, badge: 0 }
  const handlers = new Map<string, (event: unknown) => void>()
  runInNewContext(worker, {
    self: {
      addEventListener: (type: string, handler: (event: unknown) => void) => handlers.set(type, handler),
      navigator: {
        setAppBadge: async (badge: number) => {
          state.badge = badge
        },
        clearAppBadge: async () => {
          state.badge = 0
        },
      },
      registration: {
        pushManager: { getSubscription: async () => (state.subscribed ? {} : null) },
        showNotification: async () => {
          state.notifications += 1
          if (unsubscribeWhileShowing) state.subscribed = false
        },
        getNotifications: async () => [
          {
            close: () => {
              state.notifications = 0
            },
          },
        ],
      },
    },
  })
  let finished!: Promise<void>
  handlers.get('push')!({
    data: { json: () => ({ title: 'Private title', badge: 3 }) },
    waitUntil: (work: Promise<void>) => {
      finished = work
    },
  })
  return { state, finished }
}

describe('push worker session cleanup', () => {
  it('ignores an already queued push after the device unsubscribes', async () => {
    const { state, finished } = deliverPush(false)
    await finished
    expect(state).toEqual({ subscribed: false, notifications: 0, badge: 0 })
  })

  it('removes a push that finished displaying after local unsubscribe', async () => {
    const { state, finished } = deliverPush(true, true)
    await finished
    expect(state).toEqual({ subscribed: false, notifications: 0, badge: 0 })
  })

  it('still displays notifications for a subscribed device', async () => {
    const { state, finished } = deliverPush(true)
    await finished
    expect(state).toEqual({ subscribed: true, notifications: 1, badge: 3 })
  })
})
