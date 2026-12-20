import { useCallback, useEffect, useRef, useState } from 'react'
import { mockApps, mockCosts, mockInstances } from '../data/mockAws'
import { STATE_AFTER } from '../../amplify/functions/aws-monitor/ec2'
import { backendConfigured, client } from './backend'
import { toAmplifyApp, type AmplifyApp } from './amplifyApps'
import {
  fromSavedCost,
  isChanging,
  toCostSnapshot,
  toInstance,
  type CostSnapshot,
  type Ec2Action,
  type Instance,
} from './aws'
import { paged } from './pageSize'
import { useResumeCount } from './resume'
import type { Schema } from '../../amplify/data/resource'
import { mapRows, readList } from './useLiveList'

export const CHECK_EVERY_MS = 30_000
export const CHECK_CHANGING_MS = 5_000
export type AwsCheck = { checkedAt: Date | null; error: string | null; appsError: string | null }

export type AwsApi = {
  instances: Instance[] | null
  apps: AmplifyApp[] | null
  cost: CostSnapshot | null
  check: AwsCheck
  refresh: () => void
  refreshing: boolean
  refreshNote: string | null
  control: (rec: Instance, action: Ec2Action) => Promise<string | null>
}

type CheckResult = {
  checkedAt: string
  error?: string | null
  appsError?: string | null
  costs?: string | null
  costError?: string | null
}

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
function usePolling(tick: () => void, changing: boolean) {
  useEffect(() => {
    const id = window.setInterval(tick, changing ? CHECK_CHANGING_MS : CHECK_EVERY_MS)
    return () => window.clearInterval(id)
  }, [tick, changing])
}

const useInstances = readList('ec2', 'EC2', () => client!.models.Ec2Instance.observeQuery(paged()), mapRows(toInstance))
const useApps = readList(
  'amplifyApps',
  'Amplify',
  () => client!.models.AmplifyApp.observeQuery(paged()),
  mapRows(toAmplifyApp),
)
const useCosts = readList(
  'awsCost',
  'Cost',
  () => client!.models.AwsCost.observeQuery(paged()),
  (rows: Schema['AwsCost']['type'][]) => rows.filter((r) => r.id === 'current').map(toCostSnapshot),
)

function useBackendAws(): AwsApi {
  const resumed = useResumeCount()
  const instances = useInstances((rows) => rows.map(toInstance))
  const apps = useApps()
  const cost = useCosts((rows) => (rows[0] ? [fromSavedCost(rows[0])] : []))?.[0] ?? null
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
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- resumed runs tick when connectivity returns even if visibility never changed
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

const DEMO_SETTLE_MS = 6_000

function useLocalAws(): AwsApi {
  const [instances, setInstances] = useState(() => mockInstances(new Date()))
  const [cost] = useState(() => mockCosts(new Date()))
  const [apps] = useState(() => mockApps(new Date()))
  const [checkedAt, setCheckedAt] = useState(() => new Date())
  const [refreshing, setRefreshing] = useState(false)
  const tick = useCallback(() => setCheckedAt(new Date()), [])
  usePolling(
    tick,
    instances.some((r) => isChanging(r.state)),
  )

  const control = useCallback(async (rec: Instance, action: Ec2Action) => {
    await new Promise((r) => window.setTimeout(r, 500))
    const patch = (fields: Partial<Instance>) =>
      setInstances((list) => list.map((r) => (r.id === rec.id ? { ...r, ...fields } : r)))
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
  return {
    instances,
    apps,
    cost,
    check: { checkedAt, error: null, appsError: null },
    refresh,
    refreshing,
    refreshNote: null,
    control,
  }
}

export const useAws = backendConfigured ? useBackendAws : useLocalAws
