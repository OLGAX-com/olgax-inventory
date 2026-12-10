import { useState } from 'react'
import type { Workspace } from './branchApi'
import type { StockLine } from '../data/portalData'
import { RequestLines } from '../pages/RequestsPage'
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
  return (
    <Panel title="New warehouse stock request" subtitle={data.member.name}>
      <form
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
          )
            setLines([{ sku: '', name: '', quantity: 1 }])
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
        <button disabled={!lines.length || lines.some((x) => !x.sku || x.quantity < 1)}>
          Send request
        </button>
      </form>
    </Panel>
  )
}
