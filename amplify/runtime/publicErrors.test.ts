import { expect, it } from 'vitest'
import { decisionWriteError, keyCreationError, outlookFetchError } from './publicErrors'

it.each(['TypeError', 'TimeoutError', 'AbortError'])('keeps only the Outlook fetch category %s', (name) => {
  const failure = Object.assign(new Error('https://example.invalid/private.ics'), { name })
  const error = outlookFetchError(failure)
  expect(error.message).toBe(`Couldn't reach the Outlook calendar feed (${name}).`)
  expect(error.cause).toBe(name)
})

it('discards unknown Outlook error names, messages and nested causes', () => {
  const failure = new Error('https://example.invalid/private.ics', { cause: new Error('private record') })
  failure.name = 'PrivateCalendarName'
  const error = outlookFetchError(failure)
  expect(error.message).toBe("Couldn't reach the Outlook calendar feed (network error).")
  expect(error.cause).toBe('network error')
})

it('ignores a category supplied by a non-Error value', () => {
  const error = outlookFetchError({ name: 'AbortError' })
  expect(error.message).toBe("Couldn't reach the Outlook calendar feed (network error).")
  expect(error.cause).toBe('network error')
})

it('reports key creation failure with a fixed message and cause', () => {
  const error = keyCreationError()
  expect(error.message).toBe('The key could not be created. Try again.')
  expect(error.cause).toBe('createAgentKey failed')
})

it('reports a failed decision write with a fixed message and cause', () => {
  const error = decisionWriteError()
  expect(error.message).toBe('Could not save the response')
  expect(error.cause).toBe('Decision update failed')
})
