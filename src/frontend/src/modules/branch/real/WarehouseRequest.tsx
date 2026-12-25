import { useState } from 'react'
import type { Workspace } from './branchApi'
import type { StockLine } from '../data/portalData'
import { RequestLines } from '../pages/RequestsPage'
import { ManagerDialog } from './ManagerDialog'
import { Panel } from '../pages/Shared'
export function WarehouseRequest({
  data,
  save,
}: {
  data: Workspace
  save: (p: string, m: string, b: unknown) => Promise<boolean>
}) {
  const [lines, setLines] = useState<StockLine[]>([{ sku: '', name: '', quantity: 1 }]),
    [destination, setDestination] = useState('')
  const [receipt, setReceipt] = useState<{ destination: string; lines: StockLine[] } | null>(null)
  return (
    <Panel title="New warehouse stock request" subtitle={data.member.name}>
      <form
        className="bm-warehouse-form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (
            await save('warehouse-requests', 'POST', {
              destinationId: destination,
              lines: lines.map((x) => ({
                skuId: data.catalog.find((p) => p.sku === x.sku)?.id,
                quantity: x.quantity,
              })),
            })
          ) {
            setReceipt({
              destination: data.warehouses.find((w) => w.id === destination)?.name ?? 'Warehouse',
              lines,
            })
            setLines([{ sku: '', name: '', quantity: 1 }])
          }
        }}
      >
        <label>
          Destination warehouse
          <select required value={destination} onChange={(e) => setDestination(e.target.value)}>
            <option value="">Select warehouse</option>
            {data.warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </label>
        <RequestLines
          lines={lines}
          setLines={setLines}
          products={data.catalog.filter((p) => p.status === 'Active')}
        />
        <div className="bp-request-submit">
          <p>
            <strong>
              {data.member.fullName ?? 'Branch manager'} · {data.member.name}
            </strong>
          </p>
          <button
            className="bp-primary"
            disabled={!destination || !lines.length || lines.some((x) => !x.sku || x.quantity < 1)}
          >
            Send request
          </button>
        </div>
      </form>
      {receipt && (
        <ManagerDialog title="Stock request sent" onClose={() => setReceipt(null)}>
          <p>{receipt.destination}</p>
          {receipt.lines.map((line, i) => (
            <div className="bp-detail" key={i}>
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
