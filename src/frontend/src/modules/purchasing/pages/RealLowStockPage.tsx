import { useEffect, useMemo, useState } from 'react'
import type { PurchasingStockPosition } from '../types/domain'
import { Information, Panel, SelectField } from '../components/WorkspaceUI'
import { classifyStockPositionFailure, filterStockPositions, isWarehouseLowStock, type RealStockPositionReader, type StockPositionLoadFailure } from '../services/realStockPositionService'

type LoadState =
  | { status: 'loading' }
  | { status: 'unavailable'; message: string }
  | StockPositionLoadFailure
  | { status: 'ready'; positions: PurchasingStockPosition[] }

const unavailableMessage = 'The Warehouse owner has not connected the approved, read-only Purchasing stock feed. Existing Warehouse routes are not used because they are role-restricted and may seed Development data.'

function displayTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function RealLowStockPage({ service, search, onReauthenticate, onBack }: {
  service: RealStockPositionReader
  search: string
  onReauthenticate: () => void
  onBack: () => void
}) {
  const [state, setState] = useState<LoadState>(() => service.getStockPositions
    ? { status: 'loading' }
    : { status: 'unavailable', message: unavailableMessage })
  const [warehouseId, setWarehouseId] = useState('')
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    if (!service.getStockPositions) return () => { active = false }
    service.getStockPositions()
      .then(positions => { if (active) setState({ status: 'ready', positions }) })
      .catch((error: unknown) => { if (active) setState(classifyStockPositionFailure(error)) })
    return () => { active = false }
  }, [service, attempt])

  const warehouses = useMemo(() => state.status === 'ready'
    ? [...new Map(state.positions.map(position => [position.warehouseId, position.warehouseName])).entries()]
      .map(([id, name]) => ({ value: id, label: name })).sort((a, b) => a.label.localeCompare(b.label))
    : [], [state])
  const filtered = state.status === 'ready' ? filterStockPositions(state.positions, search, warehouseId) : []
  const lowCount = state.status === 'ready' ? state.positions.filter(isWarehouseLowStock).length : 0

  return <>
    <Information title="Warehouse-owned stock data">
      <p>This page displays physical quantities and the stock status returned by Warehouse. It does not calculate available stock, replenishment quantities, or purchase requests. TBD-11 remains unresolved.</p>
    </Information>
    {state.status === 'loading' && <Panel title="Warehouse stock positions"><p role="status">Loading stock positions…</p></Panel>}
    {state.status === 'unavailable' && <Panel title="Stock visibility is not connected"><p role="alert">{state.message}</p><button type="button" onClick={onBack}>Return to Purchasing dashboard</button></Panel>}
    {state.status === 'unauthorized' && <Panel title="Warehouse stock access unavailable"><p role="alert">{state.message}</p>{state.code === 401
      ? <button type="button" onClick={onReauthenticate}>Sign out and sign in again</button>
      : <button type="button" onClick={onBack}>Return to Purchasing dashboard</button>}</Panel>}
    {state.status === 'error' && <Panel title="Warehouse stock unavailable"><p role="alert">{state.message}</p><button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Retry</button></Panel>}
    {state.status === 'ready' && <>
      <div className="p01-metrics p-metrics" aria-label="Stock position summary">
        <article className="p01-metric"><h2>Stock positions</h2><strong>{state.positions.length}</strong><p>Records returned by Warehouse</p></article>
        <article className="p01-metric"><h2>Warehouse-classified low stock</h2><strong>{lowCount}</strong><p>Low Stock or Out of Stock status</p></article>
      </div>
      <Panel title="Stock positions" subtitle="Search by product, SKU or warehouse. Quantities and status come from Warehouse.">
        <div className="p-filter-row">
          <SelectField label="Warehouse" value={warehouseId} options={warehouses} onChange={setWarehouseId} />
        </div>
        {!state.positions.length
          ? <p className="p01-empty" role="status">No stock positions were returned by Warehouse.</p>
          : !filtered.length
            ? <p className="p01-empty" role="status">No stock positions match these filters.</p>
            : <div className="p-table-wrap"><table className="p01-table">
              <caption className="p01-sr-only">Warehouse stock positions</caption>
              <thead><tr><th scope="col">Product</th><th scope="col">SKU</th><th scope="col">Warehouse</th><th scope="col">Physical stock</th><th scope="col">Reorder level</th><th scope="col">Status</th><th scope="col">Updated</th></tr></thead>
              <tbody>{filtered.map(position => <tr key={`${position.warehouseId}:${position.productId}`}>
                <td>{position.productName}</td><td>{position.sku}</td><td>{position.warehouseName}</td>
                <td>{position.physicalQuantity} {position.unit}</td><td>{position.reorderLevel} {position.unit}</td>
                <td><span className={`p-badge p-badge-${position.status.toLowerCase().replaceAll(' ', '-')}`}>{position.status}</span></td>
                <td>{displayTimestamp(position.updatedAtUtc)}</td>
              </tr>)}</tbody>
            </table></div>}
      </Panel>
    </>}
  </>
}
