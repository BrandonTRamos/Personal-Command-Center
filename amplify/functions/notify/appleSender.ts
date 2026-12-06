/**
 * The Apple push sender that delivery is handed, over `apple.ts` and `appleHttp.ts`. Handed `postToApple` in turn,
 * so what it sends and how it handles Apple's answers and provider token reuse are tested without the network.
 */
import { createHash, createPrivateKey } from 'node:crypto'
import { APPLE_HOSTS, appleAnswer, applePath, appleProviderToken, appleRequest } from './apple'
import type { AppleCall } from './appleHttp'
import type { AppleDevice, Sender } from './deliver'

export type AppleConfig = {
  /** Normalized PEM text of Apple's `.p8` push key. */
  key: string
  keyId: string
  teamId: string
  topic: string
}

export type PostToApple = (call: AppleCall) => Promise<{ status: number; body: string }>

/**
 * Reuse one provider token for 40 minutes: Apple accepts a token for 60 minutes and rejects new tokens minted more
 * often than every 20 minutes (`TooManyProviderTokenUpdates`).
 */
export const TOKEN_TTL_MS = 40 * 60_000

export type TokenCache = {
  get: (config: AppleConfig, now: Date) => string
  clear: () => void
}

/** Keeps one signed provider token across notifications and warm Lambda invocations. */
export function createTokenCache(): TokenCache {
  let cached: { fingerprint: string; token: string; mintedAt: number } | null = null
  return {
    get(config, now) {
      const fingerprint = createHash('sha256').update(`${config.keyId}\0${config.teamId}\0${config.key}`).digest('base64url')
      const nowMs = now.getTime()
      if (cached && cached.fingerprint === fingerprint && nowMs - cached.mintedAt < TOKEN_TTL_MS) {
        return cached.token
      }
      const token = appleProviderToken({ keyId: config.keyId, teamId: config.teamId, key: config.key, now })
      cached = { fingerprint, token, mintedAt: nowMs }
      return token
    },
    clear() {
      cached = null
    },
  }
}

const ID_PATTERN = /^[A-Z0-9]{10}$/
const PEM_HEADER = '-----BEGIN PRIVATE KEY-----'
const PEM_FOOTER = '-----END PRIVATE KEY-----'

/**
 * Decodes an Apple `.p8` push key from Amplify Secrets, accepting multiline PEM, `\n`-escaped single-line PEM,
 * space-flattened PEM (when a single-line input turns newlines into spaces), or base64-encoded `.p8`. Returns null
 * when missing, Amplify placeholder text, or not a valid EC private key.
 */
function parseAppleKey(raw: string | undefined): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  let text = trimmed.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n')
  if (!text.includes(PEM_HEADER)) {
    const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim()
    if (!decoded.includes(PEM_HEADER)) return null
    text = decoded
  }
  const start = text.indexOf(PEM_HEADER)
  const end = text.indexOf(PEM_FOOTER, start + PEM_HEADER.length)
  if (start === -1 || end === -1) return null
  const body = text.slice(start + PEM_HEADER.length, end).replace(/\s+/g, '')
  if (!body) return null
  const pem = `${PEM_HEADER}\n${body}\n${PEM_FOOTER}\n`
  try {
    const privateKey = createPrivateKey(pem)
    return privateKey.asymmetricKeyType === 'ec' ? pem : null
  } catch {
    return null
  }
}

/**
 * Reads Apple push configuration from environment variables / Amplify secrets. Returns null if any value is unset,
 * Amplify placeholder text, or malformed — never throwing or exposing any secret value.
 */
export function appleConfig(env: {
  key?: string
  keyId?: string
  teamId?: string
  topic?: string
}): AppleConfig | null {
  const keyId = env.keyId?.trim() ?? ''
  const teamId = env.teamId?.trim() ?? ''
  const topic = env.topic?.trim() ?? ''
  if (!ID_PATTERN.test(keyId) || !ID_PATTERN.test(teamId) || !topic) return null
  const key = parseAppleKey(env.key)
  if (!key) return null
  return { key, keyId, teamId, topic }
}

/** Failure message with push address, key, provider token and IDs blanked out if they ever appear. */
function redact(e: unknown, secrets: string[]): string {
  const err = (e ?? {}) as { message?: unknown }
  const text =
    typeof e === 'string' ? e : typeof err.message === 'string' && err.message ? err.message : 'unknown error'
  return secrets.filter((s) => s.length > 0).reduce((t, s) => t.split(s).join('[hidden]'), text)
}

export function appleSender(
  config: AppleConfig,
  post: PostToApple,
  options?: { now?: () => Date; host?: string; cache?: TokenCache },
): Sender<AppleDevice> {
  const nowFn = options?.now ?? (() => new Date())
  const host = options?.host ?? APPLE_HOSTS.production
  const cache = options?.cache ?? createTokenCache()

  return async (device, message) => {
    let path: string
    try {
      path = applePath(device.address)
    } catch (e) {
      return { ok: false, gone: false, reason: redact(e, [device.address, config.key, config.keyId, config.teamId]) }
    }
    const now = nowFn()
    const { headers, payload } = appleRequest(message, { topic: config.topic, now })
    let token = ''
    try {
      token = cache.get(config, now)
      const { status, body } = await post({ host, path, headers, token, payload })
      const answer = appleAnswer(status, body)
      if (answer.outcome === 'accepted') return { ok: true }
      if (answer.outcome === 'gone') return { ok: false, gone: true, reason: answer.reason }
      if (answer.outcome === 'key-refused') cache.clear()
      return { ok: false, gone: false, reason: answer.reason }
    } catch (e) {
      return {
        ok: false,
        gone: false,
        reason: redact(e, [device.address, token, config.key, config.keyId, config.teamId]),
      }
    }
  }
}
