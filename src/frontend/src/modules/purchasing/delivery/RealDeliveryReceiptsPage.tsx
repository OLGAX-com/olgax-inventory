import { useEffect, useState } from 'react'
import type { PurchasingWarehouseReceipt } from '../types/domain'
import { Panel } from '../components/WorkspaceUI'
import { classifyReceiptLoadFailure } from './receiptErrors'

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'unauthorized'; code: 401 | 403; message: string }
  | { status: 'ready'; records: PurchasingWarehouseReceipt[] }

export function RealDeliveryReceiptsPage({
  getReceipts,
  search,
  onReauthenticate,
  onBack,
}: {
  getReceipts?: () => Promise<PurchasingWarehouseReceipt[]>
  search: string
  onReauthenticate: () => void
  onBack: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    Promise.resolve()
      .then(() => {
        if (!getReceipts) throw new Error('Warehouse receipt API is unavailable.')
        return getReceipts()
      })
      .then((records) => {
        if (active) setState({ status: 'ready', records })
      })
      .catch((error: unknown) => {
        if (active) setState(classifyReceiptLoadFailure(error))
      })
    return () => {
      active = false
    }
  }, [getReceipts, attempt])

  const records = state.status === 'ready' ? state.records : []
  const visible = records.filter((record) =>
    `${record.purchaseOrderReference} ${record.receiptCode} ${record.supplierNameRecorded} ${record.receivedBy} ${record.status} ${record.lines.map((line) => `${line.sku} ${line.productName}`).join(' ')}`
      .toLocaleLowerCase()
      .includes(search.trim().toLocaleLowerCase()),
  )
  const quantity = visible.reduce(
    (sum, receipt) =>
      sum + receipt.lines.reduce((lineSum, line) => lineSum + line.receivedQuantity, 0),
    0,
  )

  return (
    <section className="p11-real-receipts">
      <p className="p11-readonly">REAL MODE · WAREHOUSE RECEIPT RECORDS · READ ONLY</p>
      <div className="p11-policy">
        <strong>Warehouse receipts are reported by the Warehouse service.</strong>
        <p>
          These records show only receipt details linked to Purchase Orders created by your account.
          A receipt is not a supplier shipment update or invoice.
        </p>
      </div>
      {state.status === 'loading' && (
        <Panel title="Warehouse receipts">
          <p role="status">Loading receipt records…</p>
        </Panel>
      )}
      {state.status === 'error' && (
        <Panel title="Warehouse receipts unavailable">
          <p role="alert">
            Could not load receipt records from the Purchasing API. No demo records were
            substituted.
          </p>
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
      {state.status === 'unauthorized' && (
        <Panel title="Warehouse receipts access unavailable">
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
      {state.status === 'ready' && (
        <>
          <div className="p11-metrics" aria-label="Receipt summary">
            <article className="p11-metric p11-tone-0">
              <h2>Linked receipts</h2>
              <strong>{visible.length}</strong>
              <p>Warehouse records for your orders</p>
            </article>
            <article className="p11-metric p11-tone-1">
              <h2>Recorded received quantity</h2>
              <strong>{quantity}</strong>
              <p>Sum of listed receipt line quantities</p>
            </article>
          </div>
          <Panel
            title="Warehouse receipt history"
            subtitle="Receipt details are read from Warehouse records and cannot be edited here."
          >
            {visible.length === 0 ? (
              <p className="p01-empty" role="status">
                {records.length
                  ? 'No receipt records match your search.'
                  : 'No Warehouse receipts are linked to your Purchase Orders yet.'}
              </p>
            ) : (
              <div className="p-table-wrap">
                <table className="p-table p11-table">
                  <caption className="p01-sr-only">
                    Warehouse receipt records linked to your Purchase Orders
                  </caption>
                  <thead>
                    <tr>
                      <th>Purchase Order</th>
                      <th>Receipt</th>
                      <th>Recorded by</th>
                      <th>Received (UTC)</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((receipt) => (
                      <tr key={receipt.id}>
                        <th scope="row">
                          {receipt.purchaseOrderReference}
                          <small>Supplier recorded: {receipt.supplierNameRecorded}</small>
                        </th>
                        <td>
                          <strong>{receipt.receiptCode}</strong>
                          <ul>
                            {receipt.lines.map((line, index) => (
                              <li key={`${line.sku}-${index}`}>
                                {line.productName} ({line.sku}): {line.receivedQuantity} received of{' '}
                                {line.orderedQuantity} recorded ordered
                              </li>
                            ))}
                          </ul>
                        </td>
                        <td>{receipt.receivedBy}</td>
                        <td>
                          {new Date(receipt.receivedAtUtc).toLocaleString(undefined, {
                            timeZone: 'UTC',
                          })}{' '}
                          UTC
                        </td>
                        <td>{receipt.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        </>
      )}
    </section>
  )
}
