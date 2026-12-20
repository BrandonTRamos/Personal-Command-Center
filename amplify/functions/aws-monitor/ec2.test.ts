import { describe, expect, it } from 'vitest'
import {
  actionsFor,
  controlError,
  controlRefusal,
  controlRequest,
  diffInstances,
  fromStored,
  regionInstances,
  toInstanceRecord,
  triggerOf,
  type InstanceRecord,
} from './ec2'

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
  controllable: false,
  elasticIp: false,
  autoScalingGroup: null,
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
          Tags: [
            { Key: 'env', Value: 'x' },
            { Key: 'Name', Value: ' web ' },
          ],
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
      controllable: false,
      elasticIp: false,
      autoScalingGroup: null,
    })
    expect(toInstanceRecord('eu-west-1', {})).toBeNull()
  })

  it('reads the control tag (any case) and the Auto Scaling group', () => {
    const tagged = (Value: string) =>
      toInstanceRecord('us-east-1', { InstanceId: 'i-1', Tags: [{ Key: 'command-center:control', Value }] })
    expect(tagged('true')?.controllable).toBe(true)
    expect(tagged(' TRUE ')?.controllable).toBe(true)
    expect(tagged('yes')?.controllable).toBe(false)
    expect(
      toInstanceRecord('us-east-1', {
        InstanceId: 'i-1',
        Tags: [{ Key: 'aws:autoscaling:groupName', Value: 'web-asg' }],
      })?.autoScalingGroup,
    ).toBe('web-asg')
  })

  it('tells an Elastic IP from an auto-assigned one', () => {
    const withOwner = (IpOwnerId: string) =>
      toInstanceRecord('us-east-1', {
        InstanceId: 'i-1',
        PublicIpAddress: '3.3.3.3',
        NetworkInterfaces: [{ Association: { PublicIp: '3.3.3.3', IpOwnerId } }],
      })?.elasticIp
    expect(withOwner('amazon')).toBe(false)
    expect(withOwner('123456789012')).toBe(true)
    expect(toInstanceRecord('us-east-1', { InstanceId: 'i-1' })?.elasticIp).toBe(false)
  })
})

describe('regionInstances', () => {
  it('pairs instances across reservations with their status checks', () => {
    const list = regionInstances(
      'us-east-1',
      [
        { Instances: [{ InstanceId: 'i-1', State: { Name: 'running' } }] },
        { Instances: [{ InstanceId: 'i-2', State: { Name: 'stopped' } }] },
      ],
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
    const stored = fromStored({
      ...rec(),
      createdAt: 'x',
      updatedAt: 'y',
      lastAction: 'stop',
      lastActionAt: 'z',
    } as InstanceRecord)
    expect(diffInstances([stored], [rec()], ['us-east-1']).update).toEqual([])
  })

  it('reads rows saved before the control fields existed', () => {
    const { controllable, elasticIp, autoScalingGroup, ...old } = rec()
    void [controllable, elasticIp, autoScalingGroup]
    expect(fromStored(old)).toEqual(rec())
    expect(diffInstances([fromStored(old)], [rec({ controllable: true })], ['us-east-1']).update).toHaveLength(1)
  })
})

describe('triggerOf', () => {
  it('tells the app check, a state change and the schedule apart', () => {
    expect(triggerOf({ arguments: { costs: true }, info: { fieldName: 'checkAws' } })).toEqual({
      kind: 'check',
      costs: true,
    })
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

  it('sends an Amplify deploy status change to that app', () => {
    expect(
      triggerOf({
        source: 'aws.amplify',
        'detail-type': 'Amplify Deployment Status Change',
        region: 'us-east-1',
        detail: { appId: 'd2bie18ezxg8tg', branchName: 'main', jobId: '87', jobStatus: 'STARTED' },
      }),
    ).toEqual({ kind: 'deploy-change', appId: 'd2bie18ezxg8tg', region: 'us-east-1' })
  })

  it('sends controlEc2 to the controls, with its arguments', () => {
    const args = { instanceId: 'i-1', region: 'us-east-1', action: 'stop' }
    expect(triggerOf({ arguments: args, info: { fieldName: 'controlEc2' } })).toEqual({ kind: 'control', args })
    expect(triggerOf({ arguments: args, fieldName: 'controlEc2' })).toEqual({ kind: 'control', args })
  })
})

describe('actionsFor', () => {
  it('starts stopped instances and stops or reboots running ones', () => {
    expect(actionsFor('stopped')).toEqual(['start'])
    expect(actionsFor('running')).toEqual(['stop', 'reboot'])
    for (const state of ['pending', 'stopping', 'shutting-down', 'terminated', 'unknown'])
      expect(actionsFor(state)).toEqual([])
  })
})

describe('controlRequest', () => {
  const ok = { action: 'stop', instanceId: 'i-0a1b2c3d4e5f60718', region: 'ap-southeast-2' }
  it('accepts a known action on an instance id and region', () => {
    expect(controlRequest(ok)).toEqual(ok)
    expect(controlRequest({ ...ok, instanceId: 'i-0a1b2c3d' })).toEqual({ ...ok, instanceId: 'i-0a1b2c3d' })
    expect(controlRequest({ ...ok, region: 'us-gov-west-1' })).toEqual({ ...ok, region: 'us-gov-west-1' })
  })
  it('refuses anything else', () => {
    expect(controlRequest({ ...ok, action: 'terminate' })).toEqual({ error: 'Unknown action.' })
    expect(controlRequest({ ...ok, action: undefined })).toEqual({ error: 'Unknown action.' })
    expect(controlRequest({ ...ok, instanceId: 'i-*' })).toEqual({ error: 'Not an instance id.' })
    expect(controlRequest({ ...ok, instanceId: 'vol-0a1b2c3d' })).toEqual({ error: 'Not an instance id.' })
    expect(controlRequest({ ...ok, region: 'us-east-1/../x' })).toEqual({ error: 'Not a region.' })
  })
})

describe('controlRefusal', () => {
  it('needs the tag and a state the action fits', () => {
    expect(controlRefusal(undefined, 'start')).toMatch(/doesn't exist/)
    expect(controlRefusal(rec(), 'stop')).toBe("This instance isn't tagged command-center:control = true.")
    expect(controlRefusal(rec({ controllable: true }), 'stop')).toBeNull()
    expect(controlRefusal(rec({ controllable: true }), 'reboot')).toBeNull()
    expect(controlRefusal(rec({ controllable: true }), 'start')).toBe("It's running right now, so it can't be started.")
    expect(controlRefusal(rec({ controllable: true, state: 'stopping' }), 'stop')).toBe(
      "It's stopping right now, so it can't be stopped.",
    )
    expect(controlRefusal(rec({ controllable: true, state: 'stopped' }), 'start')).toBeNull()
  })
})

describe('controlError', () => {
  it("gives AWS's reason, without the encoded blob on permission errors", () => {
    expect(
      controlError({
        name: 'UnauthorizedOperation',
        message: 'You are not authorized. Encoded authorization failure message: AbC…',
      }),
    ).toBe("AWS refused: the instance isn't tagged command-center:control = true.")
    expect(
      controlError({
        name: 'UnsupportedOperation',
        message: 'The instance  i-1 is a spot instance\n and cannot be stopped.',
      }),
    ).toBe('AWS refused: The instance i-1 is a spot instance and cannot be stopped.')
    expect(controlError({ name: 'TimeoutError' })).toBe("Couldn't reach AWS (TimeoutError).")
    expect(controlError(null)).toBe("Couldn't reach AWS (unknown error).")
  })
})
