import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode, type SubmitEventHandler } from 'react'
import { useSheet } from '../lib/useSheet'

type Props = {
  label: string
  onClose: () => void
  children: ReactNode
  className?: string
  backdropClassName?: string
  role?: 'dialog' | 'alertdialog'
  onSubmit?: SubmitEventHandler<HTMLFormElement>
  noValidate?: boolean
  /** Sits in the page beside its list instead of over it. Switching keeps what's typed. */
  panel?: boolean
}

/** Moves focus into a panel that opens beside a list, and back to where it came from when the panel closes. */
function usePanelFocus(panel: boolean) {
  const root = useRef<HTMLDivElement>(null)
  // Fixed when it opens, so resizing the window never moves focus.
  const [opensBeside] = useState(panel)
  useLayoutEffect(() => {
    const el = root.current
    if (!opensBeside || !el) return
    const from = document.activeElement
    el.querySelector<HTMLElement>('.sheet')?.focus({ preventScroll: true })
    return () => {
      if (!el.contains(document.activeElement)) return
      // A row that moved to another group is a new element with the same id.
      const back = from?.isConnected ? from : from?.id ? document.getElementById(from.id) : null
      if (back instanceof HTMLElement) back.focus({ preventScroll: true })
    }
  }, [opensBeside])
  return root
}

/** Keep the same dialog, backdrop and swipe behavior for sheets with and without a form. */
export function Sheet({
  label,
  onClose,
  children,
  className,
  backdropClassName,
  role = 'dialog',
  onSubmit,
  noValidate,
  panel = false,
}: Props) {
  const root = usePanelFocus(panel)
  const dialog = {
    ref: useSheet(onClose),
    className: className ? `sheet ${className}` : 'sheet',
    role: panel ? 'region' : role,
    'aria-modal': panel ? undefined : true,
    tabIndex: panel ? -1 : undefined,
    'aria-label': label,
    onClick: (event: MouseEvent) => event.stopPropagation(),
  }
  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- Tapping the backdrop is extra. Escape and the sheet's own buttons close it from the keyboard.
    <div
      ref={root}
      className={panel ? 'sheet-panel' : backdropClassName ? `sheet-backdrop ${backdropClassName}` : 'sheet-backdrop'}
      onClick={panel ? undefined : onClose}
    >
      {onSubmit ? (
        <form {...dialog} onSubmit={onSubmit} noValidate={noValidate}>
          {children}
        </form>
      ) : (
        <div {...dialog}>{children}</div>
      )}
    </div>
  )
}

type SaveProps = {
  onClose: () => void
  onDelete?: () => void
  deleteLabel?: string
  disabled?: boolean
  children: ReactNode
}

export function SaveActions({ onClose, onDelete, deleteLabel = 'Delete', disabled, children }: SaveProps) {
  return (
    <div className="sheet-actions">
      {onDelete && (
        <button type="button" className="btn danger-outline" onClick={onDelete}>
          {deleteLabel}
        </button>
      )}
      <button type="button" className="btn" onClick={onClose}>
        Cancel
      </button>
      <button type="submit" className="btn primary" disabled={disabled}>
        {children}
      </button>
    </div>
  )
}

export function CloseAction({ onClose }: { onClose: () => void }) {
  return (
    <div className="sheet-actions">
      <button type="button" className="btn" autoFocus onClick={onClose}>
        Close
      </button>
    </div>
  )
}
