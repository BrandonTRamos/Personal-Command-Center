import { describe, expect, it } from 'vitest'
import { findLinks, splitLinks } from './links'

const hrefs = (t: string) =>
  splitLinks(t)
    .filter((p) => p.href)
    .map((p) => p.href)

describe('splitLinks', () => {
  it('leaves plain text alone', () => {
    expect(splitLinks('no links here')).toEqual([{ text: 'no links here' }])
  })

  it.each([
    ['See https://example.com.', ['https://example.com']],
    ['Join https://zoom.us/j/123?pwd=abc, then call', ['https://zoom.us/j/123?pwd=abc']],
    ['(details at https://en.wikipedia.org/wiki/Foo_(bar))', ['https://en.wikipedia.org/wiki/Foo_(bar)']],
    ['(see https://a.com/x)', ['https://a.com/x']],
    ['www.google.com/maps!', ['https://www.google.com/maps']],
    ['Email jane.doe+cc@example.co.uk.', ['mailto:jane.doe+cc@example.co.uk']],
    ['https://x.com/user@host is one link', ['https://x.com/user@host']],
    ['two: http://a.com and https://b.org/p', ['http://a.com', 'https://b.org/p']],
  ])('finds the links in %j', (text, links) => {
    expect(hrefs(text)).toEqual(links)
  })

  it('keeps the text around links exactly', () => {
    expect(
      splitLinks('a https://b.com. c')
        .map((p) => p.text)
        .join(''),
    ).toBe('a https://b.com. c')
  })
})

describe('findLinks', () => {
  it('collects links from several fields without duplicates', () => {
    expect(findLinks('https://a.com', null, 'again https://a.com and www.b.com').map((l) => l.href)).toEqual([
      'https://a.com',
      'https://www.b.com',
    ])
  })
})
