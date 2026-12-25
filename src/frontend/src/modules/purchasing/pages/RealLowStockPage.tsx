import { useCallback, useEffect, useMemo, useState } from 'react'
import { saveThenRefresh } from '../utils/saveThenRefresh'
import type {
  LowStockOpportunity,
  LowStockSupplierChoice,
  PurchasingRoute,
  PurchasingStockPosition,
} from '../types/domain'
import {
  DefinitionList,
  Metrics,
  Panel,
  RecordButton,
  RecordList,
  SelectField,
} from '../components/WorkspaceUI'
import { PurchasingApiError } from '../services/realPurchasingService'
import {
  classifyStockPositionFailure,
  filterStockPositions,
  isWarehouseLowStock,
  type RealStockPositionReader,
  type StockPositionLoadFailure,
} from '../services/realStockPositionService'

type LoadState =
  | { status: 'loading' }
  | { status: 'unavailable'; message: string }
  | StockPositionLoadFailure
  | { status: 'ready'; positions: PurchasingStockPosition[] }

const unavailableMessage =
  'Warehouse stock levels are unavailable to Purchasing. Contact your warehouse manager for current quantities.'

function displayTimestamp(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

const listNotRefreshed = ' The list could not refresh. Reload the page to see the change.'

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
  const [state, setState] = useState<LoadState>(() =>
    service.getStockPositions
      ? { status: 'loading' }
      : { status: 'unavailable', message: unavailableMessage },
  )
  const [warehouseId, setWarehouseId] = useState('')
  const [status, setStatus] = useState('Shortages')
  const [selectedId, setSelectedId] = useState('')
  const [sort, setSort] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [opportunities, setOpportunities] = useState<LowStockOpportunity[]>([])
  const [supplierChoices, setSupplierChoices] = useState<{
    productId: string
    suppliers: LowStockSupplierChoice[]
  } | null>(null)
  const [requiredQuantity, setRequiredQuantity] = useState('')
  const [supplierId, setSupplierId] = useState('')
  const [opportunityBusy, setOpportunityBusy] = useState(false)
  const [opportunityNotice, setOpportunityNotice] = useState('')

  useEffect(() => {
    let active = true
    if (!service.getStockPositions)
      return () => {
        active = false
      }
    service
      .getStockPositions()
      .then((positions) => {
        // Another request on this page may already have found that the session expired.
        if (active)
          setState((current) =>
            current.status === 'unauthorized' ? current : { status: 'ready', positions },
          )
      })
      .catch((error: unknown) => {
        if (active) setState(classifyStockPositionFailure(error))
      })
    return () => {
      active = false
    }
  }, [service, attempt])

  const warehouses = useMemo(
    () =>
      state.status === 'ready'
        ? [
            ...new Map(
              state.positions.map((position) => [
                position.warehouseId ?? position.warehouseName,
                position.warehouseName,
              ]),
            ).entries(),
          ]
            .map(([id, name]) => ({ value: id, label: name }))
            .sort((a, b) => a.label.localeCompare(b.label))
        : [],
    [state],
  )
  const filtered =
    state.status === 'ready' ? filterStockPositions(state.positions, search, warehouseId) : []
  const visible = filtered.filter(
    (item) =>
      !status || (status === 'Shortages' ? isWarehouseLowStock(item) : item.status === status),
  )
  if (sort === 'Updated')
    visible.sort((a, b) => Date.parse(b.updatedAtUtc) - Date.parse(a.updatedAtUtc))
  if (sort === 'Quantity') visible.sort((a, b) => a.physicalQuantity - b.physicalQuantity)
  const selected = visible.find((item) => item.id === selectedId) ?? visible[0]
  const options = (labels: string[]) => labels.map((value) => ({ value, label: value }))
  const lowCount = state.status === 'ready' ? state.positions.filter(isWarehouseLowStock).length : 0
  const shortageProductId = selected && isWarehouseLowStock(selected) ? selected.productId : null
  // Use the loaded suppliers only while their product is still selected.
  const eligibleSuppliers =
    supplierChoices && supplierChoices.productId === shortageProductId
      ? supplierChoices.suppliers
      : []

  const showFailure = useCallback((error: unknown, notice: string) => {
    // An expired session needs a new sign-in, so show the same panel as the stock list.
    if (error instanceof PurchasingApiError && error.status === 401)
      setState(classifyStockPositionFailure(error))
    else setOpportunityNotice(notice)
  }, [])

  useEffect(() => {
    let active = true
    if (!service.getLowStockOpportunities)
      return () => {
        active = false
      }
    service
      .getLowStockOpportunities()
      .then((rows) => {
        if (active) setOpportunities(rows)
      })
      .catch((error: unknown) => {
        if (active)
          showFailure(
            error,
            'Shared requirements could not be loaded. Refresh the page to try again.',
          )
      })
    return () => {
      active = false
    }
  }, [service, showFailure])
  useEffect(() => {
    let active = true
    if (!shortageProductId || !service.getEligibleLowStockSuppliers)
      return () => {
        active = false
      }
    service
      .getEligibleLowStockSuppliers(shortageProductId)
      .then((suppliers) => {
        if (!active) return
        setSupplierChoices({ productId: shortageProductId, suppliers })
        setSupplierId(suppliers[0]?.supplierId ?? '')
      })
      .catch((error: unknown) => {
        if (active) showFailure(error, 'Eligible Suppliers could not be loaded for this SKU.')
      })
    return () => {
      active = false
    }
  }, [service, shortageProductId, showFailure])
  const activeOpportunity = selected?.productId
    ? opportunities.find(
        (item) => item.productSkuId === selected.productId && item.status === 'Active',
      )
    : undefined
  const refreshOpportunities = async () => {
    if (service.getLowStockOpportunities) setOpportunities(await service.getLowStockOpportunities())
  }
  const shareOpportunity = async () => {
    const quantity = Number(requiredQuantity)
    const shareWithSupplier = service.shareLowStockOpportunity
    if (
      !selected?.productId ||
      !supplierId ||
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      !shareWithSupplier
    ) {
      setOpportunityNotice(
        'Choose an eligible Supplier and enter the quantity you intend to share.',
      )
      return
    }
    setOpportunityBusy(true)
    try {
      const request = { productSkuId: selected.productId, supplierId, requiredQuantity: quantity }
      const { refreshFailed } = await saveThenRefresh(
        () => shareWithSupplier(request),
        refreshOpportunities,
      )
      setRequiredQuantity('')
      setOpportunityNotice(
        'The selected requirement is now visible to the chosen Supplier only.' +
          (refreshFailed ? listNotRefreshed : ''),
      )
    } catch (error) {
      showFailure(
        error,
        error instanceof Error
          ? error.message
          : 'The requirement could not be shared. Refresh the page and try again.',
      )
      // The first error is already on the screen, so a second one from the refresh is not shown.
      await refreshOpportunities().catch(() => undefined)
    } finally {
      setOpportunityBusy(false)
    }
  }
  const withdrawOpportunity = async (opportunity: LowStockOpportunity) => {
    const withdraw = service.withdrawLowStockOpportunity
    if (!withdraw) return
    setOpportunityBusy(true)
    try {
      const { refreshFailed } = await saveThenRefresh(
        () => withdraw(opportunity.id),
        refreshOpportunities,
      )
      setOpportunityNotice(
        'The requirement was withdrawn and is no longer available in the Supplier workspace.' +
          (refreshFailed ? listNotRefreshed : ''),
      )
    } catch (error) {
      showFailure(
        error,
        error instanceof Error
          ? error.message
          : 'The requirement could not be withdrawn. Refresh the page and try again.',
      )
    } finally {
      setOpportunityBusy(false)
    }
  }

  return (
    <>
      {state.status === 'loading' && (
        <Panel title="Warehouse stock positions">
          <p role="status">Loading stock positions…</p>
        </Panel>
      )}
      {state.status === 'unavailable' && (
        <Panel title="Stock visibility is not connected">
          <p role="alert">{state.message}</p>
          <button type="button" onClick={onBack}>
            Return to Purchasing dashboard
          </button>
        </Panel>
      )}
      {state.status === 'unauthorized' && (
        <Panel title="Warehouse stock access unavailable">
          <p role="alert">{state.message}</p>
          {state.code === 401 ? (
            <button type="button" onClick={onReauthenticate}>
              Sign out and sign in again
            </button>
          ) : (
            <button type="button" onClick={onBack}>
              Return to Purchasing dashboard
            </button>
          )}
        </Panel>
      )}
      {state.status === 'error' && (
        <Panel title="Warehouse stock unavailable">
          <p role="alert">{state.message}</p>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((value) => value + 1)
            }}
          >
            Retry
          </button>
        </Panel>
      )}
      {state.status === 'ready' && (
        <>
          <Metrics
            items={[
              { label: 'Low-stock alerts', value: lowCount, note: 'Low or out of stock' },
              {
                label: 'Out of stock',
                value: state.positions.filter((item) => item.status === 'Out of Stock').length,
                note: 'No physical stock remaining',
              },
              {
                label: 'Stock positions',
                value: state.positions.length,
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
              options={options([
                'Shortages',
                'Low Stock',
                'Out of Stock',
                'In Stock',
                'Quarantined',
              ])}
              onChange={setStatus}
            />
            <SelectField
              label="Sort"
              all="Product name"
              value={sort}
              options={options(['Updated', 'Quantity'])}
              onChange={setSort}
            />
            <button
              onClick={() => {
                setState({ status: 'loading' })
                setAttempt((value) => value + 1)
              }}
            >
              Refresh
            </button>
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
                  state.positions.length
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
            <Panel title="Selected stock details">
              {selected ? (
                <>
                  <DefinitionList
                    items={[
                      ['Product', selected.productName],
                      ['SKU', selected.sku],
                      ['Location', selected.warehouseName],
                      ['Physical stock', selected.physicalQuantity + ' ' + selected.unit],
                      ['Reorder level', selected.reorderLevel + ' ' + selected.unit],
                      ['Updated', displayTimestamp(selected.updatedAtUtc)],
                    ]}
                  />
                  <button onClick={() => navigate({ screen: 'P06', alertId: selected.sku })}>
                    Compare quotations
                  </button>
                  {activeOpportunity ? (
                    <div className="p-low-stock-share">
                      <strong>Shared requirement · {activeOpportunity.reference}</strong>
                      <p>
                        Visible to {activeOpportunity.supplierName}:{' '}
                        {activeOpportunity.requiredQuantity} {selected.unit}.
                      </p>
                      <button
                        type="button"
                        disabled={opportunityBusy}
                        onClick={() => void withdrawOpportunity(activeOpportunity)}
                      >
                        Withdraw requirement
                      </button>
                    </div>
                  ) : isWarehouseLowStock(selected) && selected.productId ? (
                    <div className="p-low-stock-share">
                      <strong>Share with one Supplier</strong>
                      <p>
                        Only this SKU and the quantity you enter will be shared. Warehouse stock
                        levels and other Suppliers remain private.
                      </p>
                      {eligibleSuppliers.length ? (
                        <>
                          <label>
                            Supplier
                            <select
                              value={supplierId}
                              onChange={(event) => setSupplierId(event.target.value)}
                            >
                              {eligibleSuppliers.map((supplier) => (
                                <option key={supplier.supplierId} value={supplier.supplierId}>
                                  {supplier.supplierName}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label>
                            Required quantity ({selected.unit})
                            <input
                              aria-label="Buyer-confirmed required quantity"
                              inputMode="numeric"
                              type="number"
                              min="1"
                              step="1"
                              value={requiredQuantity}
                              onChange={(event) => setRequiredQuantity(event.target.value)}
                            />
                          </label>
                          <button
                            type="button"
                            className="p01-primary"
                            disabled={opportunityBusy}
                            onClick={() => void shareOpportunity()}
                          >
                            Share requirement
                          </button>
                        </>
                      ) : (
                        <p>
                          No eligible Supplier currently has an active offer for this exact SKU.
                        </p>
                      )}
                    </div>
                  ) : null}
                  {opportunityNotice && (
                    <p role="status" className="p-low-stock-notice">
                      {opportunityNotice}
                    </p>
                  )}
                  {isWarehouseLowStock(selected) &&
                    (selected.productId && selected.warehouseId ? (
                      <button
                        className="p01-primary"
                        onClick={() =>
                          navigate({
                            screen: 'P04',
                            productId: selected.productId!,
                            warehouseId: selected.warehouseId!,
                          })
                        }
                      >
                        Create purchase draft
                      </button>
                    ) : (
                      <p>
                        Link the SKU and warehouse to active catalog records before preparing a
                        draft.
                      </p>
                    ))}
                </>
              ) : (
                <p>Select a stock position to see details.</p>
              )}
            </Panel>
          </div>
        </>
      )}
    </>
  )
}
