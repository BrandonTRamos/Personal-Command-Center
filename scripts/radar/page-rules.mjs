// What the shared look asks of any page or sheet, read from what the browser shows. Each returns the problems it finds.

export const SIZES = [12, 14, 16, 20, 30, 36, 44]
export const WEIGHTS = [500, 600, 700]

/** Runs in the page: `kind` picks the rule. Kept in one function because page.evaluate can't see this file. */
function inspect({ kind, sizes, weights, root }) {
  const area = document.querySelector(root)
  const visible = (el) => {
    const box = el.getBoundingClientRect()
    return box.width > 1 && box.height > 1 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true })
  }
  const ownText = (el) => [...el.childNodes].map((n) => (n.nodeType === Node.TEXT_NODE ? n.textContent : '')).join('')
  // The launch screen and the sign-in screen keep their own text.
  const texts = [...area.querySelectorAll('*')].filter(
    (el) =>
      el.checkVisibility &&
      !el.closest('#splash, .signin-unavailable, script, style, title, option') &&
      (ownText(el).trim() ||
        (el.matches('input:not([type="checkbox"], [type="radio"]), textarea, select') &&
          (el.value || el.placeholder))) &&
      visible(el),
  )
  const name = (el) => {
    const words = (ownText(el).trim() || el.value || el.placeholder || el.getAttribute('aria-label') || '').slice(0, 40)
    return `“${words}” (${el.tagName.toLowerCase()}${[...el.classList].map((c) => '.' + c).join('')})`
  }

  if (kind === 'text') {
    return texts.flatMap((el) => {
      const style = getComputedStyle(el)
      const size = parseFloat(style.fontSize)
      const spacing = parseFloat(style.letterSpacing) || 0
      const problems = []
      if (!sizes.includes(size)) problems.push(`${name(el)} is ${size}px`)
      if (!weights.includes(Number(style.fontWeight))) problems.push(`${name(el)} has weight ${style.fontWeight}`)
      if (size < 20 && spacing) problems.push(`${name(el)} has ${spacing}px letter spacing`)
      if (style.textTransform === 'uppercase') problems.push(`${name(el)} is in capitals`)
      return problems
    })
  }

  if (kind === 'sideways') {
    const problems = []
    const strip = (el) => {
      for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
        const style = getComputedStyle(n)
        // Chips scroll in their own strip, and an ellipsis shortens on purpose. A page never scrolls sideways.
        if (/auto|scroll/.test(style.overflowX) && !n.querySelector('h1')) return true
        if (style.textOverflow === 'ellipsis' && style.overflowX === 'hidden') return true
      }
      return false
    }
    for (let n = area.querySelector('h1, h2') ?? area; n; n = n.parentElement) {
      // A button may reach into the padding around it. What matters is the area that would scroll or cut it off.
      const clips = n === document.body || getComputedStyle(n).overflowX !== 'visible'
      if (clips && n.clientWidth && n.scrollWidth > n.clientWidth + 1) {
        problems.push(`${n.tagName.toLowerCase()}.${n.className} is ${n.scrollWidth}px wide in ${n.clientWidth}px`)
      }
    }
    for (const el of texts) {
      const box = el.getBoundingClientRect()
      if ((box.right > innerWidth + 1 || box.left < -1) && !strip(el)) problems.push(`${name(el)} runs past the edge`)
    }
    // A tab's label stays inside its own tab.
    for (const tab of document.querySelectorAll('.tabbar .tab')) {
      if (tab.scrollWidth > tab.clientWidth + 1) problems.push(`${name(tab)} is too wide for its tab`)
    }
    return problems
  }

  if (kind === 'cut') {
    // Letters taller than the box that clips them lose their tops or tails.
    const pen = document.createElement('canvas').getContext('2d')
    return texts.flatMap((el) => {
      const words = [...el.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())
      if (!words) return []
      const range = document.createRange()
      range.selectNodeContents(words)
      const line = range.getClientRects()[0]
      if (!line) return []
      const { fontWeight, fontSize, fontFamily } = getComputedStyle(el)
      pen.font = `${fontWeight} ${fontSize} ${fontFamily}`
      const ink = pen.measureText(words.textContent.trim())
      const baseline = line.bottom - ink.fontBoundingBoxDescent
      for (let n = el; n && n !== document.body; n = n.parentElement) {
        const { overflowY, display } = getComputedStyle(n)
        // Scrolling shows what a scroller hides.
        if (/auto|scroll/.test(overflowY)) return []
        if (overflowY === 'visible' || display === 'inline') continue
        const box = n.getBoundingClientRect()
        // Not a line of text: words for screen readers only, or a count drawn as a dot.
        if (box.height < line.height / 2) return []
        const top = box.top - (baseline - ink.actualBoundingBoxAscent)
        const cut = Math.max(top, baseline + ink.actualBoundingBoxDescent - box.bottom)
        // A line that is hidden whole was left out on purpose, after an ellipsis.
        if (cut > 0.5 && cut < line.height / 2) return [`${name(el)} is cut off by ${cut.toFixed(1)}px`]
      }
      return []
    })
  }

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1
  const brush = canvas.getContext('2d', { willReadFrequently: true })
  const cache = new Map()
  /** Any CSS color, color-mix included, as red, green, blue (0 to 255) and alpha (0 to 1). */
  const rgba = (color) => {
    if (!cache.has(color)) {
      brush.clearRect(0, 0, 1, 1)
      brush.fillStyle = color
      brush.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = brush.getImageData(0, 0, 1, 1).data
      cache.set(color, [r, g, b, a / 255])
    }
    return cache.get(color)
  }
  const over = ([r, g, b, a], under) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a))

  if (kind === 'selected') {
    // A choice between views, periods, chips or days: buttons of which one is pressed. A lone on/off button isn't one.
    const chosen = [...area.querySelectorAll('button[aria-pressed="true"]')].filter(
      (el) => visible(el) && el.parentElement.querySelectorAll('button[aria-pressed]').length > 1,
    )
    return chosen.map((el) => ({ name: name(el), fill: rgba(getComputedStyle(el).backgroundColor).join() }))
  }

  if (kind === 'controls') {
    // Every row of buttons where one is chosen, except days and months, which are squares in a calendar.
    const rows = [...area.querySelectorAll('[role="group"]')].filter((el) => {
      const words = el.getAttribute('aria-label') ?? ''
      return (
        visible(el) && !/\bdays?\b(?! view)|month/i.test(words) && el.querySelector(':scope > button[aria-pressed]')
      )
    })
    const scrolled = [...document.querySelectorAll('*')].map((el) => [el, el.scrollTop, el.scrollLeft])
    const found = rows.map((el) => {
      const buttons = [...el.querySelectorAll(':scope > button[aria-pressed]')]
      const track = rgba(getComputedStyle(el).backgroundColor)
      const look = (button) => {
        const style = getComputedStyle(button)
        const { height } = button.getBoundingClientRect()
        const { fontSize, fontWeight, borderRadius } = style
        return [Math.round(height) + 'px tall', borderRadius, fontSize, fontWeight, rgba(style.backgroundColor)].join(
          ' ',
        )
      }
      const small = buttons.flatMap((button) => {
        button.scrollIntoView({ block: 'center', inline: 'center' })
        const box = button.getBoundingClientRect()
        const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
        const missed = [
          [0, -21.5],
          [0, 21.5],
          [-21.5, 0],
          [21.5, 0],
        ].some(([dx, dy]) => !button.contains(document.elementFromPoint(x + dx, y + dy)))
        return missed && !button.disabled ? [`${name(button)} can't be pressed across 44px`] : []
      })
      return {
        name: el.getAttribute('aria-label') ?? 'Appearance',
        type: track[3] ? 'switch' : 'chips',
        looks: [
          track.join(),
          ...new Set(buttons.map((b) => (b.ariaPressed === 'true' ? 'chosen ' : 'other ') + look(b))),
        ]
          .sort()
          .join('; '),
        small,
      }
    })
    // Pressing scrolled things into view. Leave the page as it was for the next rule.
    for (const [el, top, left] of scrolled) {
      if (el.scrollTop !== top) el.scrollTop = top
      if (el.scrollLeft !== left) el.scrollLeft = left
    }
    return found
  }

  if (kind === 'details') {
    return [...area.querySelectorAll('.row-details')].filter(visible).flatMap((line) => {
      const problems = []
      const parts = [...line.querySelectorAll('*')].filter((el) => ownText(el).trim() && visible(el))
      const baselines = new Set()
      for (const el of parts) {
        const style = getComputedStyle(el)
        if (parseFloat(style.fontSize) !== 14) problems.push(`${name(el)} is ${style.fontSize}`)
        if (rgba(style.backgroundColor)[3] || parseFloat(style.borderTopWidth)) problems.push(`${name(el)} is a pill`)
        const range = document.createRange()
        range.selectNode([...el.childNodes].findLast((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()))
        baselines.add(Math.round(range.getClientRects()[0].bottom))
      }
      if (Math.max(...baselines) - Math.min(...baselines) > 1) {
        problems.push(`“${line.textContent.slice(0, 40)}” sits on ${baselines.size} baselines`)
      }
      if (line.scrollWidth > line.clientWidth + 1) problems.push(`“${line.textContent.slice(0, 40)}” is cut off`)
      return problems
    })
  }

  const luminance = (color) => {
    const [r, g, b] = color.map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a, b) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
    return (high + 0.05) / (low + 0.05)
  }
  /** Every color that can be behind an element: a gradient counts as each of its stops. */
  const behind = (el) => {
    if (!el) return [[255, 255, 255]]
    const style = getComputedStyle(el)
    const fill = rgba(style.backgroundColor)
    // A gradient a few pixels wide is an event's colored edge, not what its words sit on.
    const edge = parseFloat(style.backgroundSize) < 8 && !style.backgroundSize.includes(',')
    const colors = /(?:rgba?|color|oklab|oklch|lab|lch|hsla?)\([^()]*\)/g
    const stops = edge ? [] : (style.backgroundImage.match(colors) ?? [])
    if (fill[3] === 1 && !stops.length) return [fill.slice(0, 3)]
    const base = (fill[3] === 1 ? [[0, 0, 0]] : behind(el.parentElement)).map((under) => over(fill, under))
    return stops.length ? [...base, ...base.flatMap((under) => stops.map((stop) => over(rgba(stop), under)))] : base
  }
  return texts.flatMap((el) => {
    if (el.closest(':disabled, [aria-disabled="true"]')) return []
    const style = getComputedStyle(el, ownText(el).trim() || el.value ? undefined : '::placeholder')
    const ink = [...rgba(style.color)]
    for (let n = el; n; n = n.parentElement) ink[3] *= Number(getComputedStyle(n).opacity)
    const worst = Math.min(...behind(el).map((fill) => ratio(over(ink, fill), fill)))
    return worst < 4.5 ? [`${name(el)} has contrast ${worst.toFixed(2)}`] : []
  })
}

const read = (page, kind, root = 'body') => page.evaluate(inspect, { kind, root, sizes: SIZES, weights: WEIGHTS })

/** Text that isn't one of the seven sizes or three weights, is spaced out below 20px, or is in capitals. */
export const textProblems = (page, root) => read(page, 'text', root)

/** Text under 4.5:1 against what's behind it. */
export const contrastProblems = (page, root) => read(page, 'contrast', root)

/** Anything that makes the page scroll sideways or runs past its edge. */
export const sidewaysProblems = (page, root) => read(page, 'sideways', root)

/** Text whose tops or tails are cut off by a box too short for it. */
export const cutProblems = (page, root) => read(page, 'cut', root)

/** What's wrong with a phone page's header: where its title starts, the title's lines, and its buttons. */
export const headerProblems = (page, top) =>
  page.evaluate((expected) => {
    const title = document.querySelector('[aria-modal="true"] h1') ?? document.querySelector('.app h1')
    const header = title.closest('header')
    if (!header) return ['The title is not in a header']
    const problems = []
    const start = title.getBoundingClientRect().top
    if (Math.abs(start - expected) > 0.5) problems.push(`the title starts at ${start}px, not ${expected}px`)
    const lines = (node) => {
      const range = document.createRange()
      range.selectNodeContents(node)
      return [...range.getClientRects()].filter((r) => r.width > 1)
    }
    if (new Set(lines(title).map((r) => Math.round(r.top))).size > 1) problems.push('the title wraps')
    // Links inside the summary, such as Today's late count, sit with the words.
    const words = title.parentElement
    const buttons = [...header.querySelectorAll('button')]
    const name = (el) => el.getAttribute('aria-label') ?? el.innerText.trim()
    for (const button of buttons) {
      const box = button.getBoundingClientRect()
      const [x, y] = [box.x + box.width / 2, box.y + box.height / 2]
      // The target may reach past the drawn shape, so press its middle and each side.
      const missed = [
        [0, 0],
        [-21, 0],
        [21, 0],
        [0, -21],
        [0, 21],
      ].some(([dx, dy]) => !button.contains(document.elementFromPoint(x + dx, y + dy)))
      if (missed && !button.disabled) problems.push(`${name(button)} is smaller than 44px`)
      if (words.contains(button)) continue
      if (
        lines(words).some((r) => r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom)
      )
        problems.push(`the title or summary runs beneath ${name(button)}`)
    }
    const add = buttons.findIndex((b) => /^(Add|New) /.test(name(b)))
    if (add !== -1 && add !== buttons.length - 1) problems.push('+ is not last')
    return problems
  }, top)

/** The chosen view, chips and days on the page, each with its fill. */
export const chosen = (page, root) => read(page, 'selected', root)

/** Every switch and row of filter chips: its look, and any button that's hard to press. Days are left out. */
export const controls = (page, root) => read(page, 'controls', root)

/** Row details that aren't one line of 14px words on one baseline, or that have a pill. */
export const detailProblems = (page, root) => read(page, 'details', root)

/** Run with every text 25% larger, but not its spacing, icons or the window. */
export async function withLargerText(page, run) {
  await page.evaluate(() => {
    const own = (el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim())
    const texts = [...document.body.querySelectorAll('*')].filter((el) => el instanceof HTMLElement && own(el))
    const sizes = texts.map((el) => parseFloat(getComputedStyle(el).fontSize))
    texts.forEach((el, i) => {
      el.dataset.ownSize = el.style.fontSize
      el.style.fontSize = sizes[i] * 1.25 + 'px'
    })
  })
  const result = await run()
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('[data-own-size]')) {
      el.style.fontSize = el.dataset.ownSize
      delete el.dataset.ownSize
    }
  })
  return result
}
