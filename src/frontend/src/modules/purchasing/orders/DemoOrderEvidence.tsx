import { Information, Panel } from '../components/WorkspaceUI'
import { demoDeliveries } from '../delivery/service'
import type { PurchaseOrder, PurchasingData, PurchasingRoute } from '../types/domain'
import { dateLabel } from '../utils/workspace'

/** Fictional supplier updates and invoices of a demo order. */
export function DemoOrderEvidence({
  data,
  order,
  navigate,
}: {
  data: PurchasingData
  order: PurchaseOrder
  navigate: (route: PurchasingRoute) => void
}) {
  const delivery = demoDeliveries(data).find((record) => record.orderId === order.id)
  const hasOnlyShipment = delivery && order.deliveries.length === 0
  const invoices = data.notifications.filter(
    (item) => item.orderId === order.id && item.kind === 'Invoice',
  )
  return (
    <div className="p01-columns p-two-column">
      <Panel
        title="Supplier delivery updates"
        subtitle="Supplier-reported events do not confirm physical receipt."
      >
        {order.deliveries.length > 0 && (
          <ul className="p-history-events">
            {order.deliveries.map((event) => (
              <li key={event.id}>
                <strong>{event.status}</strong>
                <p>{dateLabel(event.at)}</p>
                <p>{event.note}</p>
              </li>
            ))}
          </ul>
        )}
        {hasOnlyShipment && (
          <p>{delivery.supplierStatus} - supplier-reported, read-only shipment evidence.</p>
        )}
        {order.deliveries.length === 0 && !delivery && (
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
        {invoices.map((item) => (
          <Information key={item.id} title={item.documentReference ?? item.title}>
            <p>{item.body}</p>
            <button disabled>Download invoice unavailable</button>
          </Information>
        ))}
        {delivery?.invoice && (
          <Information title={delivery.invoice.id}>
            <p>Fictional invoice sample - {delivery.invoice.state}. No final payable amount.</p>
            <button
              className="p11-po-link"
              onClick={() => navigate({ screen: 'P11', deliveryId: delivery.id })}
            >
              Review delivery invoice
            </button>
          </Information>
        )}
        {!delivery?.invoice && invoices.length === 0 && (
          <p className="p01-empty">No digital documents recorded.</p>
        )}
      </Panel>
    </div>
  )
}
