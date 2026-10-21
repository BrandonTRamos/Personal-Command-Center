/** The radar app icon (public/favicon.svg, precached by the service worker so it works offline). Its charcoal tile
 * matches the brief card, so it sits seamlessly on it. */
export function Logo({ size, className }: { size: number; className?: string }) {
  return <img src="/favicon.svg" width={size} height={size} alt="" className={className} />
}
