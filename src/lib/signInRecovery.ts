/** The browser parts of loadOrRecover (signInLoad.ts): the service worker update check, take-over and reload. */
import { loadOrRecover, type SignInLoad } from './signInLoad'

const RELOADED_KEY = 'cc-signin-reloaded'
/** How long to wait for a newer service worker to finish installing, and then to take over. */
const INSTALL_WAIT_MS = 15_000
const TAKE_OVER_WAIT_MS = 5_000

type SignInModule = typeof import('../SignInScreen')

function settled(worker: ServiceWorker | null, ms: number): Promise<void> {
  if (!worker || worker.state !== 'installing') return Promise.resolve()
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer)
      worker.removeEventListener('statechange', changed)
      resolve()
    }
    const changed = () => {
      if (worker.state !== 'installing') done()
    }
    const timer = setTimeout(done, ms)
    worker.addEventListener('statechange', changed)
  })
}

async function registration(): Promise<ServiceWorkerRegistration | undefined> {
  if (!('serviceWorker' in navigator)) return undefined
  return navigator.serviceWorker.getRegistration()
}

/** A newer service worker waiting to take over, after asking the server for one. Throws offline. */
async function findUpdate(): Promise<boolean> {
  const reg = await registration()
  if (!reg) return false
  if (reg.waiting) return true
  await reg.update()
  await settled(reg.installing, INSTALL_WAIT_MS)
  return reg.waiting !== null
}

async function takeOver(): Promise<void> {
  const reg = await registration()
  const waiting = reg?.waiting
  if (!waiting) return
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      navigator.serviceWorker.removeEventListener('controllerchange', done)
      resolve()
    }
    const timer = setTimeout(done, TAKE_OVER_WAIT_MS)
    navigator.serviceWorker.addEventListener('controllerchange', done)
    // The generated service worker (registerType 'prompt') skips waiting on this message, as the update banner does.
    waiting.postMessage({ type: 'SKIP_WAITING' })
  })
}

export function loadSignInScreen(): Promise<SignInLoad<SignInModule>> {
  return loadOrRecover({
    load: () => import('../SignInScreen'),
    findUpdate,
    takeOver,
    reload: () => window.location.reload(),
    reloadedBefore: () => {
      try {
        return sessionStorage.getItem(RELOADED_KEY) !== null
      } catch {
        return false
      }
    },
    markReloaded: () => {
      try {
        sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
        return sessionStorage.getItem(RELOADED_KEY) !== null
      } catch {
        return false
      }
    },
    clearReloaded: () => {
      try {
        sessionStorage.removeItem(RELOADED_KEY)
      } catch {
        // Nothing recorded, or storage is off: nothing to forget.
      }
    },
  })
}
