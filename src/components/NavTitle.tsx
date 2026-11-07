type Props = {
  title: string
  /** True once the screen's large title has scrolled out of view. */
  shown: boolean
}

/**
 * iOS-style compact title: a slim frosted bar at the top with the screen's name, faded in once the large title has
 * scrolled away. Decorative (the large title is the real heading), so it's hidden from screen readers.
 */
export function NavTitle({ title, shown }: Props) {
  return (
    <div className="nav-title" data-shown={shown} aria-hidden="true">
      <span>{title}</span>
    </div>
  )
}
