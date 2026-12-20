// Match Amplify's token orchestrator: network/service/rate-limit failures retain the offline session.
const AUTH_FAILURES = [
  'UserUnAuthenticatedException',
  'NotAuthorizedException',
  'TokenRevokedException',
  'UserNotFoundException',
  'PasswordResetRequiredException',
  'UserNotConfirmedException',
  'RefreshTokenReuseException',
]

export function isAuthenticationFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('name' in error) || typeof error.name !== 'string') return false
  const name = error.name
  return AUTH_FAILURES.some((failure) => name.startsWith(failure))
}

/** Only known transport/service failures permit a cached session after an offline launch. */
export function isTransientAuthFailure(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('name' in error)) return false
  return [
    'NetworkError',
    'AbortError',
    'TimeoutError',
    'TooManyRequestsException',
    'ServiceUnavailableException',
    'InternalErrorException',
    'InternalFailure',
  ].includes(String(error.name))
}
