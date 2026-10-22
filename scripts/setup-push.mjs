#!/usr/bin/env node
// One-time setup for push notifications: creates the VAPID key pair that signs them.
// Writes the public key into amplify/functions/notify/vapid-public-key.ts (committed; not secret) and prints the
// private key, which you store as the VAPID_PRIVATE_KEY secret. Guide: docs/push-notifications.txt
//
//   node scripts/setup-push.mjs
import { readFileSync, writeFileSync } from 'node:fs'
import webpush from 'web-push'

const file = new URL('../amplify/functions/notify/vapid-public-key.ts', import.meta.url)
const current = readFileSync(file, 'utf8')
if (/VAPID_PUBLIC_KEY = '[^']+'/.test(current) && !process.argv.includes('--replace')) {
  console.error('Push is already set up (vapid-public-key.ts has a key). Run with --replace to make a new pair;')
  console.error('every device would then need to turn notifications off and on again.')
  process.exit(1)
}

const { publicKey, privateKey } = webpush.generateVAPIDKeys()
writeFileSync(file, current.replace(/VAPID_PUBLIC_KEY = '[^']*'/, `VAPID_PUBLIC_KEY = '${publicKey}'`))

console.log('\nWrote the public key to amplify/functions/notify/vapid-public-key.ts.\n')
console.log('Private key (store it as the VAPID_PRIVATE_KEY secret; do not commit or share it):\n')
console.log(`  ${privateKey}\n`)
console.log('Next: docs/push-notifications.txt, step 2.')
