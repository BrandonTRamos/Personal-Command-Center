export type SerialQueue = <T>(work: () => Promise<T>) => Promise<T>

/** Runs async work one task at a time, in the order queued. Allocates no Promise until first used. */
export function createSerialQueue(): SerialQueue {
  let last: Promise<unknown> | null = null
  return <T>(work: () => Promise<T>): Promise<T> => {
    const done = (last ?? Promise.resolve()).then(work, work)
    last = done.catch(() => undefined)
    return done
  }
}
