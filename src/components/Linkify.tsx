import { Fragment, type KeyboardEvent, type ReactNode } from 'react'
import { splitLinks } from '../lib/links'

/**
 * Text with any web or email addresses made clickable. Web links open in a new tab, which on a phone hands off
 * to the matching app (Zoom, Maps, Meet...) when the link supports it and the app is installed.
 * Clicks on a link don't reach the row or card around it.
 */
export function Linkify({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, i) =>
        part.href ? (
          <a
            key={i}
            className="inline-link"
            href={part.href}
            {...(part.href.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' })}
            onClick={(e) => e.stopPropagation()}
          >
            {part.text}
          </a>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  )
}

/**
 * The tappable middle of a task row. A div rather than a button, so the links inside it are valid and clickable;
 * Enter and Space still open the task.
 */
export function RowOpen({ onOpen, children }: { onOpen: () => void; children: ReactNode }) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault()
    onOpen()
  }
  return (
    <div role="button" tabIndex={0} className="row-open" onClick={onOpen} onKeyDown={onKeyDown}>
      {children}
    </div>
  )
}
