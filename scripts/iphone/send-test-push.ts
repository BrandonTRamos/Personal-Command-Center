/**
 * Sends one notification straight to Apple's push service, from Brandon's machine, to the iPhone app (ticket 05's
 * test push). Asks for the phone's address, where Apple's push key is kept and the IDs that go with it, then says what
 * Apple answered in plain words. Saves nothing and prints no key, token or address.
 *
 *   npx tsx scripts/iphone/send-test-push.ts [--title T] [--body B] [--url /?page=orders] [--tag T] [--badge N] [--sandbox]
 *
 * The address is saved once notifications are on in the iPhone app (Settings > Notifications): in the AWS console,
 * DynamoDB > Tables > the PushDevice table (PushDevice-…-NONE) > Explore items, it is the `endpoint` of the row whose
 * `kind` is `apple`. The key is the .p8 file made in Apple's developer site (docs/push-notifications.txt, "Apple's push key"). The address, key and IDs are asked for, never taken
 * as arguments, so they don't land in the shell's history.
 */
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { parseArgs } from 'node:util'
import {
  APPLE_HOSTS,
  answerInWords,
  appleAnswer,
  applePath,
  appleProviderToken,
  appleRequest,
  appleTag,
} from '../../amplify/functions/notify/apple.ts'
import { postToApple } from '../../amplify/functions/notify/appleHttp.ts'

/** Where the push key is kept, beside the signing files (README, "Setting up signed builds"; not `api-key.p8`, the upload key). */
const KEYS_FOLDER = join(process.env.XDG_CONFIG_HOME || join(homedir(), '.config'), 'command-center-iphone')
const PUSH_KEY = join(KEYS_FOLDER, 'push-key.p8')

async function main() {
  const { values } = parseArgs({
    options: {
      title: { type: 'string', default: 'Test from Command Center' },
      body: { type: 'string', default: 'Sent by hand from the test script' },
      url: { type: 'string', default: '/?page=orders' },
      tag: { type: 'string', default: 'test' },
      badge: { type: 'string', default: '1' },
      sandbox: { type: 'boolean', default: false },
    },
  })
  const badge = Number(values.badge)
  if (!Number.isInteger(badge) || badge < 0) throw new Error('--badge must be a whole number, 0 or more (0 clears it).')
  const topic = (JSON.parse(readFileSync('capacitor.config.json', 'utf8')) as { appId: string }).appId

  const rl = createInterface({ input: process.stdin })
  // Lines are read in turn rather than with rl.question, which drops lines that arrive before it's asked (piped input).
  const lines = rl[Symbol.asyncIterator]()
  const ask = async (question: string, fallback = '') => {
    process.stdout.write(fallback ? `${question} [Enter for ${fallback}]: ` : `${question}: `)
    const line = await lines.next()
    if (line.done) throw new Error('Stopped before every answer was given. Nothing was sent.')
    return line.value.trim() || fallback
  }
  let address: string, keyPath: string, keyId: string, teamId: string
  try {
    address = (await ask("The phone's address (the endpoint of its kind = apple row in the PushDevice table)")).replace(
      /[\s<>]/g,
      '',
    )
    applePath(address)
    keyPath = expandHome(await ask("Where Apple's push key (.p8) is kept", existsSync(PUSH_KEY) ? PUSH_KEY : ''))
    if (!keyPath) throw new Error(`No key file given. It's normally in ${KEYS_FOLDER} (docs/push-notifications.txt).`)
    keyId = await ask(
      "The key's ID (10 characters, on Apple's Keys page)",
      /AuthKey_([A-Z0-9]{10})\.p8$/.exec(keyPath)?.[1] ?? '',
    )
    teamId = await ask('Your team ID (10 characters, Membership details on the developer site)')
    if (!/^[A-Z0-9]{10}$/.test(keyId) || !/^[A-Z0-9]{10}$/.test(teamId))
      throw new Error('The key ID and team ID are 10 capital letters and digits each.')
  } finally {
    rl.close()
  }

  let key: string
  try {
    key = readFileSync(keyPath, 'utf8')
  } catch {
    throw new Error("Couldn't read the key file at that path.")
  }
  const now = new Date()
  const service = values.sandbox ? 'sandbox' : 'production'
  const message = { title: values.title, body: values.body, url: values.url, tag: values.tag, badge }
  const { headers, payload } = appleRequest(message, { topic, now })
  const token = appleProviderToken({ keyId, teamId, key, now })

  console.log(`\nSending to ${topic} on Apple's ${service} push service:`)
  console.log(`  "${message.title}" / "${message.body}"`)
  console.log(`  tap goes to ${message.url} · tag ${appleTag(message.tag)} · badge ${badge} · expires in 15 minutes`)
  const { status, body } = await postToApple({
    host: APPLE_HOSTS[service],
    path: applePath(address),
    headers,
    token,
    payload,
  })
  const answer = appleAnswer(status, body)
  console.log(`\n${answerInWords(answer)}`)
  if (answer.outcome !== 'accepted') process.exitCode = 1
}

const expandHome = (path: string) => (path.startsWith('~/') ? join(homedir(), path.slice(2)) : path)

main().catch((e: unknown) => {
  // Our own messages only: none of them holds the key, the token or the address.
  console.error(`\n${e instanceof Error ? e.message : 'Something went wrong.'}`)
  process.exitCode = 1
})
