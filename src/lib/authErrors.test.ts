import { describe, expect, it } from 'vitest'
import { isAuthenticationFailure } from './authErrors'

describe('session failure classification', () => {
  it.each([
    'UserUnAuthenticatedException',
    'NotAuthorizedException',
    'TokenRevokedException',
    'UserNotFoundException',
    'PasswordResetRequiredException',
    'UserNotConfirmedException',
    'RefreshTokenReuseException',
  ])('ends the session for %s', (name) => {
    expect(isAuthenticationFailure({ name })).toBe(true)
  })

  it.each([
    'NetworkError',
    'AbortError',
    'TimeoutError',
    'TooManyRequestsException',
    'ServiceUnavailableException',
    'InternalErrorException',
    'UnknownError',
  ])('preserves offline content for %s', (name) => {
    expect(isAuthenticationFailure({ name })).toBe(false)
  })

  it('does not infer logout from an arbitrary error message', () => {
    expect(isAuthenticationFailure(new Error('Could not refresh expired token: network unavailable'))).toBe(false)
    expect(isAuthenticationFailure(undefined)).toBe(false)
  })
})
