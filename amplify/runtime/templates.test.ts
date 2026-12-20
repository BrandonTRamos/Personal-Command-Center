import { describe, expect, it } from 'vitest'
import { differenceLine, functionLine, functionsOnOlderNode, lambdaFunctions, templateDifferences } from './templates'

/** A CloudFormation template holding these resources. */
function template(resources: Record<string, { Type: string; Properties?: Record<string, unknown> }>) {
  return { Resources: resources }
}

const fn = (runtime?: string) => ({
  Type: 'AWS::Lambda::Function',
  Properties: runtime ? { Runtime: runtime, Handler: 'index.handler' } : { PackageType: 'Image' },
})

describe('the Lambda functions in a build', () => {
  it('lists every function in every template with its identity and runtime, and nothing else', () => {
    const functions = lambdaFunctions({
      'root.template.json': template({ mcplambda9D2E2626: fn('nodejs22.x'), Role: { Type: 'AWS::IAM::Role' } }),
      'data.nested.template.json': template({
        CustomCDKBucketDeployment: fn('python3.13'),
        notifylambda4A310AAC: fn('nodejs24.x'),
      }),
      'empty.nested.template.json': {},
    })

    expect(functions).toEqual([
      { template: 'data.nested.template.json', identity: 'CustomCDKBucketDeployment', runtime: 'python3.13' },
      { template: 'data.nested.template.json', identity: 'notifylambda4A310AAC', runtime: 'nodejs24.x' },
      { template: 'root.template.json', identity: 'mcplambda9D2E2626', runtime: 'nodejs22.x' },
    ])
  })

  it('lists a function with no runtime (a container image) as having none', () => {
    expect(lambdaFunctions({ 'root.template.json': template({ image: fn() }) })).toEqual([
      { template: 'root.template.json', identity: 'image', runtime: undefined },
    ])
  })
})

describe('functions on an older Node.js', () => {
  const at = (identity: string, runtime?: string) => ({ template: 'root.template.json', identity, runtime })

  it('names each function on a Node.js older than the version', () => {
    expect(
      functionsOnOlderNode([at('mcp', 'nodejs22.x'), at('notify', 'nodejs24.x'), at('linker', 'nodejs18.x')], 24),
    ).toEqual([at('mcp', 'nodejs22.x'), at('linker', 'nodejs18.x')])
  })

  it('finds none when every function is on that version, a newer one or another language', () => {
    expect(
      functionsOnOlderNode(
        [at('notify', 'nodejs24.x'), at('next', 'nodejs26.x'), at('deploy', 'python3.13'), at('image')],
        24,
      ),
    ).toEqual([])
  })
})

describe('a function, as the check prints it', () => {
  it('gives its identity, runtime and template, the identity padded to a column width', () => {
    expect(functionLine({ template: 'data.nested.template.json', identity: 'mcp', runtime: 'nodejs24.x' }, 6)).toBe(
      'mcp     nodejs24.x  data.nested.template.json',
    )
  })

  it('leaves the identity as it is without a width, and says when there is no runtime', () => {
    expect(functionLine({ template: 'root.template.json', identity: 'image', runtime: undefined })).toBe(
      'image  (no runtime)  root.template.json',
    )
  })
})

describe('the differences between two builds', () => {
  const url = (hash: string) => ({ 'Fn::Join': ['', ['https://s3.', { Ref: 'AWS::Region' }, '/', `${hash}.json`]] })
  const build = (runtime: string, hash: string) => ({
    'root.template.json': template({
      data: { Type: 'AWS::CloudFormation::Stack', Properties: { TemplateURL: url(hash) } },
    }),
    'data.nested.template.json': template({
      mcp: fn(runtime),
      Role: { Type: 'AWS::IAM::Role', Properties: { Path: '/' } },
    }),
  })

  it('finds none between the same build, whatever order its keys are in', () => {
    const reordered = {
      'data.nested.template.json': template({
        Role: { Type: 'AWS::IAM::Role', Properties: { Path: '/' } },
        mcp: fn('nodejs22.x'),
      }),
      'root.template.json': build('nodejs22.x', 'aaa')['root.template.json'],
    }
    expect(templateDifferences(build('nodejs22.x', 'aaa'), reordered)).toEqual([])
  })

  it('lists each changed value with its template, where it is, and before and after, inside arrays too', () => {
    expect(templateDifferences(build('nodejs22.x', 'aaa'), build('nodejs24.x', 'bbb'))).toEqual([
      {
        template: 'data.nested.template.json',
        path: ['Resources', 'mcp', 'Properties', 'Runtime'],
        before: 'nodejs22.x',
        after: 'nodejs24.x',
      },
      {
        template: 'root.template.json',
        path: ['Resources', 'data', 'Properties', 'TemplateURL', 'Fn::Join', '1', '3'],
        before: 'aaa.json',
        after: 'bbb.json',
      },
    ])
  })

  it('lists what is only in one build: a property, an array item or a whole template', () => {
    const before = {
      'a.template.json': template({
        fn: { Type: 'AWS::Lambda::Function', Properties: { Runtime: 'nodejs22.x', Layers: ['one'] } },
      }),
      'gone.template.json': {},
    }
    const after = {
      'a.template.json': template({
        fn: { Type: 'AWS::Lambda::Function', Properties: { Layers: ['one', 'two'], MemorySize: 512 } },
      }),
      'new.template.json': {},
    }

    expect(templateDifferences(before, after)).toEqual([
      {
        template: 'a.template.json',
        path: ['Resources', 'fn', 'Properties', 'Layers', '1'],
        before: undefined,
        after: 'two',
      },
      {
        template: 'a.template.json',
        path: ['Resources', 'fn', 'Properties', 'MemorySize'],
        before: undefined,
        after: 512,
      },
      {
        template: 'a.template.json',
        path: ['Resources', 'fn', 'Properties', 'Runtime'],
        before: 'nodejs22.x',
        after: undefined,
      },
      { template: 'gone.template.json', path: [], before: {}, after: undefined },
      { template: 'new.template.json', path: [], before: undefined, after: {} },
    ])
  })
})

describe('a difference, as the check prints it', () => {
  it('says where it is and the value before and after', () => {
    expect(
      differenceLine({
        template: 'data.nested.template.json',
        path: ['Resources', 'mcp', 'Properties', 'Runtime'],
        before: 'nodejs22.x',
        after: 'nodejs24.x',
      }),
    ).toBe('data.nested.template.json  Resources.mcp.Properties.Runtime: "nodejs22.x" -> "nodejs24.x"')
  })

  it('says when a side has nothing, names a whole template, and shortens a long value', () => {
    expect(differenceLine({ template: 'a.template.json', path: ['MemorySize'], before: undefined, after: 512 })).toBe(
      'a.template.json  MemorySize: (not there) -> 512',
    )
    const line = differenceLine({
      template: 'new.template.json',
      path: [],
      before: undefined,
      after: { Resources: { x: 'y'.repeat(500) } },
    })
    expect(line.startsWith('new.template.json  (whole template): (not there) -> {"Resources":{"x":"yyy')).toBe(true)
    expect(line.endsWith('…')).toBe(true)
    expect(line.length).toBeLessThan(300)
  })
})
