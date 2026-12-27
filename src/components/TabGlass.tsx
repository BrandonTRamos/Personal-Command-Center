import { useLayoutEffect, useRef } from 'react'

// Sample up to 4.75px inwards along the rounded edge. Neutral grey leaves
// the centre of the glass and everything outside the capsule unchanged.
function lensMap(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) return
  const pixels = context.createImageData(width, height)
  const radius = height / 2
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const dx = x - Math.max(radius, Math.min(width - radius, x))
      const dy = y - radius
      const distance = Math.hypot(dx, dy)
      const depth = radius - distance
      const shift =
        depth < 0 || depth >= 18 || !distance
          ? 0
          : (4.75 * Math.max(0, 1 - depth / 16) ** 1.7 + 0.6 * Math.sin((Math.PI * depth) / 18)) / distance
      const index = (y * width + x) * 4
      pixels.data[index] = 128 - dx * shift * 25.5
      pixels.data[index + 1] = 128 - dy * shift * 25.5
      pixels.data[index + 3] = 255
    }
  }
  context.putImageData(pixels, 0, 0)
  return canvas.toDataURL()
}

// A WebKit scroll layer can composite over a filter on its parent. Apply
// the rim to the painted sections as they cross the bar, as in Wellbeing.
// With translate: 0, both older and newer WebKit use the section's own
// origin. A map outside its bounds can blank the entire section.
function followSections(main: HTMLElement, bar: HTMLElement, field: SVGFEImageElement) {
  // A seam between cards can cross the bar. Reuse one filter per visible
  // slice so each map has its own offset, sharing the same lens bitmap.
  const fields = [field]
  function fieldAt(index: number) {
    if (!fields[index]) {
      const template = field.closest('filter')!
      const copy = template.cloneNode(true) as SVGFilterElement
      copy.id = `${template.id}-${index}`
      template.after(copy)
      fields.push(copy.querySelector('feImage')!)
    }
    return fields[index]
  }
  function clear(item: HTMLElement) {
    item.removeAttribute('data-glass-rim')
    item.style.removeProperty('--section-rim')
  }
  let active = new Map<HTMLElement, DOMRect>()
  const skip = 'iframe, [role="dialog"], .sheet-backdrop, .brief-feedback, .cal-now-pill, .nav-title'
  let frame = 0
  function update() {
    frame = 0
    const rect = bar.getBoundingClientRect()
    const next = new Map<HTMLElement, DOMRect>()
    if (screen && !main.hasAttribute('data-entering')) {
      for (const item of screen.children) {
        if (!(item instanceof HTMLElement)) continue
        const box = item.getBoundingClientRect()
        if (!box.width || !box.height || box.bottom <= rect.top || box.top >= rect.bottom) continue
        if (item.matches(skip) || item.querySelector(skip)) continue
        next.set(item, box)
      }
    }
    for (const item of active.keys()) if (!next.has(item)) clear(item)
    let index = 0
    for (const [item, box] of next) {
      const image = fieldAt(index++)
      const x = String(rect.left - box.left)
      const y = String(rect.top - box.top)
      if (image.getAttribute('x') !== x) image.setAttribute('x', x)
      if (image.getAttribute('y') !== y) image.setAttribute('y', y)
      const id = image.closest('filter')!.id
      if (item.dataset.glassRim !== id) {
        item.style.setProperty('--section-rim', `url(#${id})`)
        item.dataset.glassRim = id
      }
    }
    active = next
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(update)
  }
  // A late safe-area inset can move the bar without resizing it. The
  // screen's bottom padding also changes, so observe its content box.
  const resize = new ResizeObserver(schedule)
  let screen: Element | null = null
  const refresh = () => {
    const current = main.querySelector(':scope > .screen')
    if (current !== screen) {
      if (screen) resize.unobserve(screen)
      if (current) resize.observe(current)
      screen = current
    }
    schedule()
  }
  const changes = new MutationObserver(refresh)
  changes.observe(main, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class', 'hidden', 'data-entering'],
  })
  resize.observe(bar)
  resize.observe(main)
  main.addEventListener('scroll', schedule, { capture: true, passive: true })
  window.visualViewport?.addEventListener('resize', schedule)
  refresh()
  return () => {
    changes.disconnect()
    resize.disconnect()
    main.removeEventListener('scroll', schedule, true)
    window.visualViewport?.removeEventListener('resize', schedule)
    cancelAnimationFrame(frame)
    for (const item of active.keys()) clear(item)
    for (const extra of fields.slice(1)) extra.closest('filter')!.remove()
  }
}

export function TabGlass() {
  const imageRef = useRef<SVGFEImageElement>(null)
  // The native shell always uses WebKit, even without prefixed CSS properties.
  const webkit =
    import.meta.env.MODE === 'iphone' ||
    ('standalone' in navigator && navigator.standalone === true) ||
    CSS.supports('-webkit-touch-callout', 'none') ||
    CSS.supports('-webkit-backdrop-filter', 'blur(1px)')
  // Leave room for card shadows on WebKit. Chromium sizes the backdrop
  // from the filter bounds, so it needs the exact capsule dimensions.
  const bounds = webkit
    ? { x: '-5%', y: '-5%', width: '110%', height: '110%' }
    : { x: '0%', y: '0%', width: '100%', height: '100%' }
  useLayoutEffect(() => {
    const field = imageRef.current
    const bar = field?.closest('nav')
    const main = bar?.closest('.app')?.querySelector('main')
    if (!bar || !field || !main) return
    const solid = window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)')
    const resize = new ResizeObserver(() => {
      const width = bar.clientWidth
      const height = bar.clientHeight
      if (solid.matches || !width || !height) return
      if (field.getAttribute('width') !== String(width) || field.getAttribute('height') !== String(height)) {
        const map = lensMap(width, height)
        if (!map) return
        for (const image of bar.querySelectorAll('feImage')) {
          image.setAttribute('width', String(width))
          image.setAttribute('height', String(height))
          image.setAttribute('href', map)
        }
      }
      if (!webkit) bar.style.setProperty('--refraction', 'url(#tab-refraction)')
    })
    let stop: (() => void) | undefined
    const reset = () => {
      resize.disconnect()
      stop?.()
      stop = undefined
      bar.style.removeProperty('--refraction')
    }
    const update = () => {
      reset()
      if (solid.matches) return
      resize.observe(bar)
      if (webkit) stop = followSections(main, bar, field)
    }
    update()
    solid.addEventListener('change', update)
    return () => {
      solid.removeEventListener('change', update)
      reset()
    }
  }, [webkit])
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <filter id="tab-refraction" {...bounds} colorInterpolationFilters="sRGB">
        <feFlood floodColor="rgb(128 128 128)" result="flat" />
        <feImage ref={imageRef} preserveAspectRatio="none" result="rim" />
        <feMerge result="field">
          <feMergeNode in="flat" />
          <feMergeNode in="rim" />
        </feMerge>
        <feDisplacementMap in="SourceGraphic" in2="field" scale="10" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
