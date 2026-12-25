import { Panel } from '../components/WorkspaceUI'
import type { StockLoadState } from './useStockPositions'

/** Explains why the stock list is not on the screen, and what the user can do. */
export function StockLoadMessage({
  state,
  onRetry,
  onReauthenticate,
  onBack,
}: {
  state: Exclude<StockLoadState, { status: 'ready' }>
  onRetry: () => void
  onReauthenticate: () => void
  onBack: () => void
}) {
  const backButton = (
    <button type="button" onClick={onBack}>
      Return to Purchasing dashboard
    </button>
  )
  switch (state.status) {
    case 'loading':
      return (
        <Panel title="Warehouse stock positions">
          <p role="status">Loading stock positions…</p>
        </Panel>
      )
    case 'unavailable':
      return (
        <Panel title="Stock visibility is not connected">
          <p role="alert">{state.message}</p>
          {backButton}
        </Panel>
      )
    case 'unauthorized':
      return (
        <Panel title="Warehouse stock access unavailable">
          <p role="alert">{state.message}</p>
          {state.code === 401 ? (
            <button type="button" onClick={onReauthenticate}>
              Sign out and sign in again
            </button>
          ) : (
            backButton
          )}
        </Panel>
      )
    case 'error':
      return (
        <Panel title="Warehouse stock unavailable">
          <p role="alert">{state.message}</p>
          <button type="button" onClick={onRetry}>
            Retry
          </button>
        </Panel>
      )
  }
}
