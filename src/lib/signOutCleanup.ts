type Cleanup = {
  clearPrivateData: () => Promise<void>
  disablePush: () => Promise<unknown>
  signOut: () => Promise<void>
}

export async function signOutWithCleanup(cleanup: Cleanup): Promise<void> {
  await Promise.allSettled([
    Promise.resolve().then(cleanup.clearPrivateData),
    Promise.resolve().then(cleanup.disablePush),
  ])
  await cleanup.signOut()
}
