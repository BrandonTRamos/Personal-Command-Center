import type { Vendor } from '../data/types'
import { agendaRow, rowCallVendor } from '../lib/houseView'
import { maintenanceOpenTask, type MaintenanceGroup } from '../lib/maintenance'
import { phoneHref } from '../lib/vendors'
import { ChevronRightIcon, PhoneIcon } from './Icons'

const columns = [
  ['description', 'Description'],
  ['tags', 'Tags'],
  ['who', 'DIY/Pro'],
  ['due', 'Due date'],
] as const

type Props = {
  label: string
  jobs: MaintenanceGroup[]
  today: string
  now: Date
  vendors: Vendor[]
  onOpen: (job: MaintenanceGroup) => void
}

export function MaintenanceAgenda({ label, jobs, today, now, vendors, onOpen }: Props) {
  return (
    <div className="house-list house-agenda" role="table" aria-label={label}>
      <div role="row" className="house-columns">
        {columns.map(([key, name]) => (
          <div key={key} role="columnheader" data-column={key}>
            {name}
          </div>
        ))}
      </div>
      {jobs.map((job) => {
        const task = maintenanceOpenTask(job)
        const { meta, date, status } = agendaRow(job, today, now)
        const vendor = rowCallVendor(job, vendors)
        const cells = {
          description: (
            <div className="house-row-body">
              <button type="button" className="house-row-main" onClick={() => onOpen(job)}>
                <strong>{task.title}</strong>
              </button>
              {meta ? (
                <span>{meta}</span>
              ) : (
                task.maintenanceArea && <span className="house-area">{task.maintenanceArea}</span>
              )}
            </div>
          ),
          tags: task.maintenanceTags?.length ? (
            <div className="job-tags">
              {task.maintenanceTags.map((tag) => (
                <span className="tag" key={tag}>
                  {tag}
                </span>
              ))}
            </div>
          ) : null,
          who: task.maintenanceWho,
          due: (
            <>
              <span className="house-date" data-status={status} title={task.due ?? undefined}>
                {date}
              </span>
              {vendor ? (
                <a
                  href={phoneHref(vendor.phone!)}
                  className="house-call-btn"
                  aria-label={`Call ${vendor.name}, ${vendor.phone}`}
                >
                  <PhoneIcon size={16} />
                </a>
              ) : (
                <ChevronRightIcon size={16} />
              )}
            </>
          ),
        }
        return (
          <div key={job.id} role="row" className="house-row house-job">
            {columns.map(([key, name]) => (
              <div key={key} role="cell" data-column={key}>
                {cells[key] && (
                  <span className="house-cell-label" aria-hidden="true">
                    {name}
                  </span>
                )}
                {cells[key]}
              </div>
            ))}
          </div>
        )
      })}
    </div>
  )
}
