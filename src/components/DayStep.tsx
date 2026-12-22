import { ChevronLeftIcon, ChevronRightIcon } from './Icons'

type Props = {
  /** The day shown: "Today", "Tomorrow", "Wed, Dec 23". */
  title: string
  offset: number
  onChange: (offset: number) => void
}

/** Today's day switch: arrows around the day's name, which returns to today. */
export function DayStep({ title, offset, onChange }: Props) {
  return (
    <div className="day-step" role="group" aria-label="Choose day">
      <button type="button" aria-label="Previous day" onClick={() => onChange(offset - 1)}>
        <ChevronLeftIcon size={16} strokeWidth={2.5} />
      </button>
      <button
        type="button"
        className="day-step-name"
        data-away={offset !== 0 || undefined}
        aria-label={offset === 0 ? undefined : `${title}, back to today`}
        onClick={() => onChange(0)}
      >
        {title}
      </button>
      <button type="button" aria-label="Next day" onClick={() => onChange(offset + 1)}>
        <ChevronRightIcon size={16} strokeWidth={2.5} />
      </button>
    </div>
  )
}
