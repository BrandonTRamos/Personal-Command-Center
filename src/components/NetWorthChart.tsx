import { useId, useMemo, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import {
  chartDay,
  chartGeometry,
  nearestPoint,
  pointLabel,
  type ChangeDirection,
  type ChartPoint,
} from '../lib/netWorthChart'

// The plot's own coordinates; the SVG stretches to the card (the line keeps its 3px with non-scaling-stroke), and the
// labels, marker and crosshair are HTML placed by percent so text never stretches.
const WIDTH = 1000
const HEIGHT = 100

type Props = {
  points: ChartPoint[]
  today: string
  /** Hide amounts: gridline labels and the readout's amount as dots. */
  hidden?: boolean
  /** Tints the line and its fill. Green up, red down, neutral when flat or hidden. */
  tone?: ChangeDirection
}

/**
 * Net worth over the chosen period: a line over a soft fill, with light gridlines. Touching (and dragging) or
 * hovering shows the date and Net worth at the nearest point; arrow keys step through the points.
 */
export function NetWorthChart({ points, today, hidden = false, tone = 'flat' }: Props) {
  const fillId = `nw-fill-${useId().replace(/:/g, '')}`
  const geometry = useMemo(() => chartGeometry(points, { width: WIDTH, height: HEIGHT }, { hidden }), [points, hidden])
  const [picked, setPicked] = useState<number | null>(null)
  const pick = picked !== null ? geometry.points[picked] : undefined
  const path = geometry.points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ')
  const first = points[0]
  const last = points[points.length - 1]
  const ends = [geometry.points[0], geometry.points[geometry.points.length - 1]]
  const area = `${path} L${ends[1].x.toFixed(2)},${HEIGHT} L${ends[0].x.toFixed(2)},${HEIGHT} Z`

  const follow = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    if (box.width) setPicked(nearestPoint(geometry, ((e.clientX - box.left) / box.width) * WIDTH))
  }
  const step = (e: KeyboardEvent<HTMLDivElement>) => {
    const move =
      e.key === 'ArrowRight'
        ? 1
        : e.key === 'ArrowLeft'
          ? -1
          : e.key === 'End'
            ? Infinity
            : e.key === 'Home'
              ? -Infinity
              : 0
    if (!move) return
    e.preventDefault()
    setPicked((i) =>
      Math.max(0, Math.min(geometry.points.length - 1, (i ?? (move > 0 ? -1 : geometry.points.length)) + move)),
    )
  }
  const at = (p: { x: number; y: number }) =>
    ({ '--x': `${(p.x / WIDTH) * 100}%`, '--y': `${(p.y / HEIGHT) * 100}%` }) as CSSProperties

  return (
    <div className="nw-chart">
      <div className="nw-chart-readout" aria-live="polite">
        {pick ? pointLabel(pick, today, hidden) : ''}
      </div>
      {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- The arrow keys read each point aloud through the readout. No single control role fits a chart. */}
      <div
        className="nw-plot"
        role="group"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- It takes focus so the arrow keys can reach its points.
        tabIndex={0}
        aria-label={`Net worth chart, ${points.length} points from ${chartDay(first.date, today)} to today. Use the arrow keys to read each point.`}
        onPointerDown={follow}
        onPointerMove={follow}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
        onKeyDown={step}
        onBlur={() => setPicked(null)}
      >
        {geometry.ticks.map((t) => (
          <div key={t.value} className="nw-grid" style={at({ x: 0, y: t.y })}>
            <span className="nw-grid-label" aria-hidden={hidden || undefined}>
              {t.label}
            </span>
          </div>
        ))}
        <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true" data-tone={tone}>
          <defs>
            <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" className="nw-fill-top" />
              <stop offset="100%" className="nw-fill-bottom" />
            </linearGradient>
          </defs>
          <path className="nw-area" d={area} fill={`url(#${fillId})`} />
          <path className="nw-line" d={path} vectorEffect="non-scaling-stroke" />
        </svg>
        {pick && (
          <>
            <span className="nw-crosshair" style={at(pick)} aria-hidden="true" />
            <span className="nw-marker" style={at(pick)} aria-hidden="true" />
          </>
        )}
        {!pick && (
          <span
            className="nw-marker nw-marker-end"
            style={at(geometry.points[geometry.points.length - 1])}
            aria-hidden="true"
          />
        )}
      </div>
      <div className="nw-chart-dates" aria-hidden="true">
        <span>{chartDay(first.date, today)}</span>
        <span>{last.date === today ? 'Today' : chartDay(last.date, today)}</span>
      </div>
    </div>
  )
}
