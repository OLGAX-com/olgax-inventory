import { useState } from 'react'
import { Metrics, Panel, RecordButton, RecordList, SelectField } from '../components/WorkspaceUI'
import {
  filterStockPositions,
  isWarehouseLowStock,
  type RealStockPositionReader,
} from '../services/realStockPositionService'
import { StockDetails } from '../stock/StockDetails'
import { StockLoadMessage } from '../stock/StockLoadMessage'
import { useLowStockSharing } from '../stock/useLowStockSharing'
import { useStockPositions } from '../stock/useStockPositions'
import type { PurchasingRoute, PurchasingStockPosition } from '../types/domain'
import {
  SHORTAGES,
  STOCK_SORT_OPTIONS,
  STOCK_STATUS_OPTIONS,
  visibleStockPositions,
} from '../utils/lowStock'

const options = (labels: string[]) => labels.map((value) => ({ value, label: value }))

/** Each warehouse once, by name. */
function warehouseChoices(positions: PurchasingStockPosition[]) {
  const names = new Map(
    positions.map((item) => [item.warehouseId ?? item.warehouseName, item.warehouseName]),
  )
  return Array.from(names, ([value, label]) => ({ value, label })).sort((a, b) =>
    a.label.localeCompare(b.label),
  )
}

export function RealLowStockPage({
  service,
  search,
  navigate,
  onReauthenticate,
  onBack,
}: {
  service: RealStockPositionReader
  navigate: (route: PurchasingRoute) => void
  search: string
  onReauthenticate: () => void
  onBack: () => void
}) {
  const { state, reload, showExpiredSession } = useStockPositions(service)
  const [warehouseId, setWarehouseId] = useState('')
  const [status, setStatus] = useState(SHORTAGES)
  const [selectedId, setSelectedId] = useState('')
  const [sort, setSort] = useState('')

  const positions = state.status === 'ready' ? state.positions : []
  const visible = visibleStockPositions(
    filterStockPositions(positions, search, warehouseId),
    status,
    sort,
  )
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0]
  const shortageProductId = selected && isWarehouseLowStock(selected) ? selected.productId : null
  const sharing = useLowStockSharing(service, shortageProductId, showExpiredSession)
  const warehouses = warehouseChoices(positions)
  const lowCount = positions.filter(isWarehouseLowStock).length

  if (state.status !== 'ready')
    return (
      <StockLoadMessage
        state={state}
        onRetry={reload}
        onReauthenticate={onReauthenticate}
        onBack={onBack}
      />
    )
  return (
    <>
      <Metrics
        items={[
          { label: 'Low-stock alerts', value: lowCount, note: 'Low or out of stock' },
          {
            label: 'Out of stock',
            value: positions.filter((item) => item.status === 'Out of Stock').length,
            note: 'No physical stock remaining',
          },
          {
            label: 'Stock positions',
            value: positions.length,
            note: 'Across all warehouses',
          },
        ]}
      />
      <div className="p-filter-bar">
        <SelectField
          label="Warehouse"
          value={warehouseId}
          options={warehouses}
          onChange={setWarehouseId}
        />
        <SelectField
          label="Status"
          value={status}
          options={options(STOCK_STATUS_OPTIONS)}
          onChange={setStatus}
        />
        <SelectField
          label="Sort"
          all="Product name"
          value={sort}
          options={options(STOCK_SORT_OPTIONS)}
          onChange={setSort}
        />
        <button onClick={reload}>Refresh</button>
      </div>
      <div className="p01-columns p-two-column">
        <Panel
          title="Low-stock alerts"
          subtitle="Select a stock position to review its warehouse threshold."
        >
          <RecordList
            key={JSON.stringify([warehouseId, status, search, sort])}
            records={visible}
            empty={
              positions.length
                ? 'No positions match these filters.'
                : 'No warehouse stock recorded.'
            }
            render={(item) => (
              <RecordButton
                selected={item.id === selected?.id}
                title={item.productName + ' · ' + item.sku}
                note={item.warehouseName + ' · ' + item.physicalQuantity + ' ' + item.unit}
                status={item.status}
                onClick={() => setSelectedId(item.id)}
              />
            )}
          />
        </Panel>
        <StockDetails selected={selected} sharing={sharing} navigate={navigate} />
      </div>
    </>
  )
}
