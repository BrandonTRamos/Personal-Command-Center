import { Fragment, memo, useId, useLayoutEffect, useRef, type CSSProperties } from 'react'

// The panel's corner hides the dial's top and right, so every contact sits at the lower left, in the part that shows.
// The centre is permanent. The other ten positions hint at the count in the heading.
const positions = [
  [0, 0, 4],
  [-49, 26, 5],
  [32, 44, 4],
  [-66, -20, 4],
  [-12, 66, 4],
  [48, 4, 4],
  [-45, 72, 3],
  [-32, -12, 4],
  [37, 78, 3],
  [-86, 12, 4],
  [4, 32, 4],
].map(([x, y, radius]) => ({
  x,
  y,
  radius,
  // Fraction of a turn from the beam's starting angle of -32 degrees.
  hit: (((Math.atan2(y, x) * 180) / Math.PI + 32 + 360) % 360) / 360,
}))

// The ticks that show, clockwise from the panel's right edge round to its top edge, in 3 degree steps from the top.
const TICKS = 120
const FIRST = 48
const SHOWN = 47

/** Progress fills the ticks that show. The hidden ones light only with the last, for All clear, which shows them all. */
function litTick(tick: number, open: number, done: number) {
  const place = tick - FIRST
  const share = done / Math.max(1, open + done)
  return place >= 0 && place < SHOWN ? place < Math.round(share * SHOWN) : share === 1
}

/** The dial's 276 by 240 box, with 0,0 at its centre. */
const BOX = '-138 -120 276 240'

export const TodayDial = memo(function TodayDial({ open, done }: { open: number; done: number }) {
  const id = useId()
  const dial = useRef<HTMLDivElement>(null)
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
  const contacts = positions.slice(0, 1 + open)

  // Each moving part is its own <svg>, so the browser moves a finished picture instead of redrawing the dial every frame
  // (Safari redraws the whole SVG when something inside it moves).
  return (
    <div ref={dial} className="today-dial" aria-hidden="true">
      <svg viewBox={BOX}>
        <defs>
          <radialGradient id={id + 'halo'}>
            <stop stopColor="var(--halo)" stopOpacity=".14" />
            <stop offset="1" stopColor="var(--halo)" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle r="120" fill={`url(#${id}halo)`} />
        <g className="dial-grid" fill="none">
          {[26, 52, 78, 104].map((r) => (
            <circle key={r} r={r} />
          ))}
          <path d="M-120 0H120M0 120V-120M-73 -73L73 73M73 -73L-73 73" strokeDasharray="3 4" />
        </g>
        {Array.from({ length: TICKS }, (_, i) => (
          <path
            key={i}
            d={`M0 -110V-${i % 5 ? 113 : 118}`}
            transform={`rotate(${i * 3})`}
            stroke={litTick(i, open, done) ? 'var(--lit)' : 'var(--unlit)'}
            strokeWidth={i % 5 ? 1.7 : 2.4}
          />
        ))}
      </svg>
      <svg className="dial-hand" viewBox={BOX}>
        <defs>
          <linearGradient id={id + 'beam'} x2="0" y2="1">
            <stop stopColor="var(--beam)" stopOpacity=".02" />
            <stop offset="1" stopColor="var(--beam)" stopOpacity=".58" />
          </linearGradient>
        </defs>
        <path d="M0 0L32 -99A104 104 0 0 1 104 0Z" fill={`url(#${id}beam)`} />
        <path d="M0 0H104" stroke="var(--sweep)" strokeWidth="1.8" />
      </svg>
      <svg viewBox={BOX}>
        {contacts.map(({ x, y, radius }, i) => (
          // oxlint-disable-next-line react/no-array-index-key -- Contacts occupy fixed slots. Changing the count only adds or drops trailing slots.
          <g key={i} transform={`translate(${x} ${y})`}>
            <circle className="dial-ring" r={radius * 2} />
            {i === 0 && <circle className="dial-hub" r={radius} fill="var(--core)" />}
          </g>
        ))}
      </svg>
      {contacts.slice(1).map(({ x, y, radius, hit }, i) => {
        // Every part keeps the dial's own box and scales about its contact. Smaller boxes would round to whole pixels
        // and sit off-centre in their rings.
        const style = {
          '--hit': hit,
          transformOrigin: `${((138 + x) / 276) * 100}% ${((120 + y) / 240) * 100}%`,
        } as CSSProperties
        return (
          // oxlint-disable-next-line react/no-array-index-key -- Contacts occupy fixed slots. Changing the count only adds or drops trailing slots.
          <Fragment key={i}>
            <svg className="dial-echo" viewBox={BOX} style={style}>
              <circle cx={x} cy={y} r={radius * 2} fill="none" />
            </svg>
            <svg className="dial-contact" viewBox={BOX} style={style}>
              <circle cx={x} cy={y} r={radius} fill="var(--core)" />
            </svg>
          </Fragment>
        )
      })}
    </div>
  )
})
