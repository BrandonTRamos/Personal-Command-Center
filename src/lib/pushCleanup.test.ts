import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanupPushDevice } from './pushCleanup'

function device() {
  const state = { subscribed: true, notificationOpen: true, badge: 3, remote: true }
  const registration = {
    pushManager: {
      getSubscription: async () => ({
        endpoint: 'https://push.example/device',
        unsubscribe: async () => {
          state.subscribed = false
          return true
        },
      }),
    },
    getNotifications: async () => [
      {
        close: () => {
          state.notificationOpen = false
        },
      },
    ],
  }
  const dependencies = {
    getRegistration: async () => registration,
    removeRemote: async () => {
      state.remote = false
    },
    clearBadge: async () => {
      state.badge = 0
    },
  }
  return { state, dependencies }
}

afterEach(() => vi.useRealTimers())

describe('device cleanup', () => {
  it('closes a notification delivered while local unsubscribe was pending', async () => {
    const { state, dependencies } = device()
    state.notificationOpen = false
    let started!: () => void
    const unsubscribing = new Promise<void>((resolve) => {
      started = resolve
    })
    let finish!: () => void
    const unsubscribed = new Promise<void>((resolve) => {
      finish = resolve
    })
    dependencies.getRegistration = async () => ({
      pushManager: {
        getSubscription: async () => ({
          endpoint: 'https://push.example/device',
          unsubscribe: async () => {
            started()
            await unsubscribed
            state.subscribed = false
            return true
          },
        }),
      },
      getNotifications: async () =>
        state.notificationOpen
          ? [
              {
                close: () => {
                  state.notificationOpen = false
                },
              },
            ]
          : [],
    })
    const clearing = cleanupPushDevice(dependencies, false)
    await unsubscribing
    state.notificationOpen = true
    finish()
    await clearing
    expect(state.notificationOpen).toBe(false)
  })

  it('unsubscribes locally and closes notifications when backend deletion fails', async () => {
    const { state, dependencies } = device()
    dependencies.removeRemote = async () => {
      throw new Error('Offline')
    }
    await cleanupPushDevice(dependencies, true)
    expect(state).toEqual({ subscribed: false, notificationOpen: false, badge: 0, remote: true })
  })

  it('does not let stalled remote deletion block local cleanup or sign-out', async () => {
    vi.useFakeTimers()
    const { state, dependencies } = device()
    dependencies.removeRemote = () => new Promise(() => {})
    const finished = cleanupPushDevice(dependencies, true)
    await vi.advanceTimersByTimeAsync(2_000)
    await finished
    expect(state.subscribed).toBe(false)
    expect(state.notificationOpen).toBe(false)
    expect(state.badge).toBe(0)
  })

  it('cleans up on auth loss without requiring backend credentials', async () => {
    const { state, dependencies } = device()
    await cleanupPushDevice(dependencies, false)
    expect(state).toEqual({ subscribed: false, notificationOpen: false, badge: 0, remote: true })
  })

  it('clears the badge even when browser subscription lookup fails', async () => {
    const { state, dependencies } = device()
    dependencies.getRegistration = async () => {
      throw new Error('Service worker unavailable')
    }
    await cleanupPushDevice(dependencies, true)
    expect(state.badge).toBe(0)
  })
})
