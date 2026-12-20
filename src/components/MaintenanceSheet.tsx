import { Sheet } from './Sheet'
import { MaintenanceDetails, type MaintenanceDetailsProps } from './MaintenanceDetails'
import '../house.css'

export function MaintenanceSheet(props: MaintenanceDetailsProps & { onClose: () => void }) {
  return (
    <Sheet
      label="Maintenance details"
      onClose={props.onClose}
      backdropClassName={props.agenda ? 'house-drawer' : undefined}
      className="wide maintenance-sheet"
    >
      <MaintenanceDetails {...props} />
    </Sheet>
  )
}
