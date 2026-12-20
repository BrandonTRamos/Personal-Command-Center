import { App, CfnResource, NestedStack, Stack } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { Runtime, RuntimeFamily } from 'aws-cdk-lib/aws-lambda'
import type { Construct } from 'constructs'
import { describe, expect, it } from 'vitest'
import { lambda } from '../test/lambda'
import { raiseNodeVersion } from './runtime'

/**
 * A function made as a raw `AWS::Lambda::Function` resource, as the CDK's own
 * providers (such as S3's auto-delete objects) make theirs.
 */
function rawLambda(scope: Construct, id: string, runtime: string) {
  return new CfnResource(scope, id, {
    type: 'AWS::Lambda::Function',
    properties: {
      Runtime: runtime,
      Handler: 'index.handler',
      Role: 'arn:aws:iam::123456789012:role/function',
      Code: { ZipFile: 'exports.handler = async () => {}' },
    },
  })
}

/** Each function's runtime in the synthesized template of this stack, by the function's id. */
function runtimes(stack: Stack): Record<string, string> {
  const functions = Template.fromStack(stack).findResources('AWS::Lambda::Function')
  return Object.fromEntries(
    Object.entries(functions).map(([id, resource]) => [id.replace(/[0-9A-F]{8}$/, ''), resource.Properties.Runtime]),
  )
}

describe('the backend Node version', () => {
  it('raises a function on Node 22 to Node 24', () => {
    const backend = new Stack(new App(), 'Backend')
    lambda(backend, 'subscribe', Runtime.NODEJS_22_X)
    raiseNodeVersion(backend)

    expect(runtimes(backend)).toEqual({ subscribe: 'nodejs24.x' })
  })

  it('leaves a function on Node 24 or a newer Node as it is', () => {
    const backend = new Stack(new App(), 'Backend')
    lambda(backend, 'current', Runtime.NODEJS_24_X)
    lambda(backend, 'newer', new Runtime('nodejs26.x', RuntimeFamily.NODEJS, { supportsInlineCode: true }))
    raiseNodeVersion(backend)

    expect(runtimes(backend)).toEqual({ current: 'nodejs24.x', newer: 'nodejs26.x' })
  })

  it('leaves a function on another language as it is', () => {
    const backend = new Stack(new App(), 'Backend')
    lambda(backend, 'python', Runtime.PYTHON_3_13)
    raiseNodeVersion(backend)

    expect(runtimes(backend)).toEqual({ python: 'python3.13' })
  })

  it('raises a function made as a raw resource, as the CDK makes its own, and leaves one on another language', () => {
    const backend = new Stack(new App(), 'Backend')
    rawLambda(backend, 'autoDeleteObjects', 'nodejs22.x')
    rawLambda(backend, 'bucketDeployment', 'python3.13')
    raiseNodeVersion(backend)

    expect(runtimes(backend)).toEqual({ autoDeleteObjects: 'nodejs24.x', bucketDeployment: 'python3.13' })
  })

  it('raises functions in nested stacks, and functions made after it is applied', () => {
    const backend = new Stack(new App(), 'Backend')
    const data = new NestedStack(backend, 'data')
    lambda(data, 'subscribe', Runtime.NODEJS_22_X)
    raiseNodeVersion(backend)
    // Amplify makes its branch linker, and the data schema's functions, after the backend is defined.
    lambda(backend, 'linker', Runtime.NODEJS_22_X)
    const addedLater = new NestedStack(backend, 'function')
    lambda(addedLater, 'addedLater', Runtime.NODEJS_20_X)

    expect(runtimes(backend)).toEqual({ linker: 'nodejs24.x' })
    expect(runtimes(data)).toEqual({ subscribe: 'nodejs24.x' })
    expect(runtimes(addedLater)).toEqual({ addedLater: 'nodejs24.x' })
  })

  it('changes nothing but the runtime: the same resources with the same identities and properties', () => {
    const build = (withRule: boolean) => {
      const backend = new Stack(new App(), 'Backend')
      const data = new NestedStack(backend, 'data')
      lambda(backend, 'subscribe', Runtime.NODEJS_22_X)
      lambda(data, 'current', Runtime.NODEJS_24_X)
      rawLambda(backend, 'autoDeleteObjects', 'nodejs22.x')
      if (withRule) raiseNodeVersion(backend)
      return { backend: Template.fromStack(backend).toJSON(), data: Template.fromStack(data).toJSON() }
    }
    const without = build(false)
    const raised = build(true)
    expect(Object.keys(raised.backend.Resources)).toEqual(Object.keys(without.backend.Resources))
    expect(Object.keys(raised.data.Resources)).toEqual(Object.keys(without.data.Resources))
    // Put each function's runtime back to what it was without the rule: then nothing else may differ.
    for (const template of ['backend', 'data'] as const) {
      for (const [id, resource] of Object.entries(
        raised[template].Resources as Record<string, { Type: string; Properties: { Runtime: string } }>,
      )) {
        if (resource.Type === 'AWS::Lambda::Function')
          resource.Properties.Runtime = without[template].Resources[id].Properties.Runtime
      }
    }
    expect(raised).toEqual(without)
  })
})
