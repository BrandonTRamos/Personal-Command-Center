/**
 * The call to Apple's push service itself: one HTTP/2 request, answered with the status and body. Thin and not unit
 * tested (the spec's "Sending"); what goes in it comes from `apple.ts`. Logs nothing, so the address in the path and
 * the provider token in the headers go nowhere else.
 */
import { connect } from 'node:http2'

export type AppleCall = {
  host: string
  path: string
  headers: Record<string, string>
  /** The provider token, from `appleProviderToken`. */
  token: string
  payload: string
}

/** Gives up when Apple hasn't answered in this long. */
const TIMEOUT_MS = 10_000

export function postToApple({
  host,
  path,
  headers,
  token,
  payload,
}: AppleCall): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const session = connect(`https://${host}`)
    const fail = (message: string) => {
      session.destroy()
      reject(new Error(message))
    }
    // Errors are worded here, so nothing from the request (the address, the token) can be in them.
    session.on('error', (e: NodeJS.ErrnoException) =>
      fail(`Couldn't reach Apple's push service (${e.code ?? 'network error'}).`),
    )
    session.setTimeout(TIMEOUT_MS, () => fail("Apple's push service didn't answer in time."))
    const request = session.request({
      ':method': 'POST',
      ':path': path,
      authorization: `bearer ${token}`,
      'content-type': 'application/json',
      ...headers,
    })
    let status = 0
    let body = ''
    request.setEncoding('utf8')
    request.on('response', (h) => void (status = Number(h[':status'])))
    request.on('data', (chunk: string) => void (body += chunk))
    request.on('end', () => {
      session.close()
      resolve({ status, body })
    })
    request.on('error', (e: NodeJS.ErrnoException) =>
      fail(`The request to Apple's push service failed (${e.code ?? 'network error'}).`),
    )
    request.end(payload)
  })
}
