// Local demo. Check reflow at the narrow end of each layout and sample contrast on solid fills.
import assert from 'node:assert/strict'
import { withDemo } from './demo.mjs'

const button = (root, name) => root.getByRole('button', { name, exact: true })
const issues = new Set()

async function contrast(locator) {
  return locator.evaluate((el) => {
    const luminance = (rgb) => {
      const channels = rgb.match(/[\d.]+/g).map((n) => Number(n) / 255)
      const [r, g, b] = channels.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const fg = getComputedStyle(el).color
    let bg
    for (let n = el; n; n = n.parentElement) {
      const style = getComputedStyle(n)
      bg = style.backgroundColor
      if (style.backgroundImage !== 'none' || style.opacity !== '1') throw Error('Need a flat fill')
      if (bg !== 'rgba(0, 0, 0, 0)') break
    }
    if (!fg.startsWith('rgb(') || !bg.startsWith('rgb(')) throw Error('Non-opaque colour ' + [fg, bg])
    const [a, b] = [fg, bg].map(luminance).sort((left, right) => left - right)
    return (b + 0.05) / (a + 0.05)
  })
}

async function reflow(title, width, name) {
  const results = await title.evaluate((el) => {
    const fits = () => {
      for (let n = el; n; n = n.parentElement) {
        if (n.clientWidth && n.scrollWidth > n.clientWidth + 1) return [n.clientWidth, n.scrollWidth]
      }
      return null
    }
    const regular = fits()
    document.body.style.zoom = '1.15'
    const zoom = fits()
    document.body.style.zoom = ''
    // Increase text independently of padding, icons and viewport. Snapshot sizes before applying.
    const text = [...document.body.querySelectorAll('*')]
      .filter(
        (n) =>
          n instanceof HTMLElement &&
          [...n.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim()),
      )
      .map((n) => [n, parseFloat(getComputedStyle(n).fontSize), n.style.fontSize])
    for (const [n, size] of text) n.style.fontSize = size * 1.25 + 'px'
    const large = fits()
    for (const [n, , original] of text) n.style.fontSize = original
    return { regular, zoom, large }
  })
  for (const [state, size] of Object.entries(results)) {
    if (size) issues.add([width, name, state, size.join('→')].join(' '))
  }
}

await withDemo('current', async (open) => {
  for (const width of [375, 900]) {
    const phone = width < 900
    const { page } = await open({ width, theme: 'light' })
    const nav = page.getByRole('navigation', { name: 'Main' })
    const insets = phone && process.env.BROWSER !== 'webkit'
    if (insets) {
      const cdp = await page.context().newCDPSession(page)
      await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 59, bottom: 48 } })
    }
    for (const name of [
      'Today',
      'Calendar',
      'Tasks',
      'Briefings',
      'More',
      'Notes',
      'House',
      'Orders',
      'Net worth',
      'AWS',
    ]) {
      if (name === 'More' && !phone) continue
      if (phone && ['Notes', 'House', 'Orders', 'Net worth', 'AWS'].includes(name)) {
        await button(nav, /^More/).tap()
        await button(page.getByRole('navigation', { name: 'More' }), new RegExp(name)).tap()
      } else if (name !== 'Today') await button(nav, new RegExp('^' + name)).click()
      if (name === 'House') await button(page, 'Import 27 maintenance items').click()
      // The desktop week's heading also names its dates, and desktop Today's is a greeting.
      const words = name === 'Today' && !phone ? 'Good morning' : name
      const title = page.getByRole('heading', { level: 1, name: new RegExp(`^${words}\\b`) })
      await title.waitFor()
      await page.evaluate(() => document.fonts.ready.then(() => true))
      if (insets) {
        if ((await title.boundingBox()).y < 59) issues.add(name + ' title inside top inset')
        if (['Notes', 'House', 'Orders', 'Net worth'].includes(name)) {
          const back = await button(page, 'Back to More').boundingBox()
          if (back.y < 59) issues.add(name + ' Back begins at ' + back.y + ' inside 59px inset')
        }
        const bar = await nav.boundingBox()
        if (name !== 'AWS' && bar.y + bar.height > 844 - 48) issues.add(name + ' tabs inside bottom inset')
      }
      if (name === 'Net worth') await button(page, 'Not now').click()
      await reflow(title, width, name)
      if (phone && name === 'Today') {
        for (const theme of ['light', 'dark']) {
          await page.emulateMedia({ colorScheme: theme })
          await page.waitForFunction(
            (dark) => getComputedStyle(document.body).colorScheme === (dark ? 'dark' : 'light'),
            theme === 'dark',
          )
          const samples = [
            title,
            page.getByText('Fri, Dec 11', { exact: true }).first(),
            button(page, '2 late'),
            button(nav, 'Today'),
          ]
          const ratios = await Promise.all(samples.map(contrast))
          console.log(
            theme,
            'title, date, late, selected tab',
            ratios.map((n) => n.toFixed(2)),
          )
          if (ratios.some((n) => n < 4.5)) issues.add(theme + ' contrast below 4.5')
        }
      }
      console.log(width, name, 'checked')
    }
    await page.close()
  }
})
assert.deepEqual([...issues], [])
