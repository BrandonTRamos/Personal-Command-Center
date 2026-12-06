import { ChevronRightIcon, NotesIcon, PackageIcon, ServerIcon, TrendIcon, WrenchIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { useInView } from '../lib/useInView'
import { SearchButton } from '../components/SearchButton'

type Props = {
  onNavigate: (page: 'notes' | 'house' | 'orders' | 'netWorth' | 'aws') => void
}

export function More({ onNavigate }: Props) {
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()

  return (
    <>
      <NavTitle title="More" shown={!titleInView} />
      <div className="screen stack-20">
        <header className="screen-head">
          <div className="stack-4">
            <h1 ref={titleRef} className="title">More</h1>
            <p className="muted-13">Notes, home care, orders, net worth and AWS</p>
          </div>
          <SearchButton />
        </header>
        <nav className="card more-list" aria-label="More">
          <button type="button" className="more-link" onClick={() => onNavigate('notes')}>
            <span className="more-icon"><NotesIcon size={22} /></span>
            <span className="more-link-text">
              <strong>Notes</strong>
              <span>Ideas, and research from your agents</span>
            </span>
            <ChevronRightIcon size={18} />
          </button>
          <button type="button" className="more-link" onClick={() => onNavigate('house')}>
            <span className="more-icon"><WrenchIcon size={22} /></span>
            <span className="more-link-text">
              <strong>House</strong>
              <span>Home upkeep, vendors and service history</span>
            </span>
            <ChevronRightIcon size={18} />
          </button>
          <button type="button" className="more-link" onClick={() => onNavigate('orders')}>
            <span className="more-icon"><PackageIcon size={22} /></span>
            <span className="more-link-text">
              <strong>Orders</strong>
              <span>What’s on the way and when it arrives</span>
            </span>
            <ChevronRightIcon size={18} />
          </button>
          <button type="button" className="more-link" onClick={() => onNavigate('netWorth')}>
            <span className="more-icon"><TrendIcon size={22} /></span>
            <span className="more-link-text">
              <strong>Net worth</strong>
              <span>What you own and owe, account by account</span>
            </span>
            <ChevronRightIcon size={18} />
          </button>
          <button type="button" className="more-link" onClick={() => onNavigate('aws')}>
            <span className="more-icon"><ServerIcon size={22} /></span>
            <span className="more-link-text">
              <strong>AWS dashboard</strong>
              <span>Instances, apps and costs</span>
            </span>
            <ChevronRightIcon size={18} />
          </button>
        </nav>
      </div>
    </>
  )
}
