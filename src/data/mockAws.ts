// Demo data for the AWS page (no backend), generated relative to now.
import { addUtcDays, costWindow, monthForecast, nextMonthStart, utcDay, type CostDay } from '../../amplify/functions/aws-monitor/costs'
import type { AmplifyApp, DeployJob } from '../lib/amplifyApps'
import type { CostSnapshot, Instance } from '../lib/aws'

export function mockInstances(now: Date): Instance[] {
  return [
    {
      id: 'i-0a1b2c3d4e5f60718',
      region: 'us-east-1',
      name: 'home-server',
      instanceType: 't3.small',
      state: 'running',
      systemStatus: 'ok',
      instanceStatus: 'ok',
      publicIp: '54.210.12.34',
      privateIp: '172.31.20.5',
      launchedAt: new Date(now.getTime() - 3 * 86_400_000 - 5 * 3_600_000).toISOString(),
      platform: 'Linux/UNIX',
      zone: 'us-east-1a',
      controllable: true,
      elasticIp: false,
      autoScalingGroup: null,
      lastAction: 'start',
      lastActionAt: new Date(now.getTime() - 3 * 86_400_000 - 5 * 3_600_000).toISOString(),
    },
    {
      id: 'i-09f8e7d6c5b4a3921',
      region: 'us-west-2',
      name: 'build-box',
      instanceType: 'c7g.large',
      state: 'stopped',
      systemStatus: 'not-applicable',
      instanceStatus: 'not-applicable',
      publicIp: null,
      privateIp: '172.31.4.18',
      launchedAt: null,
      platform: 'Linux/UNIX',
      zone: 'us-west-2b',
      controllable: true,
      elasticIp: false,
      autoScalingGroup: null,
      lastAction: null,
      lastActionAt: null,
    },
    {
      id: 'i-04c3b2a1f0e9d8c76',
      region: 'eu-west-1',
      name: 'vpn',
      instanceType: 't4g.nano',
      state: 'running',
      systemStatus: 'ok',
      instanceStatus: 'ok',
      publicIp: '52.48.7.91',
      privateIp: '172.31.9.40',
      launchedAt: new Date(now.getTime() - 41 * 86_400_000).toISOString(),
      platform: 'Linux/UNIX',
      zone: 'eu-west-1c',
      controllable: false,
      elasticIp: true,
      autoScalingGroup: null,
      lastAction: null,
      lastActionAt: null,
    },
  ]
}

export function mockCosts(now: Date): CostSnapshot {
  const { start, today } = costWindow(now)
  const days: CostDay[] = []
  for (let date = start, i = 0; date <= today; date = addUtcDays(date, 1), i++) {
    const wave = (n: number) => Math.round(n * (0.8 + 0.4 * Math.abs(Math.sin(i * 1.7))) * 1e4) / 1e4
    const services: Record<string, number> = {
      'AWS Amplify': wave(0.52),
      'Amazon Elastic Compute Cloud - Compute': wave(0.5),
      'EC2 - Other': wave(0.08),
      'AWS Secrets Manager': 0.0133,
      'Amazon Simple Storage Service': wave(0.011),
      'Amazon DynamoDB': wave(0.0046),
      'AWS AppSync': wave(0.039),
    }
    if (date.endsWith('-01')) services['Amazon Route 53'] = 1.0
    // Today is only partly in.
    if (date === today) for (const k of Object.keys(services)) services[k] = Math.round(services[k] * 0.3 * 1e4) / 1e4
    days.push({ date, services, total: Object.values(services).reduce((s, n) => s + n, 0) })
  }
  const left = (Date.parse(nextMonthStart(today)) - Date.parse(today)) / 86_400_000
  return {
    syncedAt: new Date(now.getTime() - 2 * 3_600_000).toISOString(),
    error: null,
    asOf: utcDay(now),
    currency: 'USD',
    days,
    monthForecast: monthForecast(days, today, left * 1.25),
  }
}

/** Demo Amplify apps: one deploying, one that failed, two deployed (one with a preview branch). */
export function mockApps(now: Date): AmplifyApp[] {
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()
  const job = (id: number, status: string, startedAgo: number, took: number | null, commitMessage: string | null): DeployJob => ({
    id: String(id),
    status,
    commitId: commitMessage ? `${id}f3a9c1e7b2d4085a6c9e1f2b3d4c5a6e7f8091a`.slice(0, 40) : null,
    commitMessage,
    startedAt: at(startedAgo),
    endedAt: took === null ? null : at(startedAgo - took),
    jobType: commitMessage ? 'RELEASE' : 'MANUAL',
  })
  return [
    {
      id: 'd2bie18ezxg8tg',
      region: 'us-east-1',
      name: 'Personal-Command-Center',
      repository: 'https://github.com/example/Personal-Command-Center',
      defaultDomain: 'd2bie18ezxg8tg.amplifyapp.com',
      productionBranch: 'main',
      jobs: [
        job(87, 'RUNNING', 4, null, 'Merge pull request #23 from example/t3/aws-amplify-apps'),
        job(86, 'SUCCEED', 3 * 60, 6, 'Merge pull request #22 from example/t3/ec2-controls'),
        job(85, 'SUCCEED', 3 * 60 + 30, 5, 'Merge pull request #21 from example/t3/aws-daily-colors'),
        job(84, 'FAILED', 26 * 60, 3, 'AWS page: costs by service'),
        job(83, 'SUCCEED', 50 * 60, 7, 'Merge pull request #20 from example/t3/aws-dashboard'),
      ],
      branches: [],
    },
    {
      id: 'd1wellbeing2x',
      region: 'us-east-1',
      name: 'Wellbeing-App-2',
      repository: 'https://github.com/example/Wellbeing-App-2',
      defaultDomain: 'd1wellbeing2x.amplifyapp.com',
      productionBranch: 'main',
      jobs: [job(12, 'FAILED', 20, 4, 'Add mood check-in reminders'), job(11, 'SUCCEED', 2 * 1440, 5, 'Weekly summary screen')],
      branches: [],
    },
    {
      id: 'd3familyphoto',
      region: 'us-east-1',
      name: 'family-photo-app',
      repository: 'https://github.com/example/family-photo-app',
      defaultDomain: 'd3familyphoto.amplifyapp.com',
      productionBranch: 'main',
      jobs: [job(41, 'SUCCEED', 2 * 60, 8, 'Album sharing links'), job(40, 'SUCCEED', 3 * 1440, 9, 'Faster thumbnails')],
      branches: [{ name: 'dev', stage: 'DEVELOPMENT', latest: job(18, 'SUCCEED', 5 * 60, 6, 'Try a new upload flow') }],
    },
    {
      id: 'd4wellbeing1',
      region: 'us-east-1',
      name: 'Wellbeing-App',
      repository: 'https://github.com/example/Wellbeing-App',
      defaultDomain: 'd4wellbeing1.amplifyapp.com',
      productionBranch: 'main',
      jobs: [job(30, 'SUCCEED', 9 * 1440, 4, null)],
      branches: [],
    },
  ]
}
