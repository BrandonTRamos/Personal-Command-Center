import { useCallback, useEffect, useRef, useState } from 'react'
import { mockApps, mockCosts, mockInstances } from '../data/mockAws'
import { STATE_AFTER } from '../../amplify/functions/aws-monitor/ec2'
import { backendConfigured, client } from './backend'
import { toAmplifyApp, type AmplifyApp } from './amplifyApps'
import { fromSavedCost, isChanging, toCostSnapshot, toInstance, type CostSnapshot, type Ec2Action, type Instance } from './aws'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import { useSavedCopy } from './useSavedCopy'

/** How often the open AWS page checks EC2. */
export const CHECK_EVERY_MS = 30_000
/** …and while an instance is starting or stopping, so other regions settle as quickly as us-east-1's pushed changes. */
export const CHECK_CHANGING_MS = 5_000

export type AwsCheck = {
  /** The last live check that answered (null until one has, this session). */
  checkedAt: Date | null
  /** Why the last check didn't work fully (a region unreachable, offline). */
  error: string | null
  /** The same for Amplify apps. */
  appsError: string | null
}

export type AwsApi = {
  /** Null until the list has loaded (or a saved copy shown). */
  instances: Instance[] | null
  /** Amplify apps (live), null until loaded. */
  apps: AmplifyApp[] | null
  cost: CostSnapshot | null
  check: AwsCheck
  /** The Refresh button: checks EC2 and fetches costs (unless fetched in the last 15 minutes). */
  refresh: () => void
  refreshing: boolean
  /** What Refresh did with costs, when worth saying ("updated in the last 15 minutes", or the error). */
  refreshNote: string | null
  /** Starts, stops or reboots an instance. Resolves to null when AWS accepted it, else why not. */
  control: (rec: Instance, action: Ec2Action) => Promise<string | null>
}

type CheckResult = { checkedAt: string; error?: string | null; appsError?: string | null; costs?: string | null; costError?: string | null }

/** One live check on the server (`costs`: also fetch costs). Null when it couldn't be made. */
async function checkAws(costs: boolean): Promise<CheckResult | null> {
  try {
    const res = await client!.mutations.checkAws({ costs })
    if (res.errors?.length || !res.data) throw new Error(res.errors?.map((e) => e.message).join('; ') || 'No answer')
    return res.data
  } catch (err) {
    console.error('AWS check failed', err)
    return null
  }
}

/** Start, stop or reboot on the server. The function writes the new state, which arrives over the subscription. */
async function controlEc2(rec: Instance, action: Ec2Action): Promise<string | null> {
  try {
    const res = await client!.mutations.controlEc2({ instanceId: rec.id, region: rec.region, action })
    if (res.errors?.length || !res.data) throw new Error(res.errors?.map((e) => e.message).join('; ') || 'No answer')
    return res.data.error ?? null
  } catch (err) {
    console.error('EC2 action failed', err)
    return navigator.onLine ? "Couldn't reach AWS. Nothing was changed." : "You're offline. Nothing was changed."
  }
}

const offline = () => (navigator.onLine ? "Couldn't reach AWS." : "You're offline.")

/** Checks on a timer while the page is on screen: every 30 s, or every 5 s while `changing`. */
function usePolling(tick: () => void, changing: boolean) {
  useEffect(() => {
    const id = window.setInterval(tick, changing ? CHECK_CHANGING_MS : CHECK_EVERY_MS)
    return () => window.clearInterval(id)
  }, [tick, changing])
}

function useBackendAws(): AwsApi {
  const resumed = useResumeCount()

  // EC2 instances: live from the Ec2Instance model (written by aws-monitor), shown from this device's copy until then.
  const ec2Copy = useSavedCopy<Instance>('ec2')
  const [instances, setInstances] = useState<Instance[] | null>(() => ec2Copy.saved?.map(toInstance) ?? null)
  const acceptEc2 = ec2Copy.accept
  useEffect(() => {
    const sub = client!.models.Ec2Instance.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptEc2(() => items.map((r) => toInstance(r)), isSynced)
        if (list) setInstances(list)
      },
      error: (err) => console.error('EC2 subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [acceptEc2, resumed])

  // Amplify apps: live from the AmplifyApp model (written by aws-monitor), shown from this device's copy until then.
  const appsCopy = useSavedCopy<AmplifyApp>('amplifyApps')
  const [apps, setApps] = useState<AmplifyApp[] | null>(() => appsCopy.saved ?? null)
  const acceptApps = appsCopy.accept
  useEffect(() => {
    const sub = client!.models.AmplifyApp.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptApps(() => items.map((r) => toAmplifyApp(r)), isSynced)
        if (list) setApps(list)
      },
      error: (err) => console.error('Amplify subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [acceptApps, resumed])

  // Costs: the single AwsCost row.
  const costCopy = useSavedCopy<CostSnapshot>('awsCost')
  const [cost, setCost] = useState<CostSnapshot | null>(() => {
    // A copy saved by an older app version has no project costs: show them as not available yet.
    const saved = costCopy.saved?.[0]
    return saved ? fromSavedCost(saved) : null
  })
  const acceptCost = costCopy.accept
  useEffect(() => {
    const sub = client!.models.AwsCost.observeQuery(paged()).subscribe({
      next: ({ items, isSynced }) => {
        const list = acceptCost(() => items.filter((r) => r.id === 'current').map(toCostSnapshot), isSynced)
        if (list) setCost(list[0] ?? null)
      },
      error: (err) => console.error('Cost subscription failed', err),
    })
    return () => sub.unsubscribe()
  }, [acceptCost, resumed])

  // Live checks: on open, on return to the app, and every 30 s while the page is on screen (5 s while one is changing).
  const [check, setCheck] = useState<AwsCheck>({ checkedAt: null, error: null, appsError: null })
  const polling = useRef(false)
  const record = useCallback((res: CheckResult | null) => {
    setCheck((c) =>
      res
        ? { checkedAt: new Date(res.checkedAt), error: res.error ?? null, appsError: res.appsError ?? null }
        : { ...c, error: offline(), appsError: offline() },
    )
  }, [])

  const tick = useCallback(() => {
    if (polling.current || document.visibilityState !== 'visible') return
    polling.current = true
    void checkAws(false).then((res) => {
      polling.current = false
      record(res)
    })
  }, [record])
  useEffect(() => {
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => document.removeEventListener('visibilitychange', tick)
  }, [tick, resumed])
  usePolling(tick, !!instances?.some((r) => isChanging(r.state)))

  const [refreshing, setRefreshing] = useState(false)
  const [refreshNote, setRefreshNote] = useState<string | null>(null)
  const refresh = useCallback(() => {
    if (refreshing) return
    setRefreshing(true)
    setRefreshNote(null)
    void checkAws(true).then((res) => {
      record(res)
      setRefreshing(false)
      if (res?.costs === 'recent') setRefreshNote('Costs were updated in the last 15 minutes.')
      else if (res?.costs === 'failed') setRefreshNote(res.costError ?? "Couldn't load costs.")
    })
  }, [refreshing, record])

  return { instances, apps, cost, check, refresh, refreshing, refreshNote, control: controlEc2 }
}

/** How long a demo instance takes to finish starting or stopping. */
const DEMO_SETTLE_MS = 6_000

/** Demo mode: generated instances and costs; checks and Refresh just pretend, and actions play out locally. */
function useLocalAws(): AwsApi {
  const [instances, setInstances] = useState(() => mockInstances(new Date()))
  const [cost] = useState(() => mockCosts(new Date()))
  const [apps] = useState(() => mockApps(new Date()))
  const [checkedAt, setCheckedAt] = useState(() => new Date())
  const [refreshing, setRefreshing] = useState(false)
  const tick = useCallback(() => setCheckedAt(new Date()), [])
  usePolling(tick, instances.some((r) => isChanging(r.state)))

  const control = useCallback(async (rec: Instance, action: Ec2Action) => {
    await new Promise((r) => window.setTimeout(r, 500))
    const patch = (fields: Partial<Instance>) => setInstances((list) => list.map((r) => (r.id === rec.id ? { ...r, ...fields } : r)))
    patch({ state: STATE_AFTER[action], lastAction: action, lastActionAt: new Date().toISOString() })
    if (action === 'reboot') return null
    window.setTimeout(() => {
      const started = action === 'start'
      patch({
        state: started ? 'running' : 'stopped',
        launchedAt: started ? new Date().toISOString() : rec.launchedAt,
        systemStatus: started ? 'initializing' : 'not-applicable',
        instanceStatus: started ? 'initializing' : 'not-applicable',
        publicIp: started ? (rec.elasticIp ? rec.publicIp : '18.207.44.120') : rec.elasticIp ? rec.publicIp : null,
      })
    }, DEMO_SETTLE_MS)
    return null
  }, [])

  const refresh = useCallback(() => {
    setRefreshing(true)
    window.setTimeout(() => {
      setCheckedAt(new Date())
      setRefreshing(false)
    }, 900)
  }, [])
  return { instances, apps, cost, check: { checkedAt, error: null, appsError: null }, refresh, refreshing, refreshNote: null, control }
}

/** The AWS page's data: EC2 instances and Amplify apps (live) and the account's costs. */
export const useAws = backendConfigured ? useBackendAws : useLocalAws
