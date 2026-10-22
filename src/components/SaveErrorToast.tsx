import { CloseIcon } from './Icons'
import { dismissSaveError, useSaveError } from '../lib/saveErrors'

/** Red message at the top when a change couldn't be saved; it goes by itself after a few seconds. */
export function SaveErrorToast() {
  const error = useSaveError()
  if (!error) return null
  return (
    <div className="save-error" role="alert" key={error.id}>
      <div>
        <strong>{error.title}</strong>
        <span>{error.detail}</span>
      </div>
      <button type="button" aria-label="Dismiss" onClick={dismissSaveError}>
        <CloseIcon />
      </button>
    </div>
  )
}
