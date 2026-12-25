import type { ReactNode } from 'react'

/** Shows loading, saving and error messages around the warehouse pages. */
export function WarehouseSyncStatus({
  className,
  loaded,
  syncError,
  error,
  pending,
  onRetry,
  onDismiss,
  onLogout,
  children,
}: {
  className: string
  loaded: boolean
  syncError: string
  error: string
  pending: boolean
  onRetry: () => void
  onDismiss: () => void
  onLogout?: () => void
  children: ReactNode
}) {
  return (
    <>
      {(syncError || error) && (
        <div role="alert" className={className}>
          {syncError || error}
          {syncError && (
            <button type="button" onClick={onRetry}>
              Retry refresh
            </button>
          )}
          {syncError && !loaded && onLogout && (
            <button type="button" onClick={onLogout}>
              Sign out
            </button>
          )}
          {error && (
            <button type="button" onClick={onDismiss}>
              Dismiss
            </button>
          )}
        </div>
      )}
      {pending && (
        <div className={className} role="status">
          Saving warehouse changes…
        </div>
      )}
      {loaded
        ? children
        : !syncError && (
            <p className="sp-page-state" role="status">
              Loading your warehouse…
            </p>
          )}
    </>
  )
}
