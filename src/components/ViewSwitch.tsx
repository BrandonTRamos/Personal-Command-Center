import type { MouseEventHandler, ReactNode } from 'react'

type Option<T> = {
  value: T
  label: ReactNode
  /** Shown after the label, once it's known. */
  count?: number | false
  /** After the count, such as a dot for something new. */
  extra?: ReactNode
  /** Read instead of the label, when that's a short form. */
  spoken?: string
  title?: string
}

type Props<T> = {
  options: readonly Option<T>[]
  value: T | null
  /** Also called for the part that's already chosen. */
  onChange: (value: T) => void
  disabled?: boolean
  /** From useTabMotion, when choosing slides a page in. */
  onClickCapture?: MouseEventHandler<HTMLElement>
  className?: string
} & ({ label: string } | { labelledBy: string })

/** The one switch between views, periods and options: a grey track with the chosen part filled. */
export function ViewSwitch<T extends string>(props: Props<T>) {
  const { options, value, onChange, disabled, onClickCapture, className } = props
  return (
    <div
      className={className ? `view-switch ${className}` : 'view-switch'}
      role="group"
      aria-label={'label' in props ? props.label : undefined}
      aria-labelledby={'labelledBy' in props ? props.labelledBy : undefined}
      onClickCapture={onClickCapture}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          disabled={disabled}
          aria-label={o.spoken}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {typeof o.count === 'number' && <> {o.count}</>}
          {o.extra}
        </button>
      ))}
    </div>
  )
}
