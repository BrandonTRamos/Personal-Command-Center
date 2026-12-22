// Run by more-updates.mjs. Real screens and hooks, with in-memory substitutes
// only for the generated data client, Cognito and browser push service.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { clock } from './demo.mjs'

const data = `
  export const backendConfigured = true, mcpUrl = null
  let loads = 0, saves = 0
  const offline = async () => { throw new Error('Offline') }
  export const client = {
    models: {
      NotificationSettings: {
        get: async () => ++loads === 1 ? offline() : { data: null },
        create: async row => ++saves === 1 ? offline() : { data: row },
      },
      PushDevice: {
        list: async () => window.verified ? { data: [{ id: 'device' }] } : offline(),
        delete: async () => ({ data: { id: 'device' } }),
      },
      Order: {
        observeQuery: () => ({ subscribe: () => ({ unsubscribe() {} }) }),
        update: offline,
      },
    },
    mutations: {
      checkAws: () => { window.awsChecks++ },
      syncCalendars: offline,
    },
    queries: { listAgentKeys: async () => ({ data: [] }) },
  }
`

const entry = `
  import { useState } from 'react'
  import { createRoot } from 'react-dom/client'
  import { More } from './src/screens/More'
  import { Orders } from './src/screens/Orders'
  import { SaveErrorToast } from './src/components/SaveErrorToast'
  import { SettingsSheet } from './src/components/SettingsSheet'
  import { resumeDataCache } from './src/lib/dataCache'
  import './src/index.css'

  window.awsChecks = 0
  const subscription = { endpoint: 'https://push.example/test', toJSON: () => ({}),
    unsubscribe: async () => { window.unsubscribed = true; return true } }
  Object.defineProperty(navigator, 'serviceWorker', { value: {
    getRegistration: async () => ({ pushManager: { getSubscription: async () => subscription }, getNotifications: async () => [] }),
  } })
  Object.defineProperty(Notification, 'permission', { value: window.permission })
  resumeDataCache()
  function Fixture() {
    const [settings, show] = useState(false)
    const [screen, navigate] = useState('more')
    const sync = { kind: 'ok', syncedAt: new Date(Date.now() - 120000), outlook: true }
    return <>
      {screen === 'orders'
        ? <Orders onBack={() => navigate('more')} />
        : <More active onNavigate={navigate} notes={[]} allTasks={[]} followUps={[]}
                onOpenSettings={() => show(true)} sync={sync} now={new Date()} />}
      {settings && <SettingsSheet onClose={() => show(false)} />}
      <SaveErrorToast />
    </>
  }
  createRoot(document.querySelector('main')).render(<Fixture />)
`

export async function states(browser, root, version, options) {
  const result = await build({
    stdin: { resolveDir: root, loader: 'jsx', contents: entry },
    write: false,
    bundle: true,
    outdir: 'out',
    jsx: 'automatic',
    loader: { '.woff2': 'dataurl', '.svg': 'dataurl' },
    define: { 'import.meta.env.MODE': '"production"', 'import.meta.env.CONFIGURED_BUILD': 'true' },
    plugins: [
      {
        name: 'local-services',
        setup(plugin) {
          plugin.onLoad({ filter: /\/src\/lib\/backend\.ts$/ }, () => ({ contents: data }))
          plugin.onResolve({ filter: /^aws-amplify\/auth$/ }, () => ({ path: 'auth', namespace: 'fixture' }))
          plugin.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({
            contents: 'export const signOut = async () => { window.signedOut = true }',
          }))
        },
      },
    ],
  })
  const page = await browser.newPage(options)
  page.setDefaultTimeout(8000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.clock.install({ time: new Date(clock) })
  await page.route('**/*', (route) => {
    if (route.request().url() === 'https://fixture.invalid/')
      return route.fulfill({ contentType: 'text/html', body: '<main class="app"></main>' })
    errors.push('unexpected request')
    return route.abort()
  })
  const current = version === 'current'
  const button = (name) => page.getByRole('button', { name, exact: true })
  for (const permission of ['denied', 'granted']) {
    await page.goto('https://fixture.invalid/')
    await page.evaluate((value) => {
      window.permission = value
    }, permission)
    await page.addStyleTag({ content: result.outputFiles.find((f) => f.path.endsWith('.css')).text })
    await page.addScriptTag({ content: result.outputFiles.find((f) => f.path.endsWith('.js')).text })
    await button(/^AWS (dashboard )?Instances, apps and costs/).waitFor()
    await button(/Net worth What you own and owe/).waitFor()
    await button(/Orders What’s on the way/).waitFor()
    await button(/^Notifications & Settings/).click()
    if (permission === 'denied') {
      assert.ok(await button('Notifications blocked in settings').isDisabled())
      continue
    }
    await page.getByText("Couldn't load your notification settings.").waitFor()
    await button('Try again').click()
    await button('Unable to verify notifications').waitFor()
    await page.evaluate(() => {
      window.verified = true
    })
    await button('Unable to verify notifications').click()
    await button('Notifications on').waitFor()
    await button(/Notifications & Settings Push on/).waitFor()
    assert.ok(!(await page.evaluate(() => window.unsubscribed)))
    await page.getByRole('switch', { name: 'New briefings' }).click()
    await button('Save').click()
    await page.getByText("Couldn't save. Try again.").waitFor()
    assert.ok(await page.getByRole('switch', { name: 'New briefings' }).isChecked())
    await button('Save').click()
    await page.getByText(/^Saved\. Applies/).waitFor()
    await button('Done').click()
    await page.getByText('Synced 2m ago').waitFor()
    await button(/^Calendar sync/).click()
    await page.getByText('Sync failed').waitFor()
    await page.clock.fastForward(6100)
    await page.getByText('Synced 2m ago').waitFor()
    await page.evaluate(() => {
      const now = new Date().toISOString()
      const save = (part, items) => localStorage.setItem('cc-data-' + part, JSON.stringify({ v: 2, items }))
      save('orders', [{ id: 'o', item: 'Demo parcel', status: 'shipped', createdAt: now, updatedAt: now }])
      save('netWorthAccounts', [{ id: 'n', name: 'Example', kind: 'cash' }])
      save('netWorthBalances', [{ accountId: 'n', date: now.slice(0, 10), amount: 12 }])
      save('ec2', [])
    })
    await button(/^Orders /).click()
    const arrived = button(/Mark “Demo parcel” arrived/)
    await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { value: false }))
    for (const dismiss of [true, false]) {
      // The old app had this button on the list itself.
      if (current) await button(/^Demo parcel/).click()
      await arrived.click()
      const alert = page.getByRole('alert')
      await alert.getByText("You're offline. Your change was undone.").waitFor()
      assert.ok(await button(/^Demo parcel/).isVisible())
      if (dismiss) await button('Dismiss').click()
      else await page.clock.fastForward(10100)
      await alert.waitFor({ state: 'hidden' })
    }
    await button('Back to More').click()
    await button(/Orders 1 on the way/).waitFor()
    await button(current ? 'AWS No instances' : /AWS dashboard No EC2/).waitFor()
    const netWorth = button(current ? 'Net worth Amounts hidden here' : /Net worth 1 account/)
    assert.doesNotMatch(await netWorth.innerText(), /\$/)
    assert.equal(await page.evaluate(() => window.awsChecks), 0)
    await button(/^Notifications & Settings/).click()
    await button('Sign out').click()
    await page.waitForFunction(() => window.signedOut)
    assert.ok(await page.evaluate(() => window.unsubscribed && !localStorage.getItem('cc-data-orders')))
  }
  assert.deepEqual(errors, [])
  await page.close()
  console.log(version, 'saved copies, alerts, permission, retries, sign out')
}
