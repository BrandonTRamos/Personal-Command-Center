// Public half of the VAPID key pair that signs push notifications. Not secret: browsers need it to subscribe.
// Written by `node scripts/setup-push.mjs`; the private half is the VAPID_PRIVATE_KEY secret. Empty = push not set up.
export const VAPID_PUBLIC_KEY = ''
