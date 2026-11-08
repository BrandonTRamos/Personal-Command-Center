import { useSheet } from '../lib/useSheet'
import { MaintenanceDetails, type MaintenanceDetailsProps } from './MaintenanceDetails'
import '../house.css'

export function MaintenanceSheet(props: MaintenanceDetailsProps & { onClose: () => void }) {
  const ref = useSheet(props.onClose)
  return <div className="sheet-backdrop" onClick={props.onClose}>
    <div ref={ref} className="sheet wide maintenance-sheet" role="dialog" aria-modal="true" aria-label="Maintenance details" onClick={e => e.stopPropagation()}>
      <MaintenanceDetails {...props} />
    </div>
  </div>
}
