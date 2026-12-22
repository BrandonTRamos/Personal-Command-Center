import { describe, expect, it } from 'vitest'
import { looseText } from './text-tokens.ts'

const css = (text: string) => looseText('src/a.css', text)

describe('looseText', () => {
  it('accepts the size and weight tokens, and what a rule inherits', () => {
    expect(css('.a { font-size: var(--size-row); font-weight: var(--weight-bold); }')).toEqual([])
    expect(css('.a { font: inherit; font-size: inherit; font-weight: inherit; }')).toEqual([])
  })

  it('refuses a text size of its own, with its place', () => {
    const errors = css('.a {\n  font-size: 13px;\n}')
    expect(errors).toHaveLength(1)
    expect(errors[0]).toContain('src/a.css:2')
    expect(errors[0]).toContain('font-size: 13px')
  })

  it('refuses a weight of its own', () => {
    expect(css('.a { font-weight: 650 }')).toHaveLength(1)
    expect(css('.a { font-weight: bold }')).toHaveLength(1)
  })

  it('refuses a size hidden in a calculation, a fallback or the shorthand', () => {
    expect(css('.a { font-size: calc(var(--size-row) + 1px); }')).toHaveLength(1)
    expect(css('.a { font-size: var(--size-row, 15px); }')).toHaveLength(1)
    expect(css('.a { font: 600 13px/1.2 sans-serif; }')).toHaveLength(1)
  })

  it('refuses a token that is not one of the seven sizes or three weights', () => {
    expect(css('.a { font-size: var(--my-size); }')).toHaveLength(1)
    expect(css('.a { font-weight: var(--size-row); }')).toHaveLength(1)
  })

  it('refuses an eighth size or a fourth weight as a token', () => {
    expect(css(':root { --size-row: 16px; --weight-text: 500; }')).toEqual([])
    expect(css(':root { --size-tiny: 11px; }')).toHaveLength(1)
    expect(css(':root { --weight-heavy: 800; }')).toHaveLength(1)
  })

  it('keeps an exception that gives its reason, and ignores comments', () => {
    expect(css('.a {\n  /* fixed text: the launch screen */\n  font-size: 13px;\n}')).toEqual([])
    expect(css('.a {\n  /* fixed text: */\n  font-size: 13px;\n}')).toHaveLength(1)
    expect(css('/* font-size: 13px; */')).toEqual([])
  })

  it('refuses a size or weight written in a component', () => {
    const tsx = (text: string) => looseText('src/a.tsx', text)
    expect(tsx('const a = <p style={{ fontSize: 13 }}>x</p>')).toHaveLength(1)
    expect(tsx("const a = <p style={{ fontWeight: '650' }}>x</p>")).toHaveLength(1)
    expect(tsx('const a = <text fontSize="11">x</text>')).toHaveLength(1)
    expect(tsx("const a = <p style={{ fontSize: 'var(--size-row)' }}>x</p>")).toEqual([])
    expect(tsx('// fontSize: 13\nconst a = <p>font-size: 13px</p>')).toEqual([])
  })
})
