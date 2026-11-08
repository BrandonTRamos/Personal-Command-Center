// Rules for swiping a bottom sheet down to close it (phone). Pure so they can be tested; the hook is useSheetDrag.ts.

/** Touches starting this close to the sheet's top edge (grabber and title) can always drag it, even when scrolled. */
export const HEADER_ZONE = 64

/**
 * Whether a touch may start a drag: from the header zone, or anywhere while the sheet's content is scrolled to the
 * top (like iOS). Never from controls that need vertical drags of their own.
 */
export function canStartDrag(opts: { offsetFromTop: number; scrollTop: number; onControl: boolean }): boolean {
  if (opts.onControl) return false
  return opts.offsetFromTop <= HEADER_ZONE || opts.scrollTop <= 0
}

/**
 * Reads the first movement of a touch: 'drag' when it heads down (more down than sideways), 'pass' when it heads
 * up or sideways (left to scroll or tap as normal), null while it's too small to tell.
 */
export function firstMove(dx: number, dy: number, slop = 4): 'drag' | 'pass' | null {
  if (Math.abs(dx) < slop && Math.abs(dy) < slop) return null
  return dy > 0 && dy >= Math.abs(dx) ? 'drag' : 'pass'
}

/** Letting go closes the sheet when it was pulled a good way down, or flicked down quickly. */
export function shouldDismiss(distance: number, velocity: number, sheetHeight: number): boolean {
  if (distance <= 0) return false
  return distance >= Math.min(140, sheetHeight * 0.3) || (velocity >= 0.5 && distance >= 30)
}
