import { useState } from 'react'
import { showBranchPopup } from '../components/branchPopupEvents'
import { RequestLines } from '../components/requests/RequestLines'
import { RequestTable } from '../components/requests/RequestTable'
import { PageFrame, Panel } from '../components/ui/BranchUI'
import { useBranchDemo } from '../data/branchDemoStore'
import { inventoryProducts } from '../data/portalData'
import { emptyRequestLine, warehouseRequestError } from '../services/branchRules'
import type { StockLine, StockRequest } from '../types/branchTypes'

const sampleLines: StockLine[] = [
  { sku: 'SKU-001', name: 'Milk', quantity: 24 },
  { sku: 'SKU-003', name: 'Sugar', quantity: 30 },
]

/** Requests are numbered REQ-0219, REQ-0220, ... after the highest existing number. */
function nextRequestId(requests: StockRequest[]) {
  const numbers = requests.map((request) => Number(request.id.split('-')[1]) || 0)
  return `REQ-${String(Math.max(218, ...numbers) + 1).padStart(4, '0')}`
}

export function RequestsPage() {
  const { requests, setRequests } = useBranchDemo()
  const [lines, setLines] = useState(sampleLines)
  const [error, setError] = useState('')
  const pending = requests.filter((request) => request.status === 'Pending').length
  const send = () => {
    const problem = warehouseRequestError(lines)
    setError(problem)
    if (problem) return
    const request: StockRequest = {
      id: nextRequestId(requests),
      destination: 'Warehouse',
      date: new Date().toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }),
      items: lines,
      status: 'Pending',
      actor: 'Sandeepa Dilmina',
    }
    setRequests((current) => [request, ...current])
    showBranchPopup({ kind: 'request', id: request.id, items: request.items })
    setLines([emptyRequestLine])
  }
  return (
    <PageFrame
      title="Requests"
      subtitle="Request stock from the warehouse and track your branch's requests."
      tag={`${String(pending).padStart(2, '0')} Pending requests · Sample data`}
    >
      <Panel
        title="New stock request"
        subtitle="Enter the items your branch needs. All quantities are in units."
        action={<span className="bp-pill">▣ To: Warehouse</span>}
      >
        <RequestLines lines={lines} setLines={setLines} products={inventoryProducts} />
        <div className="bp-request-submit">
          <p>
            <strong>Requested by Sandeepa Dilmina · Moratuwa Branch</strong>
            <br />
            <small>The warehouse will review your request before arranging stock.</small>
          </p>
          <button className="bp-primary" type="button" onClick={send}>
            ↗ Send request
          </button>
        </div>
        {error && (
          <p className="bp-feedback" role="status">
            {error}
          </p>
        )}
      </Panel>
      <Panel title="Sent requests" subtitle="Illustrative request history for Moratuwa Branch">
        <RequestTable requests={requests} />
      </Panel>
    </PageFrame>
  )
}
