import type { MouseEvent, ReactNode, SubmitEventHandler } from 'react'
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
}: Props) {
  const dialog = {
    ref: useSheet(onClose),
    className: className ? `sheet ${className}` : 'sheet',
    role,
    'aria-modal': true,
    'aria-label': label,
    onClick: (event: MouseEvent) => event.stopPropagation(),
  }
  return (
    <div className={backdropClassName ? `sheet-backdrop ${backdropClassName}` : 'sheet-backdrop'} onClick={onClose}>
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
