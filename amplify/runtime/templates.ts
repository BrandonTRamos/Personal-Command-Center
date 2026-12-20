/**
 * Reading a synthesized backend (the CloudFormation templates `amplify/backend.ts`
 * writes) for its Lambda functions, for `scripts/lambda-runtimes-check.ts`.
 * Pure: the script reads the files and passes them in, by file name.
 */

import { nodeMajor } from './runtime'

/** A build's templates by file name, each the parsed JSON of a `*.template.json`. */
export type Templates = Record<string, unknown>

/** One Lambda function in a build: the template it's in, its CloudFormation identity (logical id) and its runtime. */
export interface LambdaFunction {
  template: string
  identity: string
  /** Unset for a function with no runtime of its own (a container image). */
  runtime: string | undefined
}

interface Resource {
  Type?: unknown
  Properties?: { Runtime?: unknown }
}

/** Every `AWS::Lambda::Function` in every template, by template then identity. */
export function lambdaFunctions(templates: Templates): LambdaFunction[] {
  const functions: LambdaFunction[] = []
  for (const name of Object.keys(templates).sort()) {
    const resources = (templates[name] as { Resources?: Record<string, Resource> } | null)?.Resources ?? {}
    for (const identity of Object.keys(resources).sort()) {
      const resource = resources[identity]
      if (resource?.Type !== 'AWS::Lambda::Function') continue
      const runtime = resource.Properties?.Runtime
      functions.push({ template: name, identity, runtime: typeof runtime === 'string' ? runtime : undefined })
    }
  }
  return functions
}

/** The functions on a Node.js older than `version` (a major version, such as `BACKEND_NODE_VERSION`); other languages never are. */
export function functionsOnOlderNode(functions: LambdaFunction[], version: number): LambdaFunction[] {
  return functions.filter((fn) => {
    const major = nodeMajor(fn.runtime)
    return major !== undefined && major < version
  })
}

/** A function's runtime as the check prints it, `(no runtime)` when it has none. */
export function runtimeText(fn: LambdaFunction): string {
  return fn.runtime ?? '(no runtime)'
}

/** One function as a line of the check's output: `<identity>  <runtime>  <template>`, the identity padded to `width`. */
export function functionLine(fn: LambdaFunction, width = 0): string {
  return `${fn.identity.padEnd(width)}  ${runtimeText(fn)}  ${fn.template}`
}

/** One difference between two builds: the template, where in it (keys and array positions), and the value before and after (undefined = not there). */
export interface Difference {
  template: string
  path: string[]
  before: unknown
  after: unknown
}

/** Every difference between two builds' templates, by template then place; a template in only one build is one difference. */
export function templateDifferences(before: Templates, after: Templates): Difference[] {
  const differences: Difference[] = []
  for (const name of keysOf(before, after)) {
    const add = (path: string[], a: unknown, b: unknown) =>
      differences.push({ template: name, path, before: a, after: b })
    compare(name in before ? before[name] : undefined, name in after ? after[name] : undefined, [], add)
  }
  return differences
}

function compare(a: unknown, b: unknown, path: string[], add: (path: string[], a: unknown, b: unknown) => void): void {
  if (
    a === undefined ||
    b === undefined ||
    !isContainer(a) ||
    !isContainer(b) ||
    Array.isArray(a) !== Array.isArray(b)
  ) {
    if (JSON.stringify(a) !== JSON.stringify(b)) add(path, a, b)
    return
  }
  const left = a as Record<string, unknown>
  const right = b as Record<string, unknown>
  const keys = Array.isArray(a) ? indexesOf(a, b as unknown[]) : keysOf(left, right)
  for (const key of keys)
    compare(
      Object.hasOwn(left, key) ? left[key] : undefined,
      Object.hasOwn(right, key) ? right[key] : undefined,
      [...path, key],
      add,
    )
}

function isContainer(value: unknown): value is object {
  return typeof value === 'object' && value !== null
}

function keysOf(a: object, b: object): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()
}

function indexesOf(a: unknown[], b: unknown[]): string[] {
  return Array.from({ length: Math.max(a.length, b.length) }, (_, index) => String(index))
}

/** Longest value a difference line shows before it's cut short. */
const VALUE_LIMIT = 200

/** One difference as a line of the check's output: `<template>  <place>: <before> -> <after>`. */
export function differenceLine({ template, path, before, after }: Difference): string {
  const place = path.length ? path.join('.') : '(whole template)'
  return `${template}  ${place}: ${valueText(before)} -> ${valueText(after)}`
}

function valueText(value: unknown): string {
  if (value === undefined) return '(not there)'
  const text = JSON.stringify(value)
  return text.length > VALUE_LIMIT ? `${text.slice(0, VALUE_LIMIT)}…` : text
}
