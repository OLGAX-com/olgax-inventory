import { AdminDialog } from './AccessUI'

export function SettingsSaveConfirmation({ onClose }: { onClose: () => void }) {
  return (
    <AdminDialog
      title="Preference saved — demonstration only."
      subtitle="Actual persistence requires U14 and API work."
      onClose={onClose}
      className="av-settings-confirm"
    >
      <div className="av-settings-confirm-icon" aria-hidden="true">
        ✓
      </div>
      <p className="av-settings-confirm-label">SUCCESS · DEMO</p>
      <button type="button" className="av-access-primary" onClick={onClose}>
        Close preview
      </button>
    </AdminDialog>
  )
}
