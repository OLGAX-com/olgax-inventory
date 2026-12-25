import type { Session } from '../../../services/auth'

const modeNotices: Record<Session['mode'], { label: string; text: string }> = {
  real: {
    label: 'REAL MODE',
    text: 'This screen shows saved AUREVIX records only. Demo data is never used here.',
  },
  demo: {
    label: 'DEMO MODE',
    text: 'Fictional records and simulated browser drafts. No real approvals, purchases, or stock updates. Browser data is not shared.',
  },
}

const loadErrors: Record<Session['mode'], string> = {
  real: 'Purchasing records could not be loaded. Check your connection and retry. No demo data is used in REAL mode.',
  demo: 'Could not load Purchasing data. Retry to try again.',
}

/** Tells the user where the records come from, and what could not be loaded or saved. */
export function PurchasingNotices({
  mode,
  showMode,
  preferencesUnavailable,
  storageWarning,
}: {
  mode: Session['mode']
  showMode: boolean
  preferencesUnavailable: boolean
  storageWarning?: string | null
}) {
  return (
    <>
      {showMode && (
        <div className="p01-demo-notice">
          <strong>{modeNotices[mode].label}</strong> - {modeNotices[mode].text}
        </div>
      )}
      {preferencesUnavailable && (
        <div className="p-storage-warning" role="status">
          Purchasing preferences could not be loaded. Current screen defaults are in use; open
          Settings to retry. No demo data was used.
        </div>
      )}
      {storageWarning && (
        <div className="p-storage-warning" role="alert">
          {storageWarning}
        </div>
      )}
    </>
  )
}

export function WorkspaceLoadState({
  status,
  mode,
  onRetry,
}: {
  status: 'loading' | 'error' | 'ready'
  mode: Session['mode']
  onRetry: () => void
}) {
  if (status === 'loading')
    return (
      <div className="p01-panel p01-load-state" role="status">
        Loading Purchasing workspace...
      </div>
    )
  if (status === 'error')
    return (
      <div className="p01-panel p01-load-state" role="alert">
        <h2>Purchasing unavailable</h2>
        <p>{loadErrors[mode]}</p>
        <button onClick={onRetry}>Retry</button>
      </div>
    )
  return null
}
