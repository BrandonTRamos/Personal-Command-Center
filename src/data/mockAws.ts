// Demo data for the AWS page (no backend), generated relative to now.
import { addUtcDays, costWindow, monthForecast, nextMonthStart, utcDay, type CostDay } from '../../amplify/functions/aws-monitor/costs'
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
