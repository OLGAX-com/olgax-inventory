import type { PageProps } from './pageTypes'
import type { OrderLine } from '../types/domain'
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
import { lifecycleStage } from '../utils/orderLifecycle'
import { dateLabel, findProduct, supplierName } from '../utils/workspace'
import { DemoOrderEvidence } from '../orders/DemoOrderEvidence'
import { DraftRevisionHistory } from '../orders/DraftRevisionHistory'
import '../delivery/delivery.css'
import { formatLkr } from '../utils/dashboard'

function remainingLabel(line: OrderLine): string | number {
  return line.receivedQuantity === null ? 'Not confirmed' : line.quantity - line.receivedQuantity
}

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
  const demoOrigin = order.origin === 'local' ? 'Local simulated draft' : 'Fictional purchase order'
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
            note: mode === 'real' ? 'Saved draft' : demoOrigin,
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
          subtitle="Read-only stages. A stage is completed only when its event was recorded."
        >
          <ol className="p-lifecycle">
            {orderStatuses.map((status, index) => {
              const stage = lifecycleStage(order, status)
              const isDone = stage === 'Completed' || stage === 'Current'
              return (
                <li key={status} className={isDone ? 'p-lifecycle-done' : undefined}>
                  <span>{index + 1}</span>
                  <strong>{status}</strong>
                  {/* Real drafts are issued without a separate approval, so no stage is announced. */}
                  <Badge>{mode === 'real' && !isDone ? 'Not recorded' : stage}</Badge>
                </li>
              )
            })}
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
                    <td>{mode === 'real' ? 'Unavailable' : remainingLabel(line)}</td>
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
        <DraftRevisionHistory key={order.id} orderId={order.id} service={service} />
      )}
      {mode === 'demo' && (
        <>
          <DemoOrderEvidence data={data} order={order} navigate={navigate} />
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
