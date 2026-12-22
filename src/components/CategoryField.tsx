import { CATEGORY_MAX } from '../lib/tasks'

type FieldProps = {
  /** Prefix for the input and suggestion list ids, unique on the page. */
  id: string
  value: string
  onChange: (value: string) => void
  /** Categories already in use, offered as you type (taskCategories in src/lib/tasks.ts). */
  suggestions: string[]
}

/** Free-form category with the ones already in use suggested, so the same name gets reused. */
export function CategoryField({ id, value, onChange, suggestions }: FieldProps) {
  return (
    <label className="field-label">
      Category
      <input
        className="field"
        type="text"
        list={`${id}-categories`}
        placeholder="Optional, e.g. Home"
        maxLength={CATEGORY_MAX}
        autoComplete="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      <datalist id={`${id}-categories`}>
        {suggestions.map((c) => (
          // oxlint-disable-next-line jsx-a11y/control-has-associated-label -- The browser shows and reads the value. Text here would become part of the field's own label.
          <option key={c} value={c} />
        ))}
      </datalist>
    </label>
  )
}
