import { ChevronRightIcon, ServerIcon, WrenchIcon } from '../components/Icons'
import { NavTitle } from '../components/NavTitle'
import { useInView } from '../lib/useInView'

type Props = {
  onNavigate: (page: 'house' | 'aws') => void
}

export function More({ onNavigate }: Props) {
  const [titleRef, titleInView] = useInView<HTMLHeadingElement>()

  return (
    <>
      <NavTitle title="More" shown={!titleInView} />
      <div className="screen stack-20">
        <header className="stack-4">
          <h1 ref={titleRef} className="title">More</h1>
          <p className="muted-13">Home care and AWS monitoring</p>
        </header>
        <nav className="card more-list" aria-label="More">
          <button type="button" className="more-link" onClick={() => onNavigate('house')}>
            <span className="more-icon"><WrenchIcon size={22} /></span>
            <span className="more-link-text">
              <strong>House</strong>
              <span>Maintenance and service history</span>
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
