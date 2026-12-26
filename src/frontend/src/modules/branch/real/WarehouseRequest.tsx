import { useState, type FormEvent } from 'react'
import { RequestLines } from '../components/requests/RequestLines'
import { Panel } from '../components/ui/BranchUI'
import { emptyRequestLine, warehouseRequestError } from '../services/branchRules'
import { activeProducts, productBySku } from '../services/branchViews'
import type { StockLine } from '../types/branchTypes'
import type { SaveBranchRecord, Workspace } from './branchApi'
import { ManagerDialog } from './ManagerDialog'

export function WarehouseRequest({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const [lines, setLines] = useState<StockLine[]>([emptyRequestLine])
  const [destination, setDestination] = useState('')
  const [error, setError] = useState('')
  const [receipt, setReceipt] = useState<{ warehouse: string; lines: StockLine[] } | null>(null)
  const hasWarehouseCatalog = Array.isArray(data.warehouseCatalog)
  const warehouseProducts = hasWarehouseCatalog
    ? (data.warehouseCatalog ?? []).filter(
        (item) => item.warehouseId === destination && item.status === 'Active',
      )
    : activeProducts(data)
  const isIncomplete =
    !destination || !lines.length || lines.some((line) => !line.sku || line.quantity < 1)

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = warehouseRequestError(lines)
    setError(problem)
    if (problem) return
    const saved = await save('warehouse-requests', 'POST', {
      destinationId: destination,
      lines: lines.map((line) => {
        const whMatch = (data.warehouseCatalog ?? []).find(
          (p) => p.warehouseId === destination && p.sku === line.sku,
        )
        return {
          skuId: whMatch?.skuId ?? productBySku(data, line.sku)?.id ?? null,
          sku: line.sku,
          quantity: line.quantity,
        }
      }),
    })
    if (!saved) return
    const warehouse = data.warehouses.find((item) => item.id === destination)
    setReceipt({ warehouse: warehouse?.name ?? 'Warehouse', lines })
    setLines([emptyRequestLine])
  }

  return (
    <Panel title="New warehouse stock request" subtitle={data.member.name}>
      <form className="bm-warehouse-form" onSubmit={(event) => void send(event)}>
        <label>
          Destination warehouse
          <select
            required
            value={destination}
            onChange={(event) => {
              setDestination(event.target.value)
              setLines([emptyRequestLine])
            }}
          >
            <option value="">Select warehouse</option>
            {data.warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
        </label>
        <RequestLines
          lines={lines}
          setLines={setLines}
          products={warehouseProducts.map((p) => ({ sku: p.sku, name: p.name }))}
        />
        {hasWarehouseCatalog && destination && warehouseProducts.length === 0 && (
          <p className="bp-feedback" role="status">
            No stocked warehouse SKU products found in the selected warehouse yet.
          </p>
        )}
        {error && (
          <p className="bp-feedback" role="alert">
            {error}
          </p>
        )}
        <div className="bp-request-submit">
          <p>
            <strong>
              {data.member.fullName ?? 'Branch manager'} · {data.member.name}
            </strong>
          </p>
          <button className="bp-primary" disabled={isIncomplete}>
            Send request
          </button>
        </div>
      </form>
      {receipt && (
        <ManagerDialog title="Stock request sent" onClose={() => setReceipt(null)}>
          <p>{receipt.warehouse}</p>
          {receipt.lines.map((line) => (
            <div className="bp-detail" key={line.sku}>
              <span>
                {line.name} · {line.sku}
              </span>
              <strong>{line.quantity} units</strong>
            </div>
          ))}
        </ManagerDialog>
      )}
    </Panel>
  )
}
