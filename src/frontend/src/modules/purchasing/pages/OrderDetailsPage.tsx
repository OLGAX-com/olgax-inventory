import { useCallback, useEffect, useState } from 'react'
import type { PageProps } from './pageTypes'
import type { PurchaseOrderRevision } from '../types/domain'
import {
  Metrics,
  Panel,
  DefinitionList,
  Badge,
  Information,
  RestrictedActions,
  ActionBar,
} from '../components/WorkspaceUI'
import { orderStatuses } from '../types/types'
import { dateLabel, findProduct, supplierName } from '../utils/workspace'
import { demoDeliveries } from '../delivery/service'
import '../delivery/delivery.css'
import { formatLkr } from '../utils/dashboard'

export function OrderDetailsPage({
  data,
  route,
  navigate,
  notify,
  service,
  mode = 'real',
}: PageProps & { mode?: 'demo' | 'real' }) {
  const order =
    data.orders.find((item) => item.id === route.orderId) ??
    (!route.orderId ? data.orders[0] : undefined)
  const [revisionHistoryResult, setRevisionHistoryResult] = useState<{
    orderId: string
    state: 'loading' | 'ready' | 'error'
    revisions: PurchaseOrderRevision[]
  } | null>(null)
  const orderId = order?.id
  const loadRevisionHistory = useCallback(
    async (orderId: string) => {
      if (!service.getRevisionHistory) {
        setRevisionHistoryResult({ orderId, state: 'error', revisions: [] })
        return
      }
      setRevisionHistoryResult({ orderId, state: 'loading', revisions: [] })
      try {
        setRevisionHistoryResult({
          orderId,
          state: 'ready',
          revisions: await service.getRevisionHistory(orderId),
        })
      } catch {
        setRevisionHistoryResult({ orderId, state: 'error', revisions: [] })
      }
    },
    [service],
  )
  useEffect(() => {
    if (mode !== 'real' || !orderId) return
    let active = true
    if (!service.getRevisionHistory) {
      queueMicrotask(() => {
        if (active) setRevisionHistoryResult({ orderId, state: 'error', revisions: [] })
      })
    } else {
      service
        .getRevisionHistory(orderId)
        .then((revisions) => {
          if (active) setRevisionHistoryResult({ orderId, state: 'ready', revisions })
        })
        .catch(() => {
          if (active) setRevisionHistoryResult({ orderId, state: 'error', revisions: [] })
        })
    }
    return () => {
      active = false
    }
  }, [mode, orderId, service])
  if (!order && !route.orderId)
    return (
      <Panel title="No purchase orders yet">
        <p>Create a draft to review its details here.</p>
        <button type="button" onClick={() => navigate({ screen: 'P04' })}>
          Create draft
        </button>
      </Panel>
    )
  if (!order)
    return (
      <Panel title="Order not found">
        <p>
          {mode === 'real'
            ? 'This Draft is not available to the authenticated account.'
            : 'The order may have been removed by Reset Demo Data.'}
        </p>
        <button onClick={() => navigate({ screen: 'P01' })}>Back to orders</button>
      </Panel>
    )
  const currentRevisionHistory =
    revisionHistoryResult?.orderId === order.id ? revisionHistoryResult : null
  const revisionHistoryState = currentRevisionHistory?.state ?? 'loading'
  const revisionHistory = currentRevisionHistory?.revisions ?? []
  const delivery =
    mode === 'demo' ? demoDeliveries(data).find((record) => record.orderId === order.id) : undefined
  const showHistory = () =>
    notify({
      title: `Order history - ${order.reference}`,
      message: (
        <ol className="p-history-events">
          {order.history.map((event) => (
            <li key={event.id}>
              <strong>{event.title}</strong>
              <p>
                {dateLabel(event.at)} - {event.actor}
              </p>
              <p>{event.note}</p>
            </li>
          ))}
        </ol>
      ),
    })
  return (
    <>
      <Metrics
        items={[
          {
            label: 'PO reference',
            value: order.reference,
            note:
              mode === 'real'
                ? 'Saved draft'
                : order.origin === 'local'
                  ? 'Local simulated draft'
                  : 'Fictional purchase order',
          },
          {
            label: 'Order lines',
            value: order.lines.length,
            note: 'Product variants in this order',
          },
          {
            label: 'Current status',
            value: order.status,
            note: 'No status transitions are performed',
          },
        ]}
      />
      <div className="p01-columns p-two-column">
        <Panel
          title="Purchase order lifecycle"
          subtitle="Read-only stages. Only recorded events are shown as recorded."
        >
          <ol className="p-lifecycle">
            {orderStatuses.map((status, index) => (
              <li key={status}>
                <span>{index + 1}</span>
                <strong>{status}</strong>
                <Badge>
                  {order.status === status
                    ? 'Current'
                    : order.history.some((event) => event.title === status)
                      ? 'Recorded'
                      : 'Not recorded'}
                </Badge>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Order information" subtitle="Supplier, destination, and document context.">
          <DefinitionList
            items={[
              ['Supplier', supplierName(data, order.supplierId)],
              ['Destination', order.warehouse],
              ['Order date', dateLabel(order.createdOn)],
              ['Expected delivery', dateLabel(order.expectedOn)],
              [
                'Record amount',
                mode === 'real'
                  ? 'Priced when issued'
                  : `${formatLkr(order.totalLkr)} - ${order.origin === 'local' ? 'line subtotal only' : 'supplied fixture total'}`,
              ],
              ['Source reference', order.sourceReference ?? 'None'],
            ]}
          />
        </Panel>
      </div>
      <div className="p01-columns p-two-column">
        <Panel
          title="Ordered items and receiving progress"
          subtitle={
            mode === 'real'
              ? 'Drafts have no receipts. Track issued orders in Tracking.'
              : 'Receipt values are read-only fixture evidence owned by Warehouse.'
          }
        >
          <div className="p-table-wrap">
            <table className="p-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Ordered</th>
                  <th>Received</th>
                  <th>Remaining</th>
                </tr>
              </thead>
              <tbody>
                {order.lines.map((line) => (
                  <tr key={line.productId}>
                    <td>{findProduct(data, line.productId)?.name ?? line.productId}</td>
                    <td>{line.quantity}</td>
                    <td>
                      {mode === 'real' ? 'Unavailable' : (line.receivedQuantity ?? 'Not reported')}
                    </td>
                    <td>
                      {mode === 'real'
                        ? 'Unavailable'
                        : line.receivedQuantity === null
                          ? 'Not confirmed'
                          : line.quantity - line.receivedQuantity}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Information title="Purchase notes">
            <p>{order.notes || 'No notes recorded.'}</p>
          </Information>
        </Panel>
        <Panel
          title="Approval and supplier response"
          subtitle="Supplier response is separate from purchase order status."
        >
          <DefinitionList
            items={[
              [
                'Approval permission',
                mode === 'real'
                  ? 'Separate approval is not available'
                  : 'Not granted by demo role selection',
              ],
              [
                'Supplier response',
                mode === 'real'
                  ? 'See issued orders and invoices below'
                  : (order.supplierResponse?.status ?? 'Not recorded'),
              ],
              [
                'Response notes',
                mode === 'real'
                  ? 'Expand an issued order to review notes.'
                  : (order.supplierResponse?.note ?? 'No response received'),
              ],
              [
                'Warehouse receiving',
                mode === 'real'
                  ? 'View warehouse receipts in Tracking.'
                  : 'Read-only source records; no stock posting here',
              ],
            ]}
          />
          {mode === 'demo' ? (
            <button onClick={showHistory}>Review approval / order history</button>
          ) : (
            <button onClick={() => navigate({ screen: 'P08', orderId: order.id })}>
              Review revision history
            </button>
          )}
        </Panel>
      </div>
      {mode === 'real' && (
        <Panel
          title="Revision history"
          subtitle="Each recorded Draft revision is read-only and tied to the authenticated user who saved it."
        >
          {revisionHistoryState === 'loading' && <p role="status">Loading revision history…</p>}
          {revisionHistoryState === 'error' && (
            <div role="alert">
              <p>Revision history could not be loaded. No demo history was used.</p>
              <button type="button" onClick={() => void loadRevisionHistory(order.id)}>
                Retry
              </button>
            </div>
          )}
          {revisionHistoryState === 'ready' && revisionHistory.length === 0 && (
            <p className="p01-empty" role="status">
              No revisions are available. Existing revisions from before history tracking are not
              reconstructed.
            </p>
          )}
          {revisionHistory.length > 0 && (
            <ol className="p-revision-timeline">
              {revisionHistory.map((revision) => (
                <li key={revision.id}>
                  <h3>Revision {revision.revision}</h3>
                  <p>
                    <strong>{revision.changedByUsername}</strong> ·{' '}
                    {utcTimestamp(revision.changedAtUtc)}
                  </p>
                  <ul>
                    {revision.changes.map((change) => (
                      <li key={change}>{change}</li>
                    ))}
                  </ul>
                  <p>
                    {revision.supplierName} → {revision.warehouseName}; {revision.lines.length}{' '}
                    saved line(s).
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      )}
      {mode === 'demo' && (
        <>
          <div className="p01-columns p-two-column">
            <Panel
              title="Supplier delivery updates"
              subtitle="Supplier-reported events do not confirm physical receipt."
            >
              {order.deliveries.length ? (
                <ul className="p-history-events">
                  {order.deliveries.map((event) => (
                    <li key={event.id}>
                      <strong>{event.status}</strong>
                      <p>{dateLabel(event.at)}</p>
                      <p>{event.note}</p>
                    </li>
                  ))}
                </ul>
              ) : delivery ? (
                <p>{delivery.supplierStatus} - supplier-reported, read-only shipment evidence.</p>
              ) : (
                <p className="p01-empty">No delivery updates recorded.</p>
              )}
              {delivery && (
                <button
                  className="p11-po-link"
                  onClick={() => navigate({ screen: 'P11', deliveryId: delivery.id })}
                >
                  View delivery tracking
                </button>
              )}
            </Panel>
            <Panel
              title="Digital documents"
              subtitle="Fictional metadata and sample invoice previews only."
            >
              {data.notifications
                .filter((item) => item.orderId === order.id && item.kind === 'Invoice')
                .map((item) => (
                  <Information key={item.id} title={item.documentReference ?? item.title}>
                    <p>{item.body}</p>
                    <button disabled>Download invoice unavailable</button>
                  </Information>
                ))}
              {delivery?.invoice && (
                <Information title={delivery.invoice.id}>
                  <p>
                    Fictional invoice sample - {delivery.invoice.state}. No final payable amount.
                  </p>
                  <button
                    className="p11-po-link"
                    onClick={() => navigate({ screen: 'P11', deliveryId: delivery.id })}
                  >
                    Review delivery invoice
                  </button>
                </Information>
              )}
              {!delivery?.invoice &&
                !data.notifications.some(
                  (item) => item.orderId === order.id && item.kind === 'Invoice',
                ) && <p className="p01-empty">No digital documents recorded.</p>}
            </Panel>
          </div>
          <RestrictedActions />
        </>
      )}
      <ActionBar
        title="PO review and next actions"
        note={
          mode === 'real'
            ? 'Approval and closure are unavailable. Check the reference before issuing an eligible draft below.'
            : 'Draft editing is local only; authority is never inferred from a role label.'
        }
      >
        <button onClick={() => navigate({ screen: 'P01' })}>Back to orders</button>
        {mode === 'demo' && (
          <button onClick={() => navigate({ screen: 'P08', orderId: order.id })}>
            View history
          </button>
        )}
        <button
          className="p01-primary"
          disabled={order.status !== 'Draft'}
          onClick={() => navigate({ screen: 'P04', orderId: order.id })}
        >
          Edit draft
        </button>
      </ActionBar>
    </>
  )
}

function utcTimestamp(value: string): string {
  const timestamp = new Date(value)
  return Number.isNaN(timestamp.valueOf()) ? 'Invalid timestamp' : `${timestamp.toISOString()} UTC`
}
