type Registration = {
  pushManager: { getSubscription: () => Promise<{ endpoint: string; unsubscribe: () => Promise<boolean> } | null> }
  getNotifications: () => Promise<{ close: () => void }[]>
}

type Dependencies = {
  getRegistration: () => Promise<Registration | undefined>
  removeRemote: (endpoint: string) => Promise<void>
  clearBadge: () => Promise<void>
}

/** Remote cleanup is best effort; a stalled connection must not hold credentials open. */
async function boundedRemote(work: () => Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.resolve()
        .then(work)
        .catch(() => undefined),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, 1500)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export async function cleanupPushDevice(dependencies: Dependencies, remote: boolean): Promise<void> {
  const badge = Promise.resolve().then(dependencies.clearBadge)
  const device = (async () => {
    const registration = await dependencies.getRegistration()
    if (!registration) return
    let remoteCleanup = Promise.resolve()
    try {
      const sub = await registration.pushManager.getSubscription()
      if (sub) {
        // Start independently: deleting a backend row must never gate local unsubscribe.
        if (remote) remoteCleanup = boundedRemote(() => dependencies.removeRemote(sub.endpoint))
        await sub.unsubscribe()
      }
    } catch {
      // Still close visible notifications if browser subscription access fails.
    }
    await Promise.allSettled([
      remoteCleanup,
      // Snapshot after unsubscribe, so pushes delivered during it are included.
      Promise.resolve()
        .then(() => registration.getNotifications())
        .then((notifications) => {
          for (const notification of notifications) notification.close()
        }),
    ])
  })()
  await Promise.allSettled([device, badge])
}
