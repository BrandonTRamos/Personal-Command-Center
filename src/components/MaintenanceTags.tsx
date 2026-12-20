import { useId } from 'react'
import type { Task } from '../data/types'
import { maintenanceTags } from '../lib/maintenance'
import { CloseIcon, PlusIcon } from './Icons'

export type TagDraft = { tags: string[]; text: string }

export function MaintenanceTags({
  tasks,
  draft,
  onChange,
}: {
  tasks: Task[]
  draft: TagDraft
  onChange: (draft: TagDraft) => void
}) {
  const field = useId()
  const { tags, text } = draft
  const selected = new Set(tags.map((tag) => tag.toLowerCase()))
  const choices = maintenanceTags(tasks.flatMap((t) => (t.maintenanceId ? (t.maintenanceTags ?? []) : [])))
    .filter((tag) => !selected.has(tag.toLowerCase()))
    .sort((a, b) => a.localeCompare(b))
  const add = () => onChange({ tags: maintenanceTags([...tags, text]), text: '' })

  return (
    <div role="group" aria-label="Job tags" className="job-tag-editor">
      <label className="field-label" htmlFor={field}>
        Tags
      </label>
      {tags.length > 0 && (
        <div className="job-tags">
          {tags.map((tag) => (
            <button
              key={tag}
              type="button"
              className="tag"
              aria-label={`Remove tag ${tag}`}
              onClick={() => onChange({ tags: tags.filter((t) => t !== tag), text })}
            >
              {tag}
              <CloseIcon size={14} />
            </button>
          ))}
        </div>
      )}
      <div className="job-tag-input">
        <input
          id={field}
          className="field"
          placeholder="New tag"
          value={text}
          onChange={(e) => onChange({ tags, text: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault()
              if (text.trim()) add()
            }
          }}
        />
        <button type="button" className="btn ghost" disabled={!text.trim()} onClick={add}>
          Add tag
        </button>
      </div>
      {choices.length > 0 && (
        <details className="job-tag-choices">
          <summary>Reuse tags</summary>
          <div className="job-tags">
            {choices.map((tag) => (
              <button key={tag} type="button" className="tag" onClick={() => onChange({ tags: [...tags, tag], text })}>
                <PlusIcon size={14} />
                {tag}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  )
}
