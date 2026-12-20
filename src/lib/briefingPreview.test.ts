import { describe, expect, it } from 'vitest'
import { briefingPreview } from './briefingPreview'

describe('briefingPreview', () => {
  const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ')

  it('turns the page into plain text with a read time at about 220 words a minute', () => {
    const html = `<!doctype html><html><head><title>T</title></head><body><p>${words(660)}</p></body></html>`
    expect(briefingPreview(html).readMinutes).toBe(3)
    expect(briefingPreview(`<p>${words(20)}</p>`).readMinutes).toBe(1)
    expect(briefingPreview(`<p>${words(19)}</p>`).readMinutes).toBeNull()
  })
  it('leaves out the head, styles, scripts, noscript, drawings and comments', () => {
    const html = `<!doctype html><html><HEAD><title>Page title</title><style>body{color:red}</style></HEAD>
<body><script type="text/javascript">alert("x < y")</script><noscript>Turn on scripts</noscript>
<svg viewBox="0 0 1 1"><text>Chart label</text></svg><!-- draft: <p>hidden</p> -->
<p>Rates held steady.</p><Script>var a = "</p>"</Script></body></html>`
    expect(briefingPreview(html)).toEqual({ deck: 'Rates held steady.', readMinutes: null })
  })

  it('has no deck or read time for a page with no prose', () => {
    expect(briefingPreview('')).toEqual({ deck: '', readMinutes: null })
    expect(briefingPreview('<style>p{}</style><script>1</script>')).toEqual({ deck: '', readMinutes: null })
  })
  it('decodes entities once, and keeps words apart across blocks and line breaks', () => {
    const html =
      '<p>Tom&#39;s&nbsp;pick &amp; more &mdash; A&lt;B&gt;C &quot;q&quot; &apos;s&apos; 1&ndash;2&hellip; &#x2603; &#9731; &amp;lt;</p><p>Next</p>line<br>two<li>three</li>'
    expect(briefingPreview(html).deck).toBe("Tom's pick & more — A<B>C \"q\" 's' 1–2… ☃ ☃ &lt; Next line two three")
  })
  it('keeps a word whole across inline tags', () => {
    expect(briefingPreview('<p><b>Up</b>date on <a href="https://example.com">AWS</a>.</p><div>New</div>').deck).toBe(
      'Update on AWS. New',
    )
  })
  it('skips a leading heading that repeats the title, ignoring case, spacing and punctuation', () => {
    const page = (heading: string) =>
      `<html><head><title>x</title></head><body>\n${heading}<p>Fed holds rates.</p></body></html>`
    expect(
      briefingPreview(
        page('<h1 class="t">Morning <em>Tech</em> &amp; Markets:  Digest</h1>'),
        'Morning Tech & Markets Digest',
      ).deck,
    ).toBe('Fed holds rates.')
    expect(briefingPreview(page('<H2>morning tech & markets digest!</H2>'), 'Morning Tech & Markets Digest').deck).toBe(
      'Fed holds rates.',
    )
    expect(briefingPreview(page('<h1>Evening Edition</h1>'), 'News Briefing — Evening Edition').deck).toBe(
      'Evening Edition Fed holds rates.',
    )
    expect(briefingPreview('<p>Intro.</p><h1>Same</h1>', 'Same').deck).toBe('Intro. Same')
  })
  it('cuts a long deck on a word, near 160 characters, with an ellipsis', () => {
    const sentence =
      'Fed holds rates steady; AWS expands Graviton4 in us-east-1, local rail expansion vote passes, and markets close slightly higher on a quiet Friday afternoon session.'
    expect(sentence.length).toBe(164)
    const { deck } = briefingPreview(`<p>${sentence}</p>`)
    expect(deck).toBe(
      'Fed holds rates steady; AWS expands Graviton4 in us-east-1, local rail expansion vote passes, and markets close slightly higher on a quiet Friday afternoon…',
    )
    expect(briefingPreview('<p>Short and sweet.</p>').deck).toBe('Short and sweet.')
    const exact = 'x'.repeat(160)
    expect(briefingPreview(exact).deck).toBe(exact)
  })

  it('drops a comma or semicolon left at the cut, and cuts mid-word only when a word runs on', () => {
    expect(briefingPreview(`${'word '.repeat(30)}tail, moremore`).deck).toBe(`${'word '.repeat(30)}tail…`)
    expect(briefingPreview(`${'word '.repeat(30)}tail; moremore`).deck).toBe(`${'word '.repeat(30)}tail…`)
    const runOn = `start ${'y'.repeat(200)}`
    expect(briefingPreview(runOn).deck).toBe(`start ${'y'.repeat(154)}…`)
  })

  it('reads a page whose head is never closed, or that has a title and no head', () => {
    expect(briefingPreview('<head><title>T</title><body><p>Rates held steady.</p>').deck).toBe('Rates held steady.')
    expect(
      briefingPreview('<title>News Digest</title><h1>News Digest</h1><p>Real prose here.</p>', 'News Digest').deck,
    ).toBe('Real prose here.')
  })

  it('keeps words apart across links, spans and buttons, joining only formatting tags', () => {
    expect(briefingPreview('<nav><a href="/">Top</a><a href="/m">Markets</a></nav><p>Body.</p>').deck).toBe(
      'Top Markets Body.',
    )
    expect(briefingPreview('<span>One</span><span>Two</span>').deck).toBe('One Two')
    expect(briefingPreview('<p><strong>Up</strong><em>date</em> to v<sup>2</sup></p>').deck).toBe('Update to v2')
  })

  it('leaves out template contents and keeps a ">" inside a quoted attribute out of the text', () => {
    expect(briefingPreview('<template><p>Hidden</p></template><p title="a > b">Hello</p>').deck).toBe('Hello')
  })

  it('leaves a character reference to half a surrogate pair as written', () => {
    expect(briefingPreview('<p>a &#xD800; b</p>').deck).toBe('a &#xD800; b')
  })

  it.each([
    ['<', '<'],
    ['<script ', '<script '],
    ['<p ', '<p '],
    ['<h1>', '<h1>'],
    ['<!--', '<!--'],
    ['<p title="', '<p title="'],
  ])('reads 350 KB of unclosed %s quickly', (_, unit) => {
    const html = unit.repeat(Math.ceil(350_000 / unit.length))
    const started = performance.now()
    briefingPreview(html, 'Title')
    expect(performance.now() - started).toBeLessThan(200)
  })

  it('keeps self-closing non-prose tags, entity-free text, and the 20-word read-time boundary exact', () => {
    expect(briefingPreview('<svg/><p>Alpha &amp; Beta</p><script/><div>Gamma</div>').deck).toBe('Alpha & Beta Gamma')
    const nineteen = Array.from({ length: 19 }, (_, i) => `w${i}`).join(' ')
    expect(briefingPreview(`<p>${nineteen}</p>`).readMinutes).toBeNull()
    expect(briefingPreview(`<p>${nineteen} last</p>`).readMinutes).toBe(1)
  })
})
