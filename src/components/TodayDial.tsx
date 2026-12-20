import { memo, useId, useLayoutEffect, useRef, type CSSProperties } from 'react'

// The centre is permanent. The other ten positions hint at the count shown beside the dial.
const positions = [
  [0, 0, 4],
  [55, -40, 5],
  [-34, -53, 3],
  [-49, 26, 4],
  [23, 54, 3],
  [26, -78, 4],
  [8, 79, 3],
  [77, 22, 4],
  [-79, -12, 4],
  [-21, -21, 4],
  [41, 15, 4],
].map(([x, y, radius]) => ({
  x,
  y,
  radius,
  // Fraction of a turn from the beam's starting angle of -32 degrees.
  hit: (((Math.atan2(y, x) * 180) / Math.PI + 32 + 360) % 360) / 360,
}))

export const TodayDial = memo(function TodayDial({ open, done }: { open: number; done: number }) {
  const id = useId()
  const dial = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    // Anchor new contacts and remounted dials to the same document clock as the rotating beam.
    const sync = () => {
      for (const animation of dial.current?.getAnimations({ subtree: true }) ?? []) {
        animation.startTime = 0
      }
    }
    sync()
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    motion.addEventListener('change', sync)
    return () => motion.removeEventListener('change', sync)
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- open changes the number of SVG contacts whose animations must start in sync with the beam
  }, [open])

  return (
    <svg ref={dial} className="today-dial" viewBox="0 0 276 240" aria-hidden="true">
      <defs>
        <radialGradient id={id + 'halo'}>
          <stop stopColor="var(--halo)" stopOpacity=".14" />
          <stop offset="1" stopColor="var(--halo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={id + 'beam'} x2="0" y2="1">
          <stop stopColor="var(--beam)" stopOpacity=".02" />
          <stop offset="1" stopColor="var(--beam)" stopOpacity=".58" />
        </linearGradient>
        <filter id={id + 'glow'} x="-2" y="-2" width="5" height="5">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <g transform="translate(138 120)">
        <circle r="120" fill={`url(#${id}halo)`} />
        <g className="dial-grid" fill="none">
          {[26, 52, 78, 104].map((r) => (
            <circle key={r} r={r} />
          ))}
          <path d="M-120 0H120M0 120V-120M-73 -73L73 73M73 -73L-73 73" strokeDasharray="3 4" />
        </g>
        {Array.from({ length: 120 }, (_, i) => (
          <path
            key={i}
            d={`M0 -110V-${i % 5 ? 113 : 118}`}
            transform={`rotate(${i * 3})`}
            stroke={i < (120 * done) / Math.max(1, open + done) ? 'var(--lit)' : 'var(--unlit)'}
            strokeWidth={i % 5 ? 1.7 : 2.4}
          />
        ))}
        <g className="dial-hand" transform="rotate(-32)">
          <path d="M0 0L32 -99A104 104 0 0 1 104 0Z" fill={`url(#${id}beam)`} />
          <path d="M0 0H104" stroke="var(--sweep)" strokeWidth="1.8" />
        </g>
        {positions.slice(0, 1 + open).map(({ x, y, radius, hit }, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- Contacts occupy fixed slots. Changing the count only adds or drops trailing slots.
          <g key={i} transform={`translate(${x} ${y})`} style={{ '--hit': hit } as CSSProperties}>
            <circle r={radius * 2.8} fill="var(--glow)" opacity=".3" filter={`url(#${id}glow)`} />
            <circle className="dial-ring" r={radius * 2} />
            {i > 0 && <circle className="dial-echo" r={radius * 2} fill="none" opacity="0" />}
            <circle className={i ? 'dial-contact' : 'dial-hub'} r={radius} fill="var(--core)" />
          </g>
        ))}
      </g>
    </svg>
  )
})
