import type { ReactNode } from 'react'
import { useInView } from '../lib/useInView'
import { ChevronLeftIcon } from './Icons'
import { NavTitle } from './NavTitle'

type Props = {
  title: string
  /** One line under the title. It wraps there, never beneath the buttons. */
  summary?: ReactNode
  /** Draws the Back arrow beside the title. */
  onBack?: () => void
  backLabel?: string
  /** Up to three 44px buttons (four on Calendar away from today): the page's own, Search, then the page's own with + last. */
  children?: ReactNode
  /** The header stays put while the page scrolls, so it needs no slim title bar. */
  pinned?: boolean
}

/** The title row on every phone page. Its screen's padding puts the title at the same height everywhere. */
export function PhoneHeader({ title, summary, onBack, backLabel = 'Back to More', children, pinned = false }: Props) {
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  return (
    <>
      {!pinned && <NavTitle title={title} shown={!titleInView} />}
      <header className="phone-head">
        {onBack && (
          <button type="button" className="phone-head-back" aria-label={backLabel} onClick={onBack}>
            <ChevronLeftIcon size={24} />
          </button>
        )}
        <div className="phone-head-words">
          <h1 ref={titleRef} className="title">
            {title}
          </h1>
          {summary && <div className="phone-head-summary">{summary}</div>}
        </div>
        {children && <div className="phone-head-actions">{children}</div>}
      </header>
    </>
  )
}
