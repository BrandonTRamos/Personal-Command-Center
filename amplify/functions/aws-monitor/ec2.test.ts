import { describe, expect, it } from 'vitest'
import { diffInstances, fromStored, regionInstances, toInstanceRecord, triggerOf, type InstanceRecord } from './ec2'

const rec = (over: Partial<InstanceRecord> = {}): InstanceRecord => ({
  id: 'i-1',
  region: 'us-east-1',
  name: 'web',
  instanceType: 't3.micro',
  state: 'running',
  systemStatus: 'ok',
  instanceStatus: 'ok',
  publicIp: '3.3.3.3',
  privateIp: '10.0.0.1',
  launchedAt: '2026-11-01T12:00:00.000Z',
  platform: 'Linux/UNIX',
  zone: 'us-east-1a',
  ...over,
})

describe('toInstanceRecord', () => {
  it('maps the API shape, taking the name from the Name tag', () => {
    expect(
      toInstanceRecord(
        'us-east-1',
        {
          InstanceId: 'i-1',
          InstanceType: 't3.micro',
          State: { Name: 'running' },
          Tags: [{ Key: 'env', Value: 'x' }, { Key: 'Name', Value: ' web ' }],
          PublicIpAddress: '3.3.3.3',
          PrivateIpAddress: '10.0.0.1',
          LaunchTime: new Date('2026-11-01T12:00:00Z'),
          PlatformDetails: 'Linux/UNIX',
          Placement: { AvailabilityZone: 'us-east-1a' },
        },
        { InstanceId: 'i-1', SystemStatus: { Status: 'ok' }, InstanceStatus: { Status: 'ok' } },
      ),
    ).toEqual(rec())
  })

  it('leaves out what is missing', () => {
    expect(toInstanceRecord('eu-west-1', { InstanceId: 'i-2', State: { Name: 'stopped' } })).toEqual({
      id: 'i-2',
      region: 'eu-west-1',
      name: null,
      instanceType: null,
      state: 'stopped',
      systemStatus: null,
      instanceStatus: null,
      publicIp: null,
      privateIp: null,
      launchedAt: null,
      platform: null,
      zone: null,
    })
    expect(toInstanceRecord('eu-west-1', {})).toBeNull()
  })
})

describe('regionInstances', () => {
  it('pairs instances across reservations with their status checks', () => {
    const list = regionInstances(
      'us-east-1',
      [{ Instances: [{ InstanceId: 'i-1', State: { Name: 'running' } }] }, { Instances: [{ InstanceId: 'i-2', State: { Name: 'stopped' } }] }],
      [{ InstanceId: 'i-1', SystemStatus: { Status: 'initializing' }, InstanceStatus: { Status: 'ok' } }],
    )
    expect(list.map((r) => [r.id, r.systemStatus, r.instanceStatus])).toEqual([
      ['i-1', 'initializing', 'ok'],
      ['i-2', null, null],
    ])
  })
})

describe('diffInstances', () => {
  it('creates new, updates changed and leaves unchanged rows alone', () => {
    const stored = [rec(), rec({ id: 'i-2' })]
    const fresh = [rec(), rec({ id: 'i-2', state: 'stopping' }), rec({ id: 'i-3' })]
    const diff = diffInstances(stored, fresh, ['us-east-1'])
    expect(diff.create.map((r) => r.id)).toEqual(['i-3'])
    expect(diff.update.map((r) => r.id)).toEqual(['i-2'])
    expect(diff.remove).toEqual([])
  })

  it("removes instances gone from a checked region, but keeps those in a region that couldn't be checked", () => {
    const stored = [rec(), rec({ id: 'i-9', region: 'eu-west-1' })]
    expect(diffInstances(stored, [], ['us-east-1']).remove).toEqual(['i-1'])
  })

  it('compares stored rows by their fields only', () => {
    const stored = fromStored({ ...rec(), createdAt: 'x', updatedAt: 'y' } as InstanceRecord)
    expect(diffInstances([stored], [rec()], ['us-east-1']).update).toEqual([])
  })
})

describe('triggerOf', () => {
  it('tells the app check, a state change and the schedule apart', () => {
    expect(triggerOf({ arguments: { costs: true }, info: { fieldName: 'checkAws' } })).toEqual({ kind: 'check', costs: true })
    expect(triggerOf({ arguments: {}, fieldName: 'checkAws' })).toEqual({ kind: 'check', costs: false })
    expect(
      triggerOf({
        source: 'aws.ec2',
        'detail-type': 'EC2 Instance State-change Notification',
        region: 'us-east-1',
        detail: { 'instance-id': 'i-1', state: 'stopped' },
      }),
    ).toEqual({ kind: 'state-change', instanceId: 'i-1', region: 'us-east-1' })
    expect(triggerOf({ source: 'aws.events', 'detail-type': 'Scheduled Event' })).toEqual({ kind: 'schedule' })
  })
})
