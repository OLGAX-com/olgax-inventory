import { useEffect, useMemo, useState } from 'react'
import type { PurchasingRoute, PurchasingStockPosition } from '../types/domain'
import { DefinitionList, Metrics, Panel, RecordButton, RecordList, SelectField } from '../components/WorkspaceUI'
import { classifyStockPositionFailure, filterStockPositions, isWarehouseLowStock, type RealStockPositionReader, type StockPositionLoadFailure } from '../services/realStockPositionService'

type LoadState =
  | { status: 'loading' }
  | { status: 'unavailable'; message: string }
  | StockPositionLoadFailure
  | { status: 'ready'; positions: PurchasingStockPosition[] }

const unavailableMessage = 'Warehouse stock levels are unavailable to Purchasing. Contact your warehouse manager for current quantities.'

function displayTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function RealLowStockPage({ service, search, navigate, onReauthenticate, onBack }: {
  service: RealStockPositionReader
  navigate: (route: PurchasingRoute) => void
  search: string
  onReauthenticate: () => void
  onBack: () => void
}) {
  const [state, setState] = useState<LoadState>(() => service.getStockPositions
    ? { status: 'loading' }
    : { status: 'unavailable', message: unavailableMessage })
  const [warehouseId, setWarehouseId] = useState('')
  const [status, setStatus] = useState('Shortages')
  const [selectedId, setSelectedId] = useState('')
  const [sort, setSort] = useState('')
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
    ? [...new Map(state.positions.map(position => [position.warehouseId ?? position.warehouseName, position.warehouseName])).entries()]
      .map(([id, name]) => ({ value: id, label: name })).sort((a, b) => a.label.localeCompare(b.label))
    : [], [state])
  const filtered = state.status === 'ready' ? filterStockPositions(state.positions, search, warehouseId) : []
  const visible = filtered.filter(item => !status || (status === 'Shortages' ? isWarehouseLowStock(item) : item.status === status))
  if (sort === 'Updated') visible.sort((a, b) => Date.parse(b.updatedAtUtc) - Date.parse(a.updatedAtUtc))
  if (sort === 'Quantity') visible.sort((a, b) => a.physicalQuantity - b.physicalQuantity)
  const selected = visible.find(item => item.id === selectedId) ?? visible[0]
  const options = (labels: string[]) => labels.map(value => ({ value, label: value }))
  const lowCount = state.status === 'ready' ? state.positions.filter(isWarehouseLowStock).length : 0

  return <>

    {state.status === 'loading' && <Panel title="Warehouse stock positions"><p role="status">Loading stock positions…</p></Panel>}
    {state.status === 'unavailable' && <Panel title="Stock visibility is not connected"><p role="alert">{state.message}</p><button type="button" onClick={onBack}>Return to Purchasing dashboard</button></Panel>}
    {state.status === 'unauthorized' && <Panel title="Warehouse stock access unavailable"><p role="alert">{state.message}</p>{state.code === 401
      ? <button type="button" onClick={onReauthenticate}>Sign out and sign in again</button>
      : <button type="button" onClick={onBack}>Return to Purchasing dashboard</button>}</Panel>}
    {state.status === 'error' && <Panel title="Warehouse stock unavailable"><p role="alert">{state.message}</p><button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Retry</button></Panel>}
    {state.status === 'ready' && <>
      <Metrics items={[
        { label: 'Low-stock alerts', value: lowCount, note: 'Low or out of stock' },
        { label: 'Out of stock', value: state.positions.filter(item => item.status === 'Out of Stock').length, note: 'No physical stock remaining' },
        { label: 'Stock positions', value: state.positions.length, note: 'Across all warehouses' },
      ]} />
      <div className="p-filter-bar">
        <SelectField label="Warehouse" value={warehouseId} options={warehouses} onChange={setWarehouseId} />
        <SelectField label="Status" value={status} options={options(['Shortages', 'Low Stock', 'Out of Stock', 'In Stock', 'Quarantined'])} onChange={setStatus} />
        <SelectField label="Sort" all="Product name" value={sort} options={options(['Updated', 'Quantity'])} onChange={setSort} />
        <button onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Refresh</button>
      </div>
      <div className="p01-columns p-two-column">
        <Panel title="Low-stock alerts" subtitle="Select a stock position to review its warehouse threshold.">
          <RecordList key={JSON.stringify([warehouseId, status, search, sort])} records={visible}
            empty={state.positions.length ? 'No positions match these filters.' : 'No warehouse stock recorded.'}
            render={item => <RecordButton selected={item.id === selected?.id} title={item.productName + ' · ' + item.sku}
              note={item.warehouseName + ' · ' + item.physicalQuantity + ' ' + item.unit} status={item.status} onClick={() => setSelectedId(item.id)} />} />
        </Panel>
        <Panel title="Selected stock details">
          {selected ? <>
            <DefinitionList items={[
              ['Product', selected.productName], ['SKU', selected.sku], ['Location', selected.warehouseName],
              ['Physical stock', selected.physicalQuantity + ' ' + selected.unit],
              ['Reorder level', selected.reorderLevel + ' ' + selected.unit],
              ['Updated', displayTimestamp(selected.updatedAtUtc)],
            ]} />
            <button onClick={() => navigate({ screen: 'P06', alertId: selected.sku })}>Compare quotations</button>
            {isWarehouseLowStock(selected) && (selected.productId && selected.warehouseId
              ? <button className="p01-primary" onClick={() => navigate({ screen: 'P04', productId: selected.productId!, warehouseId: selected.warehouseId! })}>Create purchase draft</button>
              : <p>Link the SKU and warehouse to active catalog records before preparing a draft.</p>)}
          </> : <p>Select a stock position to see details.</p>}
        </Panel>
      </div>
    </>}
  </>
}
