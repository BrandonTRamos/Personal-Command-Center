import { expect, test } from 'vitest'
import { fixedColors } from './color-tokens.ts'

test('refuses a fixed hex color in a stylesheet, naming the file, line and fix', () => {
  expect(fixedColors('src/a.css', '.a {\n  color: #1c2442;\n}\n')).toEqual([
    expect.stringMatching(/^src\/a\.css:2 .*#1c2442.*var\(--/),
  ])
})

test('a color token may hold fixed colors, over several lines too', () => {
  const css = ':root {\n  --bg: #f3f6f8;\n  --shadow:\n    0 2px 4px #21354004,\n    0 4px 13px #21354003;\n}\n'
  expect(fixedColors('src/a.css', css)).toEqual([])
  expect(fixedColors('src/A.tsx', "<i style={{ '--c': '#fff' }} />")).toEqual([])
})

test('using a token beside a fixed color, or as a fallback, does not excuse it', () => {
  const css = '.a {\n  --c: #fff;\n  background:\n    var(--c),\n    #abc;\n  color: var(--c, #000);\n}'
  expect(fixedColors('src/a.css', css)).toEqual([
    expect.stringMatching(/^src\/a\.css:5 .*#abc/),
    expect.stringMatching(/^src\/a\.css:6 .*#000/),
  ])
})

test('a comment with a reason excuses its own line, or the next one when it stands alone', () => {
  const own = '.a {\n  color: #fff; /* fixed color: always on a photo */\n  fill: #000;\n}'
  expect(fixedColors('src/a.css', own)).toEqual([expect.stringMatching(/^src\/a\.css:3 /)])
  const above = '.a {\n  /* fixed color: always on\n     a photo */\n  color: #fff;\n  fill: #000;\n}'
  expect(fixedColors('src/a.css', above)).toEqual([expect.stringMatching(/^src\/a\.css:5 /)])
  const jsx = '<svg>\n  {/* fixed color: the maker’s logo */}\n  <path fill="#fff" />\n</svg>'
  expect(fixedColors('src/A.tsx', jsx)).toEqual([])
  expect(fixedColors('src/A.tsx', '// fixed color: the maker’s logo\nconst c = "#fff"')).toEqual([])
})

test('a comment without a reason excuses nothing', () => {
  for (const comment of ['/* fixed color: */', '/* fixed color */', '/* a nice blue */'])
    expect(fixedColors('src/a.css', `.a {\n  ${comment}\n  color: #fff;\n}`)).toHaveLength(1)
})

test('leaves alone what only looks like a color', () => {
  expect(fixedColors('src/a.css', '#root {\n  /* was #fff */\n  filter: url(#fade);\n  mask: url("#add");\n}')).toEqual(
    [],
  )
  expect(fixedColors('src/A.tsx', '// See #123\nconst a = <p>Tom&#8217;s</p>\nconst b = `url(#abc)`')).toEqual([])
  expect(fixedColors('src/a.css', '#add .a,\n#fed {\n  margin: 0;\n}')).toEqual([])
})

test('an id in a selector is not a color, whatever comes before it', () => {
  expect(fixedColors('src/a.css', '.a:hover #abc,\n:is(#abcd) {\n  margin: 0;\n}')).toEqual([])
  expect(fixedColors('src/a.css', '.a {\n  margin: 0;\n  &:hover #abc {\n    margin: 0;\n  }\n}')).toEqual([])
  expect(fixedColors('src/a.css', '.a:hover #abc {\n  color: #fff\n}')).toEqual([expect.stringMatching(/:2 .*#fff/)])
})

test('a string or an address in a stylesheet hides no color after it', () => {
  for (const image of [`url("data:image/svg+xml;utf8,<svg/>")`, 'url(data:image/png;base64,AA/*A)', `'{/*'`])
    expect(fixedColors('src/a.css', `.a {\n  background: ${image}, #fff;\n}\n/* end */`)).toEqual([
      expect.stringMatching(/^src\/a\.css:2 .*#fff/),
    ])
})

test('what only looks like a comment in a component hides no color after it', () => {
  for (const code of [
    String.raw`const c = [/https?:\/\//, '#fff']`,
    `const c = ['/*', '#fff', '*/']`,
    `const c = ['a//b', '#fff']`,
    'const c = [`${a}//`, "#fff"]',
    `const c = <p title="#fff">a // b</p>`,
    `const c = <p>it's // <b title="#fff" /></p>`,
  ])
    expect(fixedColors('src/A.tsx', code), code).toEqual([expect.stringMatching(/^src\/A\.tsx:1 .*#fff/)])
})

test('a color in a component’s comment is not a fixed color, wherever the comment is', () => {
  const code = 'f(a /* #fff */, b) // #fff\n// #fff\nconst c = <p /* #fff */>{/* #fff */}</p>\n// #fff'
  expect(fixedColors('src/A.tsx', code)).toEqual([])
})
