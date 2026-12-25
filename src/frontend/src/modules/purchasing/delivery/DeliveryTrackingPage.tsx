import { useEffect, useMemo, useState } from 'react'
import type { PageProps } from '../pages/pageTypes'
import type { Theme } from '../types/types'
import { Panel } from '../components/WorkspaceUI'
import { FeedbackDialog } from '../components/FeedbackDialog'
import { FigmaIcon } from '../components/FigmaIcon'
import {
  deliveryMetrics,
  createDeliveryService,
  discrepancySummary,
  findSelectedDelivery,
} from './service'
import { DeliveryInvoiceTable, DeliveryTable, SelectedDelivery } from './DeliveryPanels'
import { trackingWorkflow } from './fixtures'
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
  const selected = findSelectedDelivery(records, selectedId, route)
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
            <DeliveryTable
              records={visible}
              hasDeliveries={records.length > 0}
              onOpen={openTracking}
            />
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
              <SelectedDelivery
                delivery={selected}
                emptyText={
                  route.orderId || route.deliveryId
                    ? 'No tracking record exists for this selection.'
                    : 'Select an available delivery.'
                }
                onOpen={openTracking}
                navigate={navigate}
              />
            </div>
            <DeliveryInvoiceTable
              records={visible}
              onOpen={(record) => setPreview({ record, kind: 'invoice' })}
            />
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
