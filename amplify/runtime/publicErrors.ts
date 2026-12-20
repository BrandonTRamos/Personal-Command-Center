// Never forward fetch or SDK errors. Their names, messages and nested causes can contain private URLs or records.
export function outlookFetchError(error: unknown): Error {
  const name = error instanceof Error ? error.name : undefined
  const cause = name === 'TypeError' || name === 'TimeoutError' || name === 'AbortError' ? name : 'network error'
  return new Error(`Couldn't reach the Outlook calendar feed (${cause}).`, { cause })
}

export function keyCreationError(): Error {
  return new Error('The key could not be created. Try again.', { cause: 'createAgentKey failed' })
}

export function decisionWriteError(): Error {
  return new Error('Could not save the response', { cause: 'Decision update failed' })
}

const keyCreationCategories = new Set([
  'AccessDeniedException',
  'ThrottlingException',
  'ProvisionedThroughputExceededException',
  'ResourceNotFoundException',
  'LimitExceededException',
  'ItemCollectionSizeLimitExceededException',
  'RequestLimitExceeded',
  'InternalServerError',
  'ServiceUnavailable',
  'ValidationException',
  'ConditionalCheckFailedException',
  'TimeoutError',
])

export function keyCreationCategory(error: unknown): string {
  const name = error instanceof Error ? error.name : undefined
  return name && keyCreationCategories.has(name) ? name : 'unknown error'
}
