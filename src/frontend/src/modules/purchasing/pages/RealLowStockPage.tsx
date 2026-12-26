import { useEffect, useState } from 'react'
import { DefinitionList, Metrics, Panel, RecordButton, RecordList, SelectField } from '../components/WorkspaceUI'
import {
  filterStockPositions,
  isWarehouseLowStock,
  type RealStockPositionReader,
} from '../services/realStockPositionService'
import { StockDetails } from '../stock/StockDetails'
import { StockLoadMessage } from '../stock/StockLoadMessage'
import { useLowStockSharing } from '../stock/useLowStockSharing'
import { useStockPositions } from '../stock/useStockPositions'
import type {
  PurchasingRegularPurchase,
  PurchasingReplenishmentRequest,
  PurchasingRoute,
  PurchasingStockPosition,
} from '../types/domain'

type RealLowStockReader = RealStockPositionReader & {
  getReplenishmentRequests?: () => Promise<PurchasingReplenishmentRequest[]>
  updateReplenishmentStatus?: (
    id: string,
    status: 'In Progress' | 'Approved',
  ) => Promise<PurchasingReplenishmentRequest>
  getRegularPurchases?: () => Promise<PurchasingRegularPurchase[]>
  updateRegularPurchaseStatus?: (
    id: string,
    status: 'In Progress' | 'Approved',
  ) => Promise<PurchasingRegularPurchase>
}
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
  service: RealLowStockReader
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
  const [extraAttempt, setExtraAttempt] = useState(0)
  const [replenishments, setReplenishments] = useState<PurchasingReplenishmentRequest[]>([])
  const [rplStatusFilter, setRplStatusFilter] = useState('')
  const [selectedRplId, setSelectedRplId] = useState('')
  const [rplError, setRplError] = useState('')
  const [rplBusy, setRplBusy] = useState(false)
  const [regularSchedules, setRegularSchedules] = useState<PurchasingRegularPurchase[]>([])
  const [regDeliveryFilter, setRegDeliveryFilter] = useState('')
  const [selectedRegId, setSelectedRegId] = useState('')
  const [regError, setRegError] = useState('')
  const [regBusy, setRegBusy] = useState(false)

  useEffect(() => {
    let active = true
    if (!service.getReplenishmentRequests) return () => { active = false }
    service
      .getReplenishmentRequests()
      .then((rows) => {
        if (active) {
          setReplenishments(rows)
          setRplError('')
        }
      })
      .catch(() => {
        if (active) setRplError('Warehouse replenishment requests could not be loaded.')
      })
    return () => {
      active = false
    }
  }, [service, extraAttempt])

  useEffect(() => {
    let active = true
    if (!service.getRegularPurchases) return () => { active = false }
    service
      .getRegularPurchases()
      .then((rows) => {
        if (active) {
          setRegularSchedules(rows)
          setRegError('')
        }
      })
      .catch(() => {
        if (active) setRegError('Regular purchasing schedules could not be loaded.')
      })
    return () => {
      active = false
    }
  }, [service, extraAttempt])

  const handleUpdateReplenishmentStatus = async (
    id: string,
    nextStatus: 'In Progress' | 'Approved',
  ) => {
    if (!service.updateReplenishmentStatus || rplBusy) return
    setRplBusy(true)
    setRplError('')
    try {
      const updated = await service.updateReplenishmentStatus(id, nextStatus)
      setReplenishments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    } catch (err) {
      setRplError(
        err instanceof Error ? err.message : 'Could not update replenishment request status.',
      )
    } finally {
      setRplBusy(false)
    }
  }

  const handleUpdateRegularStatus = async (
    id: string,
    nextStatus: 'In Progress' | 'Approved',
  ) => {
    if (!service.updateRegularPurchaseStatus || regBusy) return
    setRegBusy(true)
    setRegError('')
    try {
      const updated = await service.updateRegularPurchaseStatus(id, nextStatus)
      setRegularSchedules((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
    } catch (err) {
      setRegError(
        err instanceof Error ? err.message : 'Could not update regular purchasing status.',
      )
    } finally {
      setRegBusy(false)
    }
  }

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
  const rplQuery = search.trim().toLowerCase()
  const visibleReplenishments = replenishments.filter(
    (row) =>
      (!rplStatusFilter || row.status === rplStatusFilter) &&
      (!rplQuery ||
        [
          row.replenishmentCode,
          row.itemsSummary,
          row.quantitiesSummary,
          row.warehouseName,
          row.purchasingOfficer,
          row.notes,
        ]
          .join(' ')
          .toLowerCase()
          .includes(rplQuery)),
  )
  const selectedRpl =
    visibleReplenishments.find((item) => item.id === selectedRplId) ?? visibleReplenishments[0]
  const pendingRplCount = replenishments.filter(
    (item) => item.status === 'Pending' || item.status === 'In Progress',
  ).length
  const matchedStockForRpl = selectedRpl
    ? positions.find(
        (pos) =>
          selectedRpl.itemsSummary.toLowerCase().includes(pos.productName.toLowerCase()) ||
          selectedRpl.itemsSummary.toLowerCase().includes(pos.sku.toLowerCase()),
      )
    : undefined
  const visibleRegularSchedules = regularSchedules.filter(
    (row) =>
      (!regDeliveryFilter || row.lastDeliveryStatus === regDeliveryFilter) &&
      (!rplQuery ||
        [
          row.scheduleCode,
          row.itemSku,
          row.itemName,
          row.warehouseName,
          row.purchasingStatus,
          row.lastDeliveryStatus,
          row.notes,
        ]
          .join(' ')
          .toLowerCase()
          .includes(rplQuery)),
  )
  const selectedReg =
    visibleRegularSchedules.find((item) => item.id === selectedRegId) ?? visibleRegularSchedules[0]
  const matchedStockForReg = selectedReg
    ? positions.find(
        (pos) =>
          pos.sku.toLowerCase() === selectedReg.itemSku.toLowerCase() ||
          pos.productName.toLowerCase() === selectedReg.itemName.toLowerCase(),
      )
    : undefined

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
      {service.getReplenishmentRequests && (
        <>
          <div className="p-filter-bar" style={{ marginTop: '20px' }}>
            <SelectField
              label="Replenishment status"
              value={rplStatusFilter}
              options={options(['Pending', 'In Progress', 'Approved', 'Received'])}
              onChange={setRplStatusFilter}
            />
            <button type="button" onClick={() => setExtraAttempt((value) => value + 1)}>
              Refresh replenishments
            </button>
          </div>
          {rplError && (
            <p role="alert" className="p-field-error">
              {rplError}
            </p>
          )}
          <div className="p01-columns p-two-column">
            <Panel
              title="Warehouse replenishment requests"
              subtitle={`Requisitions submitted by the Warehouse Manager (${pendingRplCount} pending).`}
            >
              <RecordList
                key={JSON.stringify([rplStatusFilter, search])}
                records={visibleReplenishments}
                empty={
                  replenishments.length
                    ? 'No replenishment requests match these filters.'
                    : 'No warehouse replenishment requests received yet.'
                }
                render={(item) => (
                  <RecordButton
                    selected={item.id === selectedRpl?.id}
                    title={`${item.replenishmentCode} · ${item.itemsSummary}`}
                    note={`${item.warehouseName} · ${item.quantitiesSummary} · ${item.dateLabel}`}
                    status={item.status}
                    onClick={() => setSelectedRplId(item.id)}
                  />
                )}
              />
            </Panel>
            <Panel title="Selected replenishment details">
              {selectedRpl ? (
                <>
                  <DefinitionList
                    items={[
                      ['Request code', selectedRpl.replenishmentCode],
                      ['Warehouse', `${selectedRpl.warehouseName} (${selectedRpl.warehouseCode})`],
                      ['Items requested', selectedRpl.itemsSummary],
                      ['Requested quantity', selectedRpl.quantitiesSummary],
                      ['Date submitted', selectedRpl.dateLabel],
                      ['Status', selectedRpl.status],
                      ['Purchasing officer', selectedRpl.purchasingOfficer || 'Unassigned'],
                      ['Warehouse notes', selectedRpl.notes || '—'],
                    ]}
                  />
                  <div
                    className="p-inline-actions"
                    style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}
                  >
                    {service.updateReplenishmentStatus && selectedRpl.status !== 'Received' && (
                      <>
                        {selectedRpl.status === 'Pending' && (
                          <button
                            type="button"
                            disabled={rplBusy}
                            onClick={() =>
                              void handleUpdateReplenishmentStatus(selectedRpl.id, 'In Progress')
                            }
                          >
                            Mark In Progress
                          </button>
                        )}
                        {selectedRpl.status !== 'Approved' && (
                          <button
                            type="button"
                            disabled={rplBusy}
                            onClick={() =>
                              void handleUpdateReplenishmentStatus(selectedRpl.id, 'Approved')
                            }
                          >
                            Approve Request
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      className="p01-primary"
                      onClick={() =>
                        navigate({
                          screen: 'P04',
                          alertId: selectedRpl.replenishmentCode,
                          ...(matchedStockForRpl?.productId
                            ? { productId: matchedStockForRpl.productId }
                            : {}),
                          ...(matchedStockForRpl?.warehouseId
                            ? { warehouseId: matchedStockForRpl.warehouseId }
                            : {}),
                        })
                      }
                    >
                      Create purchase draft
                    </button>
                  </div>
                </>
              ) : (
                <p>Select a replenishment request to review its details.</p>
              )}
            </Panel>
          </div>
        </>
      )}
      {service.getRegularPurchases && (
        <>
          <div className="p-filter-bar" style={{ marginTop: '20px' }}>
            <SelectField
              label="Previous delivery"
              value={regDeliveryFilter}
              options={options([
                'Arrived',
                'Pending Delivery',
                'Not Arrived',
                'Delayed',
                'Scheduled',
              ])}
              onChange={setRegDeliveryFilter}
            />
            <button type="button" onClick={() => setExtraAttempt((value) => value + 1)}>
              Refresh regular schedules
            </button>
          </div>
          {regError && (
            <p role="alert" className="p-field-error">
              {regError}
            </p>
          )}
          <div className="p01-columns p-two-column">
            <Panel
              title="Regular purchasing schedules"
              subtitle="Recurring warehouse orders managed by the Warehouse Manager."
            >
              <RecordList
                key={JSON.stringify([regDeliveryFilter, search])}
                records={visibleRegularSchedules}
                empty={
                  regularSchedules.length
                    ? 'No regular schedules match these filters.'
                    : 'No regular purchasing schedules configured yet.'
                }
                render={(item) => (
                  <RecordButton
                    selected={item.id === selectedReg?.id}
                    title={`${item.itemSku} · ${item.itemName}`}
                    note={`${item.quantity} ${item.unit} · Every ${item.frequencyDays} days · Prev: ${item.lastDeliveryStatus}`}
                    status={item.purchasingStatus}
                    onClick={() => setSelectedRegId(item.id)}
                  />
                )}
              />
            </Panel>
            <Panel title="Selected regular schedule details">
              {selectedReg ? (
                <>
                  <DefinitionList
                    items={[
                      ['Schedule code', selectedReg.scheduleCode],
                      ['Warehouse', `${selectedReg.warehouseName} (${selectedReg.warehouseCode})`],
                      ['Item ID / SKU', selectedReg.itemSku],
                      ['Item name', selectedReg.itemName],
                      ['Regular quantity', `${selectedReg.quantity} ${selectedReg.unit}`],
                      [
                        'Delivery cycle',
                        `Every ${selectedReg.frequencyDays} ${selectedReg.frequencyDays === 1 ? 'day' : 'days'}`,
                      ],
                      [
                        'Previous delivery',
                        `${selectedReg.lastDeliveryStatus}${selectedReg.lastDeliveryDate ? ` (${selectedReg.lastDeliveryDate})` : ''}`,
                      ],
                      ['Purchasing status', selectedReg.purchasingStatus],
                      ['Purchasing officer', selectedReg.purchasingOfficer || 'Unassigned'],
                      ['Notes', selectedReg.notes || '—'],
                    ]}
                  />
                  <div
                    className="p-inline-actions"
                    style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}
                  >
                    {service.updateRegularPurchaseStatus && (
                      <>
                        {selectedReg.purchasingStatus === 'Sent to Purchasing' && (
                          <button
                            type="button"
                            disabled={regBusy}
                            onClick={() =>
                              void handleUpdateRegularStatus(selectedReg.id, 'In Progress')
                            }
                          >
                            Mark In Progress
                          </button>
                        )}
                        {selectedReg.purchasingStatus !== 'Approved' && (
                          <button
                            type="button"
                            disabled={regBusy}
                            onClick={() =>
                              void handleUpdateRegularStatus(selectedReg.id, 'Approved')
                            }
                          >
                            Approve Schedule
                          </button>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      className="p01-primary"
                      onClick={() =>
                        navigate({
                          screen: 'P04',
                          alertId: `${selectedReg.scheduleCode} (${selectedReg.itemSku})`,
                          ...(matchedStockForReg?.productId
                            ? { productId: matchedStockForReg.productId }
                            : {}),
                          ...(matchedStockForReg?.warehouseId
                            ? { warehouseId: matchedStockForReg.warehouseId }
                            : {}),
                        })
                      }
                    >
                      Create purchase draft
                    </button>
                  </div>
                </>
              ) : (
                <p>Select a regular purchasing schedule to review its details.</p>
              )}
            </Panel>
          </div>
        </>
      )}
    </>
  )
}
