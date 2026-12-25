import { useEffect, useMemo, useState } from 'react'
import type { PageProps } from '../pages/pageTypes'
import type { Theme } from '../types/types'
import { Panel } from '../components/WorkspaceUI'
import { FeedbackDialog } from '../components/FeedbackDialog'
import { FigmaIcon } from '../components/FigmaIcon'
import { formatLkr } from '../utils/dashboard'
import {
  deliveryMetrics,
  createDeliveryService,
  deliveryTone,
  receiptSummary,
  discrepancySummary,
} from './service'
import { supplierMilestones, trackingWorkflow } from './fixtures'
import { InvoicePreview, TrackingPreview } from './DeliveryPreviews'
import type { DeliveryRecord, DeliveryTrackingService } from './types'
import './delivery.css'

type DeliveryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; records: DeliveryRecord[] }
export function DeliveryTrackingPage({
  data,
  route,
  navigate,
  search,
  mode,
  theme,
  trackingService,
}: Pick<PageProps, 'data' | 'route' | 'navigate' | 'search'> & {
  mode: 'demo' | 'real'
  theme: Theme
  trackingService?: DeliveryTrackingService
}) {
  const adapter = useMemo(
    () => trackingService ?? createDeliveryService(mode),
    [trackingService, mode],
  )
  const [state, setState] = useState<DeliveryState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [preview, setPreview] = useState<{
    record: DeliveryRecord
    kind: 'tracking' | 'invoice'
  } | null>(null)
  useEffect(() => {
    let active = true
    adapter
      .getDeliveries(data)
      .then((records) => {
        if (active) setState({ status: 'ready', records })
      })
      .catch(() => {
        if (active) setState({ status: 'error' })
      })
    return () => {
      active = false
    }
  }, [adapter, data, attempt])
  const view = mode === 'real' ? { status: 'error' as const } : state
  const records = view.status === 'ready' ? view.records : []
  const selected = selectedId
    ? records.find((record) => record.id === selectedId)
    : route.deliveryId
      ? records.find((record) => record.id === route.deliveryId)
      : route.orderId
        ? records.find((record) => record.orderId === route.orderId)
        : records[0]
  const visible = records.filter((record) =>
    `${record.id} ${record.orderReference} ${record.product} ${record.supplier} ${record.warehouse} ${record.status}`
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  )
  const metrics = deliveryMetrics(records)
  const openTracking = (record: DeliveryRecord) => {
    setSelectedId(record.id)
    setPreview({ record, kind: 'tracking' })
  }
  const closePreview = () => setPreview(null)
  const icon = (name: string) => <FigmaIcon name={`delivery-${name}`} theme={theme} />
  return (
    <>
      <p className="p11-mobile-notice">
        Order Delivery Tracking is available on desktop. Use Orders to review existing mobile PO
        details.
      </p>
      <div className="p11-desktop">
        <span className="p11-page-badge">READ-ONLY · {mode.toUpperCase()}</span>
        <aside className="p11-policy">
          <span className="p11-icon-tile">{icon('truck')}</span>
          <div>
            <strong>
              Purchasing receives supplier updates · Warehouse verifies goods receipt independently
            </strong>
            <p>
              Supplier updates are manually reported, not GPS tracking. Only the warehouse confirms
              received and accepted quantities.
            </p>
          </div>
        </aside>
        {view.status === 'loading' && (
          <Panel title="Delivery tracking">
            <p role="status">Loading delivery records…</p>
          </Panel>
        )}
        {view.status === 'error' && (
          <Panel title="Delivery tracking unavailable">
            <p role="alert">
              {mode === 'real'
                ? 'Delivery tracking API is not connected. No mock fallback is used in REAL mode.'
                : 'Could not load demo delivery records. Please retry.'}
            </p>
            <button
              onClick={() => {
                setState({ status: 'loading' })
                setAttempt((value) => value + 1)
              }}
            >
              Retry delivery tracking
            </button>
          </Panel>
        )}
        {view.status === 'ready' && (
          <>
            <section className="p11-metrics" aria-label="Delivery summary">
              {[
                ['Orders in tracking', 'Active shipment records', 'orders'],
                ['In transit', 'Supplier-reported status', 'transit'],
                ['Warehouse received', 'Receiving evidence recorded', 'received'],
                ['Invoices ready', 'Read-only invoice preview', 'invoice'],
              ].map(([label, note, name], index) => (
                <article className={`p11-metric p11-tone-${index}`} key={name}>
                  <h2>{label}</h2>
                  <span className="p11-icon-tile">{icon(name)}</span>
                  <strong data-delivery-metric={name}>
                    {String(metrics[index]).padStart(2, '0')}
                  </strong>
                  <p>{note}</p>
                </article>
              ))}
            </section>
            <Panel
              title="Track Incoming Deliveries"
              subtitle="View supplier-reported delivery progress and independently verified warehouse receipts."
              className="p11-deliveries"
            >
              <span className="p11-readonly">BUYER VIEW · READ ONLY</span>
              <table className="p11-table">
                <caption className="p01-sr-only">
                  Fictional incoming deliveries; supplier status and Warehouse verification are
                  separate
                </caption>
                <thead>
                  <tr>
                    <th>Order / delivery</th>
                    <th>Product / dispatched</th>
                    <th>Current status</th>
                    <th>Warehouse receipt</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((record) => (
                    <tr key={record.id}>
                      <td>
                        <strong>{record.id}</strong>
                        <small>
                          {record.orderReference} · {record.warehouse}
                        </small>
                      </td>
                      <td>
                        {record.product}
                        <small>{record.shipped} units shipped</small>
                      </td>
                      <td>
                        <span className={`p11-status p11-status-${deliveryTone(record)}`}>
                          {record.status}
                        </span>
                      </td>
                      <td className={record.receipt ? 'p11-received-copy' : ''}>
                        {receiptSummary(record)}
                        <small>
                          {record.receipt ? 'Warehouse verified' : 'Supplier reports progress'}
                        </small>
                      </td>
                      <td>
                        <button
                          aria-label={`View tracking ${record.id}`}
                          onClick={() => openTracking(record)}
                        >
                          View Tracking →
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visible.length && (
                <p className="p01-empty" role="status">
                  {records.length
                    ? 'No deliveries match your search.'
                    : 'No delivery records available.'}
                </p>
              )}
              <p className="p11-table-note">
                Supplier status updates notify Purchasing. Warehouse receipt and accepted quantities
                must come from warehouse records.
              </p>
            </Panel>
            <div className="p11-detail-grid">
              <Panel
                title="Tracking Workflow"
                subtitle="Status changes are reported by authorized roles."
              >
                <ol className="p11-workflow">
                  {trackingWorkflow.map(([title, note], index) => (
                    <li key={title}>
                      <span>{String(index + 1).padStart(2, '0')}</span>
                      <div>
                        <strong>{title}</strong>
                        <p>{note}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </Panel>
              <Panel
                title="Selected Delivery Details"
                subtitle="Review the selected shipment; suppliers report transit status and Warehouse records receipt."
              >
                {selected ? (
                  <>
                    <div className="p11-selected">
                      <strong>
                        {selected.orderReference} / {selected.id}
                      </strong>
                      <span className={`p11-status p11-status-${deliveryTone(selected)}`}>
                        {selected.status}
                      </span>
                      <p>
                        {selected.product} · {selected.shipped} units · Destination:{' '}
                        {selected.warehouse}
                      </p>
                    </div>
                    <h3 className="p11-section-label">Supplier-reported milestones</h3>
                    <div className="p11-milestones">
                      {supplierMilestones.map((label, index) => (
                        <span key={label} className={`p11-milestone-${index}`}>
                          {label}
                        </span>
                      ))}
                    </div>
                    <p className="p11-muted">
                      Possible supplier report labels; not completed steps for this shipment.
                    </p>
                    <button
                      className="p01-primary p11-review"
                      onClick={() => openTracking(selected)}
                    >
                      Review Delivery Status →
                    </button>
                    <button
                      className="p11-order-link"
                      onClick={() => navigate({ screen: 'P05', orderId: selected.orderId })}
                    >
                      View purchase order {selected.orderReference}
                    </button>
                  </>
                ) : (
                  <p className="p01-empty">
                    {route.orderId || route.deliveryId
                      ? 'No tracking record exists for this selection.'
                      : 'Select an available delivery.'}
                  </p>
                )}
              </Panel>
            </div>
            <Panel
              title="Incoming Digital Invoices"
              subtitle="Review supplier-submitted invoices and discrepancies against warehouse-verified receipts."
              className="p11-invoices"
            >
              <table className="p11-table">
                <caption className="p01-sr-only">Fictional supplier invoice previews</caption>
                <thead>
                  <tr>
                    <th>Invoice / order</th>
                    <th>Product / qty</th>
                    <th>Unit price</th>
                    <th>Total (LKR)</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible
                    .filter((record) => record.invoice)
                    .sort((a, b) => b.invoice!.state.localeCompare(a.invoice!.state))
                    .map((record) => (
                      <tr key={record.id}>
                        <td>
                          <strong>{record.invoice!.id}</strong>
                          <small>
                            {record.orderReference} · {record.id}
                          </small>
                        </td>
                        <td>
                          {record.product}
                          <small>
                            {record.shipped} units
                            {record.receipt?.damaged
                              ? ` · ${record.receipt.damaged} flagged damaged`
                              : ''}
                          </small>
                        </td>
                        <td>{formatLkr(Number(record.unitPriceLkr))}</td>
                        <td>
                          {record.invoice!.state === 'Adjustment needed'
                            ? 'Pending credit'
                            : formatLkr(record.shipped * Number(record.unitPriceLkr))}
                        </td>
                        <td>
                          <span
                            className={`p11-status ${record.invoice!.state === 'Adjustment needed' ? 'p11-status-damaged' : 'p11-status-accepted'}`}
                          >
                            {record.invoice!.state}
                          </span>
                        </td>
                        <td>
                          <button
                            aria-label={`View invoice ${record.invoice!.id}`}
                            onClick={() => setPreview({ record, kind: 'invoice' })}
                          >
                            View Invoice →
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
              {!visible.some((record) => record.invoice) && (
                <p className="p01-empty" role="status">
                  No invoice previews for these deliveries.
                </p>
              )}
              <p className="p11-muted">
                Supplied gross amounts use recorded quantity × unit price. Credits, tax and final
                payable totals require authorized review.
              </p>
            </Panel>
            <div className="p11-notes">
              {[
                [
                  'Order Tracking · Clear accountability',
                  'Supplier owns transit updates; Warehouse owns actual receipt. Purchasing reviews discrepancies and invoices. Fictional example data only.',
                ],
                [
                  'Delivery reference & expected arrival',
                  selected
                    ? `${selected.orderReference} / ${selected.id} · Destination: ${selected.warehouse} · ETA: ${selected.expectedArrival ?? 'Not confirmed'} · Carrier/tracking reference: ${selected.carrierReference ?? 'Not provided'}`
                    : 'No delivery selected.',
                ],
                [
                  'Receiving discrepancies & responsibility',
                  records
                    .filter(
                      (record) =>
                        record.receipt && (record.receipt.damaged || record.receipt.expired),
                    )
                    .map((record) => `${record.id}: ${discrepancySummary(record)}`)
                    .join(' ') || 'No discrepancies recorded.',
                ],
              ].map(([title, text]) => (
                <aside key={title}>
                  <span className="p11-icon-tile">{icon('shield')}</span>
                  <div>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                </aside>
              ))}
            </div>
          </>
        )}
        {preview && (
          <div className={`p11-dialog-host p11-${preview.kind}-host`}>
            <FeedbackDialog
              content={{
                title:
                  preview.kind === 'tracking'
                    ? `Delivery Tracking · ${preview.record.id}`
                    : `Invoice ${preview.record.invoice!.id}`,
                label:
                  preview.kind === 'tracking'
                    ? 'ORDER TRACKING / READ-ONLY SHIPMENT DETAILS'
                    : 'PURCHASING INVOICE REVIEW / SAMPLE DOCUMENT',
                message:
                  preview.kind === 'tracking' ? (
                    <TrackingPreview record={preview.record} />
                  ) : (
                    <InvoicePreview record={preview.record} />
                  ),
                primary: {
                  label:
                    preview.kind === 'tracking'
                      ? 'Close Tracking Details'
                      : 'Close invoice preview',
                  run: closePreview,
                },
              }}
              onClose={closePreview}
            />
          </div>
        )}
      </div>
    </>
  )
}
