#!/usr/bin/env node
// One-time Google sign-in that produces the refresh token for the calendar sync (read-only access).
// It also lists your calendars so you can see how they'll be named in the app.
//
//   export GOOGLE_CLIENT_ID=...
//   read -rs GOOGLE_CLIENT_SECRET; export GOOGLE_CLIENT_SECRET
//   node scripts/google-auth.mjs
//
// Setup steps: docs/connect-google-calendar.txt
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import http from 'node:http'

const { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret } = process.env
if (!clientId || !clientSecret) {
  console.error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first. See docs/connect-google-calendar.txt.')
  process.exit(1)
}

const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'
const state = randomBytes(16).toString('hex')

// Google sends the browser back to this temporary local server with a one-time code.
const server = http.createServer()
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const redirectUri = `http://127.0.0.1:${server.address().port}`

const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
authUrl.search = new URLSearchParams({
  client_id: clientId,
  redirect_uri: redirectUri,
  response_type: 'code',
  scope: SCOPE,
  access_type: 'offline', // asks for a refresh token
  prompt: 'consent', // makes Google issue a new one even if you've approved before
  state,
}).toString()

console.log('\nOpen this URL in your browser and approve read-only calendar access:\n')
console.log(authUrl.href, '\n')
execFile('xdg-open', [authUrl.href], () => {}) // best effort; the URL above works either way

const code = await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('Timed out after 5 minutes waiting for approval.')), 300_000)
  server.on('request', (req, res) => {
    const url = new URL(req.url, redirectUri)
    if (url.pathname !== '/') return res.writeHead(404).end()
    const error = url.searchParams.get('error')
    const ok = !error && url.searchParams.get('state') === state && url.searchParams.get('code')
    res.writeHead(ok ? 200 : 400, { 'content-type': 'text/plain' })
    res.end(
      ok
        ? 'Approved. You can close this tab and go back to the terminal.'
        : `Sign-in failed: ${error ?? 'invalid response'}`,
    )
    clearTimeout(timer)
    if (ok) resolve(url.searchParams.get('code'))
    else reject(new Error(`Sign-in failed: ${error ?? 'state mismatch'}`))
  })
}).finally(() => server.close())

const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'content-type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: redirectUri,
    grant_type: 'authorization_code',
  }),
})
const tokens = await tokenRes.json()
if (!tokenRes.ok) throw new Error(`Token exchange failed: ${tokens.error_description ?? tokens.error}`)
if (!tokens.refresh_token) {
  throw new Error(
    'Google did not return a refresh token. Remove this app at https://myaccount.google.com/permissions and run the script again.',
  )
}

const calRes = await fetch('https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=250', {
  headers: { authorization: `Bearer ${tokens.access_token}` },
})
const calendars = calRes.ok ? ((await calRes.json()).items ?? []) : []

console.log('\nYour calendars (the sync includes the ones you own or can edit):\n')
for (const c of calendars) {
  const included = c.accessRole === 'owner' || c.accessRole === 'writer'
  console.log(
    `  ${included ? '[sync]' : '[skip]'}  ${c.summary}  (${c.accessRole})${c.primary ? '  primary' : ''}\n          id: ${c.id}`,
  )
}
console.log('\nRefresh token (treat it like a password; do not commit or share it):\n')
console.log(`  ${tokens.refresh_token}\n`)
console.log('Next: store it as the GOOGLE_REFRESH_TOKEN secret. See docs/connect-google-calendar.txt, step 4.')
