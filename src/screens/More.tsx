import { useMemo, useState, type ComponentType, type ReactNode } from 'react'
import type { Note, NoteFollowUp, Task } from '../data/types'
import { NotesIcon, PackageIcon, ServerIcon, TrendIcon, WrenchIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { SearchButton } from '../components/SearchButton'
import { toISODate } from '../lib/dates'
import { houseHubSummary, notesHubSummary, type AwsHubSummary, type HubBadge } from '../lib/moreHub'
import { useInView } from '../lib/useInView'
import { useMoreCache } from '../lib/useMoreCache'

type Destination = 'notes' | 'house' | 'orders' | 'netWorth' | 'aws'

type Props = {
  onNavigate: (page: Destination) => void
  /** Live from App: notes and their follow-ups (already loaded for Today's research pill). */
  notes: Note[]
  followUps: NoteFollowUp[]
  /** Live from App: every task, House's Jobs included. */
  allTasks: Task[]
}

const AWS_STATUS: Record<AwsHubSummary['tone'], string> = {
  ok: 'All good',
  busy: 'Something under way',
  danger: 'Needs attention',
  muted: 'Not checked on this device yet',
}

type TileProps = {
  hub: Exclude<Destination, 'aws'>
  title: string
  subtitle: string
  Icon: ComponentType<{ size?: number }>
  /** The top-right status: a badge, or the Orders tile's status dots. */
  status?: ReactNode
  onClick: () => void
}

function Tile({ hub, title, subtitle, Icon, status, onClick }: TileProps) {
  return (
    <button type="button" className="card more-link more-tile" onClick={onClick}>
      <span className="more-tile-top">
        <span className="more-tile-ico" data-hub={hub}><Icon size={18} /></span>
        {status}
      </span>
      <strong className="more-tile-title">{title}</strong>
      <span className="more-tile-sub">{subtitle}</span>
    </button>
  )
}

const Badge = ({ badge }: { badge: HubBadge | null }) =>
  badge ? <span className="more-badge" data-tone={badge.tone}>{badge.label}</span> : null

export function More({ onNavigate, notes, followUps, allTasks }: Props) {
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()
  // Read when More opens, like the saved copies below.
  const [today] = useState(() => toISODate(new Date()))
  const notesHub = useMemo(() => notesHubSummary(notes, followUps), [notes, followUps])
  const house = useMemo(() => houseHubSummary(allTasks, today), [allTasks, today])
  const saved = useMoreCache()

  return (
    <>
      <NavTitle title="More" shown={!titleInView} />
      <div className="screen stack-20">
        <header className="screen-head">
          <div className="stack-4">
            <h1 ref={titleRef} className="title">More</h1>
            <p className="muted-13">Everything else at a glance</p>
          </div>
          <SearchButton />
        </header>
        <nav className="more-hub" aria-label="More">
          <div className="more-grid">
            <Tile hub="notes" title="Notes" subtitle={notesHub.subtitle} Icon={NotesIcon} status={<Badge badge={notesHub.badge} />} onClick={() => onNavigate('notes')} />
            <Tile hub="house" title="House" subtitle={house.subtitle} Icon={WrenchIcon} status={<Badge badge={house.badge} />} onClick={() => onNavigate('house')} />
            <Tile
              hub="orders"
              title="Orders"
              subtitle={saved.orders.subtitle}
              Icon={PackageIcon}
              status={
                saved.orders.dots.length > 0 && (
                  <span className="more-order-dots" aria-hidden="true">
                    {saved.orders.dots.map((s) => <span key={s} data-order-status={s} />)}
                  </span>
                )
              }
              onClick={() => onNavigate('orders')}
            />
            <Tile hub="netWorth" title="Net worth" subtitle={saved.netWorth.subtitle} Icon={TrendIcon} status={<Badge badge={saved.netWorth.badge} />} onClick={() => onNavigate('netWorth')} />
          </div>
          <button type="button" className="card more-link more-aws" onClick={() => onNavigate('aws')}>
            <span className="more-tile-ico" data-hub="aws"><ServerIcon size={18} /></span>
            <span className="more-aws-text">
              <strong className="more-tile-title">AWS dashboard</strong>
              <span className="more-tile-sub">{saved.aws.subtitle}</span>
            </span>
            <span className="more-aws-dot" data-tone={saved.aws.tone} aria-hidden="true" />
            <span className="sr-only">{AWS_STATUS[saved.aws.tone]}</span>
          </button>
        </nav>
      </div>
    </>
  )
}
