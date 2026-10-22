import type { CSSProperties } from 'react'

/**
 * The radar app icon, sweeping like the launch screen's (same CSS: "Launch screen" in src/index.css). Its charcoal tile
 * matches the brief card, so it sits seamlessly on it. Reduce Motion holds it still.
 */
export function Logo({ size, className }: { size: number; className?: string }) {
  return (
    <div
      className={`sp-tile radar-logo${className ? ` ${className}` : ''}`}
      style={{ '--u': `${size / 512}px` } as CSSProperties}
      aria-hidden="true"
    >
      <div className="sp-ring sp-outer" />
      <div className="sp-ring sp-inner" />
      <div className="sp-sweep">
        <div className="sp-glow" />
        <div className="sp-arm" />
      </div>
      <div className="sp-blip" />
      <div className="sp-hub" />
    </div>
  )
}
