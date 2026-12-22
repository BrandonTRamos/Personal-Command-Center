import { Fragment, type KeyboardEvent, type ReactNode } from 'react'
import { linkAttrs, splitLinks } from '../lib/links'
import { isAppleMobile } from '../lib/platform'

/**
 * Text with any web or email addresses made clickable. Web links open in a new tab, which on a phone hands off
 * to the matching app (Zoom, Maps, Meet...) when the link supports it and the app is installed.
 * Clicks on a link don't reach the row or card around it.
 */
export function Linkify({ text }: { text: string }) {
  return (
    <>
      {splitLinks(text).map((part, i) => {
        const link = part.href ? linkAttrs(part.href, isAppleMobile()) : null
        return link ? (
          <a
            // oxlint-disable-next-line react/no-array-index-key -- URLs may repeat. The anchor displays one text segment and has no component state.
            key={i}
            className="inline-link"
            href={link.href}
            target={link.target}
            rel={link.rel}
            onClick={(e) => e.stopPropagation()}
          >
            {part.text}
          </a>
        ) : (
          // oxlint-disable-next-line react/no-array-index-key -- Identical text can recur between links. These fragments hold only plain text.
          <Fragment key={i}>{part.text}</Fragment>
        )
      })}
    </>
  )
}

/**
 * The tappable middle of a task row. A div rather than a button, so the links inside it are valid and clickable;
 * Enter and Space still open the task.
 */
export function RowOpen({
  id,
  current,
  onOpen,
  children,
}: {
  id?: string
  /** Its details are open beside the list. */
  current?: boolean
  onOpen: () => void
  children: ReactNode
}) {
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return
    e.preventDefault()
    onOpen()
  }
  return (
    <div
      id={id}
      role="button"
      tabIndex={0}
      aria-current={current || undefined}
      className="row-open"
      onClick={onOpen}
      onKeyDown={onKeyDown}
    >
      {children}
    </div>
  )
}
