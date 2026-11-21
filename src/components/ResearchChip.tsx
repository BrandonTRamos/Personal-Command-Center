import { SparkIcon } from './Icons'
import { newResearchLabel, type NewResearch } from '../lib/notes'

/**
 * Today's pill for research an agent has posted (findings, or an answer to a follow-up) that hasn't been opened yet:
 * "Research ready", "Answer ready", "3 research updates". Gone once every one has been opened.
 */
export function ResearchChip({ items, onOpen }: { items: NewResearch[]; onOpen: () => void }) {
  if (!items.length) return null
  return (
    <button type="button" className="stat-chip" data-tone="new" onClick={onOpen}>
      <SparkIcon size={15} />
      {newResearchLabel(items)}
    </button>
  )
}
