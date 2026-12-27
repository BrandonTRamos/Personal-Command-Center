import { spawnSync } from 'node:child_process'
import { expect, it } from 'vitest'
import { available } from './testFlight.ts'

const app = { type: 'apps', id: 'app', attributes: { bundleId: 'com.brandontramos.commandcenter' } }
const group = {
  type: 'betaGroups',
  id: 'owner',
  attributes: { isInternalGroup: true },
  relationships: { betaTesters: { data: [{ id: 'tester' }] } },
}
const build = {
  type: 'builds',
  id: 'build',
  attributes: { version: '81.2', processingState: 'VALID', expired: false },
  relationships: { buildBetaDetail: { data: { id: 'detail' } } },
}
const detail = { type: 'buildBetaDetails', id: 'detail', attributes: { internalBuildState: 'IN_BETA_TESTING' } }

function check(groups = [group], builds = [build], details = [detail], buildID?: string) {
  return available(
    '81.2',
    async (path, params) => {
      if (path === 'apps') return { data: [app] }
      expect(params['filter[app]']).toBe('app')
      if (path === 'betaGroups') return { data: groups }
      expect(path).toBe('builds')
      expect(params['filter[version]']).toBe('81.2')
      expect(params['filter[betaGroups]']).toBe('owner')
      return { data: builds, included: details }
    },
    buildID,
  )
}
it('requires distribution of this signed attempt to the internal group', async () => {
  expect(await check()).toBe(true)
  expect(await check([group], [build], [detail], 'other')).toBe(false)
  expect(await check([group], [build], [detail], 'build')).toBe(true)
  expect(await check([])).toBe(false)
  expect(await check([group, group])).toBe(false)
  expect(await check([{ ...group, relationships: { betaTesters: { data: [] } } }])).toBe(false)
  expect(await check([group], [])).toBe(false)
  for (const change of [{ version: '81.1' }, { expired: true }, { processingState: 'PROCESSING' }]) {
    expect(await check([group], [{ ...build, attributes: { ...build.attributes, ...change } }])).toBe(false)
  }
  expect(await check([group], [build], [{ ...detail, id: 'other' }])).toBe(false)
  expect(
    await check([group], [build], [{ ...detail, attributes: { internalBuildState: 'READY_FOR_BETA_TESTING' } }]),
  ).toBe(false)
})

// Run the actual release command against an in-memory Apple response sequence. A pilot once stopped
// at a successful archive even when no internal tester could install it. No account or network access.
it.each(['main', 't3/pilot'])('waits for the exact internal build on %s', (branch) => {
  function release(buildId: string) {
    const responses = {
      '/v1/ciBuildRuns/run': {
        data: {
          id: 'run',
          attributes: {
            executionProgress: 'COMPLETE',
            completionStatus: 'SUCCEEDED',
            number: 101,
            sourceCommit: { commitSha: 'abc' },
          },
        },
      },
      '/v1/ciBuildRuns/run/builds': { data: [{ id: 'uploaded', attributes: { version: '101' } }] },
      '/v1/apps': { data: [app] },
      '/v1/betaGroups': { data: [group] },
      '/v1/builds': {
        data: [{ ...build, id: buildId, attributes: { ...build.attributes, version: '101' } }],
        included: [detail],
      },
    }
    const preload = `
      import { generateKeyPairSync } from 'node:crypto'
      import { syncBuiltinESMExports } from 'node:module'
      import timers from 'node:timers/promises'
      timers.setTimeout = async () => {}
      syncBuiltinESMExports()
      process.env.API_KEY = generateKeyPairSync('ec', { namedCurve:'P-256' }).privateKey.export({type:'pkcs8',format:'pem'})
      const responses = ${JSON.stringify(responses)}
      globalThis.fetch = async url => Response.json(responses[new URL(url).pathname])
    `
    return spawnSync(
      process.execPath,
      ['--import', 'data:text/javascript,' + encodeURIComponent(preload), 'scripts/iphone/xcodeCloud.ts', 'wait'],
      {
        timeout: 5000,
        encoding: 'utf8',
        env: {
          CLOUD_RUN: 'run',
          GITHUB_SHA: 'abc',
          GITHUB_REF: 'refs/heads/' + branch,
          API_KEY_ID: 'test',
          API_ISSUER_ID: 'test',
        },
      },
    )
  }
  const ready = release('uploaded')
  expect(ready.status, ready.stderr).toBe(0)
  const unrelated = release('different')
  expect(unrelated.status, unrelated.stderr).toBe(1)
  expect(unrelated.stderr).toContain('unconfirmed')
})
