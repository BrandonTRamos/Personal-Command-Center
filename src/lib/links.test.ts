import { describe, expect, it } from 'vitest'
import { appHref, findLinks, linkAttrs, splitLinks } from './links'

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

describe('appHref', () => {
  it('sends Gmail links to the Gmail app on iPhone and iPad', () => {
    expect(appHref('https://mail.google.com/mail/u/0/#inbox/18c2f0a1b2c3d4e5', true)).toBe(
      'googlegmail:///cv=18c2f0a1b2c3d4e5/accounts/0/label/all',
    )
    expect(appHref('https://mail.google.com/mail/u/1/#all/18C2F0A1B2C3D4E5', true)).toBe(
      'googlegmail:///cv=18C2F0A1B2C3D4E5/accounts/1/label/all',
    )
    // How agents link to an email: the thread id in decimal, turned into the hex id the app wants.
    expect(
      appHref('https://mail.google.com/mail/?authuser=someone@gmail.com#all/thread-f:1879870014255362772|msg-f:1879870014255362772', true),
    ).toBe('googlegmail:///cv=1a16a3d1679972d4/accounts/0/label/all')
    expect(appHref('https://mail.google.com/mail/u/0/#all/thread-f%3A1879870014255362772%7Cmsg-f%3A1', true)).toBe(
      'googlegmail:///cv=1a16a3d1679972d4/accounts/0/label/all',
    )
    // Newer message ids can't be opened directly: the app opens to the inbox.
    expect(appHref('https://mail.google.com/mail/u/0/#inbox/FMfcgzQXJkTqvbLzWbNrkHrqTsLmNPZx', true)).toBe('googlegmail://')
    expect(appHref('https://mail.google.com', true)).toBe('googlegmail://')
  })

  it('leaves everything else alone', () => {
    expect(appHref('https://mail.google.com/mail/u/0/#inbox', false)).toBe('https://mail.google.com/mail/u/0/#inbox')
    expect(appHref('https://zoom.us/j/123', true)).toBe('https://zoom.us/j/123')
    expect(appHref('mailto:a@b.com', true)).toBe('mailto:a@b.com')
    expect(appHref('not a url', true)).toBe('not a url')
  })

  it('opens web links in a new tab and app links directly', () => {
    expect(linkAttrs('https://example.com', false)).toEqual({
      href: 'https://example.com',
      target: '_blank',
      rel: 'noopener noreferrer',
    })
    expect(linkAttrs('https://mail.google.com/mail/u/0/#inbox', true)).toEqual({ href: 'googlegmail://' })
    expect(linkAttrs('mailto:a@b.com', true)).toEqual({ href: 'mailto:a@b.com' })
  })
})
