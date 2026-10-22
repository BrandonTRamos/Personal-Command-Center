import { useEffect } from 'react'
import type { Briefing } from '../data/types'
import { briefingMeta } from '../lib/briefings'
import { useNow } from '../lib/now'
import type { BriefingsApi } from '../lib/useBriefings'
import { BriefingFrame } from './BriefingFrame'
import { ChevronLeftIcon, TrashIcon } from './Icons'

type Props = {
  briefing: Briefing
  api: BriefingsApi
  onClose: () => void
  onDelete: () => void
}

/** Mobile: a briefing full screen, over the tab bar. */
export function BriefingReader({ briefing, api, onClose, onDelete }: Props) {
  const now = useNow()

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div className="reader" role="dialog" aria-modal="true" aria-label={briefing.title}>
      <header className="reader-head">
        <button type="button" className="icon-btn" aria-label="Back" onClick={onClose}>
          <ChevronLeftIcon size={24} />
        </button>
        <div className="reader-title">
          <div className="reader-name">{briefing.title}</div>
          <div className="reader-meta">{briefingMeta(briefing, now)}</div>
        </div>
        <button type="button" className="icon-btn" aria-label="Delete briefing" onClick={onDelete}>
          <TrashIcon size={20} />
        </button>
      </header>
      <BriefingFrame briefing={briefing} api={api} />
    </div>
  )
}
