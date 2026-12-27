// A green main release is the signal the phone uses for an update. Test the workflow wiring as well as
// the scripts' own tests. Read YAML as data. Never run a signing or upload command here.
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { describe, expect, it } from 'vitest'

type Step = {
  id?: string
  run?: string
  if?: string
  env?: Record<string, string>
  'continue-on-error'?: boolean | string
}
type Job = { steps?: Step[]; 'continue-on-error'?: boolean | string }
type Workflow = {
  on: Record<string, unknown>
  concurrency: { group: string; queue?: string; 'cancel-in-progress'?: boolean | string }
  jobs: Record<string, Job>
}
const workflow = (name: string): Workflow => parse(readFileSync(`.github/workflows/${name}.yml`, 'utf8'))
const release = workflow('iphone-release')
const push = workflow('iphone-push')

describe('iPhone release signals', () => {
  it('queues a push behind an active release, even when the push will be skipped', () => {
    expect(push.on).toHaveProperty('push')
    expect(release.on).toHaveProperty('workflow_dispatch')
    expect(release.on).not.toHaveProperty('push')
    expect(push.concurrency.group).toBeTruthy()
    expect(push.concurrency.group).toBe(release.concurrency.group)
    for (const { concurrency } of [push, release]) {
      expect(concurrency['cancel-in-progress'] ?? false).toBe(false)
      expect(concurrency.queue).toBe('max')
    }
  })

  // The confirmation must belong to the same job. A rerun of a later job would have a different run_attempt.
  it.each([
    ['GitHub', 'scripts/iphone/release.sh upload', 'node scripts/iphone/testFlight.ts'],
    ['Xcode Cloud', 'node scripts/iphone/xcodeCloud.ts start', 'node scripts/iphone/xcodeCloud.ts wait'],
  ])('requires internal availability for the exact %s upload', (provider, upload, confirm) => {
    const jobs = Object.values(release.jobs).filter((job) => job.steps?.some((step) => step.run === upload))
    expect(jobs).toHaveLength(1)
    const [job] = jobs
    const steps = job.steps!
    const start = steps.findIndex((step) => step.run === upload)
    const check = steps.findIndex((step) => step.run === confirm)
    expect(check, 'confirm distribution after uploading').toBeGreaterThan(start)
    expect(job['continue-on-error'] ?? false).toBe(false)
    expect(steps[check]['continue-on-error'] ?? false).toBe(false)
    if (provider === 'Xcode Cloud') {
      // An opt-in branch pilot has the same distribution requirement as main.
      expect(steps[check].if).toBeUndefined()
      expect(steps[start].id).toBeTruthy()
      expect(steps[check].env?.CLOUD_RUN).toBe('${{ steps.' + steps[start].id + '.outputs.run }}')
    } else {
      expect([undefined, "github.ref == 'refs/heads/main'"]).toContain(steps[check].if)
      const build = steps.find((step) => step.run === 'scripts/iphone/release.sh archive')?.env?.BUILD_NUMBER
      expect(build).toContain('github.run_attempt')
      expect(steps[check].env?.BUILD_NUMBER).toBe(build)
    }
  })
})
