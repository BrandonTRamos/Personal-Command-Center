import { createRequire } from 'node:module'
import { join, dirname } from 'node:path'

interface Big {
  toString(radix: number): string
}
interface BigConstructor {
  new (value: string, radix: number): Big
  prototype: { modPow: (e: Big, m: Big, callback: (error: null, result: Big) => void) => Big }
}

// Trial only.
function modPow(base: bigint, exponent: bigint, modulus: bigint): bigint {
  let result = 1n
  let power = ((base % modulus) + modulus) % modulus
  for (let e = exponent; e > 0n; e >>= 1n) {
    if (e & 1n) result = (result * power) % modulus
    power = (power * power) % modulus
  }
  return result
}

const read = (value: Big): bigint => {
  const text = value.toString(16)
  return text.startsWith('-') ? -BigInt(`0x${text.slice(1)}`) : BigInt(`0x${text}`)
}

/**
 * Has Amplify work out its password proof with Node's own BigInt. The sums are the same: only its hand-written
 * arithmetic is replaced, as Amplify's React Native build does too. That arithmetic takes a large part of a second for
 * every sign-in, which made the sign-in tests most of the whole suite's time.
 */
export async function speedUpSignIn(): Promise<void> {
  const auth = dirname(createRequire(import.meta.url).resolve('@aws-amplify/auth/package.json'))
  const file = join(auth, 'dist/esm/providers/cognito/utils/srp/BigInteger/BigInteger.mjs')
  const { default: BigInteger } = (await import(/* @vite-ignore */ file)) as { default: BigConstructor }
  if (typeof BigInteger.prototype.modPow !== 'function')
    throw new Error('Amplify’s BigInteger has no modPow to replace')
  BigInteger.prototype.modPow = function (this: Big, e, m, callback) {
    const result = new BigInteger(modPow(read(this), read(e), read(m)).toString(16), 16)
    callback(null, result)
    return result
  }
}
