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

export function TabGlass() {
  const image = useRef<SVGFEImageElement>(null)
  useLayoutEffect(() => {
    const field = image.current
    const bar = field?.closest('nav')
    const main = bar?.closest('.app')?.querySelector('main')
    if (!bar || !field || !main) return
    const solid = window.matchMedia('(prefers-reduced-transparency: reduce), (forced-colors: active)')
    // WebKit can displace a rendered page but not a backdrop. Command scrolls
    // inside a fixed main pane, so the rim stays aligned even during overscroll.
    const webkit = CSS.supports('-webkit-touch-callout', 'none') || CSS.supports('-webkit-backdrop-filter', 'blur(1px)')
    const resize = new ResizeObserver(() => {
      const width = bar.clientWidth
      const height = bar.clientHeight
      if (solid.matches || !width || !height) return
      if (webkit) {
        field.setAttribute('x', String(bar.offsetLeft - main.offsetLeft))
        field.setAttribute('y', String(bar.offsetTop - main.offsetTop))
      }
      if (field.getAttribute('width') !== String(width) || field.getAttribute('height') !== String(height)) {
        const map = lensMap(width, height)
        if (!map) return
        field.setAttribute('width', String(width))
        field.setAttribute('height', String(height))
        field.setAttribute('href', map)
      }
      if (webkit) main.setAttribute('data-glass-rim', '')
      else bar.style.setProperty('--refraction', 'url(#tab-refraction)')
    })
    const reset = () => {
      resize.disconnect()
      main.removeAttribute('data-glass-rim')
      bar.style.removeProperty('--refraction')
    }
    const update = () => {
      reset()
      if (solid.matches) return
      resize.observe(bar)
      if (webkit) resize.observe(main)
    }
    update()
    solid.addEventListener('change', update)
    return () => {
      solid.removeEventListener('change', update)
      reset()
    }
  }, [])
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <filter id="tab-refraction" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feFlood floodColor="rgb(128 128 128)" result="flat" />
        <feImage ref={image} preserveAspectRatio="none" result="rim" />
        <feMerge result="field">
          <feMergeNode in="flat" />
          <feMergeNode in="rim" />
        </feMerge>
        <feDisplacementMap in="SourceGraphic" in2="field" scale="10" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
