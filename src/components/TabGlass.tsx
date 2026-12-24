import { useEffect, useRef } from 'react'

// Pull the backdrop towards the capsule's centre, most strongly along its rim.
// Red and green encode horizontal and vertical offsets from neutral grey.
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
      const depth = Math.max(0, radius - Math.hypot(dx, dy))
      const gain = ((0.08 + 0.65 * Math.exp(-depth / 5)) * 255) / 26
      const index = (y * width + x) * 4
      pixels.data[index] = 128 - dx * gain
      pixels.data[index + 1] = 128 - dy * gain
      pixels.data[index + 3] = 255
    }
  }
  context.putImageData(pixels, 0, 0)
  return canvas.toDataURL()
}

export function TabGlass() {
  const image = useRef<SVGFEImageElement>(null)
  useEffect(() => {
    const field = image.current
    const bar = field?.closest('nav')
    // WebKit uses the CSS blur and edge lighting without SVG backdrop filters.
    if (!bar || !field || !navigator.userAgent.includes('Chrome/')) return
    const reduced = window.matchMedia('(prefers-reduced-transparency: reduce)')
    const observer = new ResizeObserver(() => {
      if (reduced.matches || !bar.offsetWidth || !bar.offsetHeight) return
      const map = lensMap(bar.offsetWidth, bar.offsetHeight)
      if (!map) return
      field.setAttribute('href', map)
      bar.style.setProperty('--refraction', 'url(#tab-refraction)')
    })
    const update = () => {
      observer.disconnect()
      bar.style.removeProperty('--refraction')
      if (!reduced.matches) observer.observe(bar)
    }
    update()
    reduced.addEventListener('change', update)
    return () => {
      reduced.removeEventListener('change', update)
      observer.disconnect()
      bar.style.removeProperty('--refraction')
    }
  }, [])
  return (
    <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
      <filter id="tab-refraction" x="0%" y="0%" width="100%" height="100%" colorInterpolationFilters="sRGB">
        <feImage ref={image} preserveAspectRatio="none" result="field" />
        <feDisplacementMap in="SourceGraphic" in2="field" scale="26" xChannelSelector="R" yChannelSelector="G" />
      </filter>
    </svg>
  )
}
