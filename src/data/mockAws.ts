// Demo data for the AWS page (no backend), generated relative to now.
import {
  addUtcDays,
  costWindow,
  mergeProjectDays,
  monthForecast,
  nextMonthStart,
  utcDay,
  type ProjectCosts,
} from '../../amplify/functions/aws-monitor/costs'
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

/** Each demo project's daily services (before the day-to-day wobble), so their mixes differ. '' is Unallocated. */
const MOCK_PROJECTS: Record<string, Record<string, number>> = {
  'command-center': {
    'AWS Amplify': 0.21,
    'AWS AppSync': 0.039,
    'Amazon DynamoDB': 0.0046,
    'AWS Lambda': 0.002,
    'AWS Secrets Manager': 0.0133,
  },
  'wellbeing-app': {
    'AWS Amplify': 0.18,
    'Amazon DynamoDB': 0.012,
    'Amazon Cognito': 0.006,
    'Amazon Simple Storage Service': 0.004,
  },
  'family-photos': { 'AWS Amplify': 0.13, 'Amazon Simple Storage Service': 0.024, 'Amazon CloudFront': 0.017 },
  '': { 'Amazon Elastic Compute Cloud - Compute': 0.5, 'EC2 - Other': 0.08, 'AWS Cost Explorer': 0.02 },
}

export function mockCosts(now: Date): CostSnapshot {
  const { start, today } = costWindow(now)
  const projects: ProjectCosts[] = Object.keys(MOCK_PROJECTS).map((project) => ({ project, days: [] }))
  // A project tagged under an older name, before it was renamed: its own row, not merged with the new one.
  projects.push({ project: 'wellbeing', days: [] })
  for (let date = start, i = 0; date <= today; date = addUtcDays(date, 1), i++) {
    const wave = (n: number, k: number) => Math.round(n * (0.8 + 0.4 * Math.abs(Math.sin(i * 1.7 + k))) * 1e4) / 1e4
    projects.forEach((p, k) => {
      const services: Record<string, number> =
        p.project === 'wellbeing'
          ? i < 3
            ? { 'AWS Amplify': 0.05 }
            : {}
          : Object.fromEntries(Object.entries(MOCK_PROJECTS[p.project]).map(([name, n]) => [name, wave(n, k)]))
      if (p.project === '' && date.endsWith('-01')) services['Amazon Route 53'] = 1.0
      // Today is only partly in.
      if (date === today)
        for (const name of Object.keys(services)) services[name] = Math.round(services[name] * 0.3 * 1e4) / 1e4
      if (Object.keys(services).length > 0)
        p.days.push({ date, services, total: Object.values(services).reduce((s, n) => s + n, 0) })
    })
  }
  // The account is the sum of its projects, as on the server.
  const days = mergeProjectDays(projects)
  const left = (Date.parse(nextMonthStart(today)) - Date.parse(today)) / 86_400_000
  return {
    syncedAt: new Date(now.getTime() - 2 * 3_600_000).toISOString(),
    error: null,
    asOf: utcDay(now),
    currency: 'USD',
    days,
    monthForecast: monthForecast(days, today, left * 1.25),
    projects,
  }
}

/** Demo Amplify apps: one deploying, one that failed, two deployed (one with a preview branch). */
export function mockApps(now: Date): AmplifyApp[] {
  const at = (minutesAgo: number) => new Date(now.getTime() - minutesAgo * 60_000).toISOString()
  const job = (
    id: number,
    status: string,
    startedAgo: number,
    took: number | null,
    commitMessage: string | null,
  ): DeployJob => ({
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
      jobs: [
        job(12, 'FAILED', 20, 4, 'Add mood check-in reminders'),
        job(11, 'SUCCEED', 2 * 1440, 5, 'Weekly summary screen'),
      ],
      branches: [],
    },
    {
      id: 'd3familyphoto',
      region: 'us-east-1',
      name: 'family-photo-app',
      repository: 'https://github.com/example/family-photo-app',
      defaultDomain: 'd3familyphoto.amplifyapp.com',
      productionBranch: 'main',
      jobs: [
        job(41, 'SUCCEED', 2 * 60, 8, 'Album sharing links'),
        job(40, 'SUCCEED', 3 * 1440, 9, 'Faster thumbnails'),
      ],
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
