import { useEffect, useState } from 'react'
import type { Briefing } from '../data/types'
import { prepareBriefing } from '../lib/briefings'
import { useResolvedTheme } from '../lib/theme'
import type { BriefingsApi } from '../lib/useBriefings'

type Props = {
  briefing: Briefing
  api: Pick<BriefingsApi, 'load' | 'markRead'>
}

type State = { key: string; html: string } | { key: string; error: string }

/**
 * Shows a briefing's HTML in a sandboxed frame: its own scripts run (expand/collapse buttons and the like), but it
 * has no access to the app, can't make network requests, and its links open in a new tab. Opening it marks it read.
 */
export function BriefingFrame({ briefing, api }: Props) {
  const { load, markRead } = api
  const theme = useResolvedTheme()
  const key = `${briefing.id}@${briefing.publishedAt}`
  const [state, setState] = useState<State | null>(null)
  const current = state?.key === key ? state : null

  useEffect(() => {
    let live = true
    load(briefing).then(
      (html) => live && setState({ key, html: prepareBriefing(html) }),
      (err: unknown) => live && setState({ key, error: err instanceof Error ? err.message : String(err) }),
    )
    return () => {
      live = false
    }
  }, [briefing, key, load])

  const unread = !briefing.readAt
  useEffect(() => {
    if (unread) markRead(briefing.id)
  }, [unread, briefing.id, markRead])

  if (!current) return <div className="bf-status">Loading…</div>
  if ('error' in current) return <div className="bf-status">Couldn't load this briefing. {current.error}</div>
  return (
    <iframe
      key={key}
      className="bf-frame"
      title={briefing.title}
      srcDoc={current.html}
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
      referrerPolicy="no-referrer"
      // Pages that follow light/dark (prefers-color-scheme) match the app's theme instead of the device's.
      style={{ colorScheme: theme }}
    />
  )
}
