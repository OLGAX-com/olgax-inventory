import { useState } from 'react'
import {
  DemoCreditModal,
  DemoInvoiceGuide,
  DemoInvoiceModal,
} from '../components/tracking/DemoInvoiceModals'
import {
  DemoConfirmStatusModal,
  DemoSelectStatusModal,
  DemoShipmentModal,
} from '../components/tracking/DemoStatusModals'
import { TrackingWorkflow } from '../components/tracking/TrackingWorkflow'
import { PageIcon } from '../components/ui/PageIcon'
import {
  Banner,
  Metrics,
  Note,
  Panel,
  RowAction,
  Table,
  TableCell,
  TableRow,
  Tag,
} from '../components/ui/SupplierUI'
import type { DeliveryStatus, SampleShipment } from '../data/demo/tracking'
import {
  ACTIVE_SHIPMENT_ID,
  nextStatuses,
  sampleInvoices,
  sampleShipments,
  shipmentTone,
} from '../data/demo/tracking'
import { match } from '../services/presentation'

type OpenModal =
  'select' | 'confirm' | 'details' | 'invoice' | 'credit' | 'download' | 'sent' | null

const statusColours = ['blue', 'orange', 'red', 'teal'] as const

/** Demo version of the Order Tracking page. A status change stays on this screen only. */
export function DemoTracking({ search = '' }: { search?: string }) {
  const [status, setStatus] = useState<DeliveryStatus>('In Transit')
  const [choice, setChoice] = useState<DeliveryStatus>('Out for Delivery')
  const [selected, setSelected] = useState<SampleShipment>(sampleShipments[0])
  const [modal, setModal] = useState<OpenModal>(null)
  const [toast, setToast] = useState('')
  const closeModal = () => setModal(null)
  const finish = () => {
    setStatus(choice)
    setToast(
      `DEL-202 · ${status} → ${choice} — simulated update only. Purchasing Manager has not been notified.`,
    )
    closeModal()
  }
  return (
    <div className="srm-page srm-tracking">
      <div className="srm-floating-badge">MANUAL UPDATE</div>
      <Banner
        icon="truck"
        title="Supplier updates dispatch status · Purchasing Manager receives an alert after confirmation"
        subtitle="Supplier-reported tracking is manual, not GPS-live. Warehouse staff alone confirm actual receipt and inspection."
      />
      <Metrics
        items={[
          {
            label: 'ORDERS IN TRACKING',
            value: '04',
            detail: 'Active shipment records',
            icon: 'clipboard',
            tone: 'blue',
          },
          {
            label: 'IN TRANSIT',
            value: '01',
            detail: 'Supplier-reported movement',
            icon: 'truck',
            tone: 'orange',
          },
          {
            label: 'WAREHOUSE RECEIVED',
            value: '03',
            detail: 'Receiving team verified',
            icon: 'check',
            tone: 'green',
          },
          {
            label: 'INVOICES READY',
            value: '01',
            detail: 'PDF preview available',
            icon: 'receipt',
            tone: 'teal',
          },
        ]}
      />
      <Panel
        title="Track Supplier Orders"
        subtitle="Track purchasing orders sent to Central Warehouse, with manual supplier status updates."
        badge={<Tag>SUPPLIER UPDATES</Tag>}
      >
        <Table
          className="srm-table-tracking"
          columns={[
            'ORDER / DELIVERY',
            'PRODUCT / DISPATCHED',
            'CURRENT STATUS',
            'WAREHOUSE RECEIPT',
            'ACTION',
          ]}
        >
          {sampleShipments
            .filter((shipment) => match(search, shipment.id, shipment.po, shipment.name))
            .map((shipment) => {
              const active = shipment.id === ACTIVE_SHIPMENT_ID
              const currentStatus = active ? status : shipment.status
              return (
                <TableRow
                  key={shipment.id}
                  items={[
                    <TableCell
                      primary={shipment.id}
                      secondary={`${shipment.po} · Purchasing Manager`}
                    />,
                    <TableCell
                      primary={shipment.name}
                      secondary={`${shipment.qty} units shipped`}
                    />,
                    <Tag tone={shipmentTone(currentStatus)}>{currentStatus}</Tag>,
                    <TableCell primary={shipment.received} secondary={shipment.sub} />,
                    <RowAction
                      onClick={() => {
                        setSelected(shipment)
                        setModal(active ? 'select' : 'details')
                      }}
                    >
                      {active ? 'Update Status' : 'View Tracking'}
                    </RowAction>,
                  ]}
                />
              )
            })}
        </Table>
        <Note>
          <small>
            Supplier tracking updates trigger buyer notification on confirmation. A warehouse
            receipt cannot be marked by the supplier.
          </small>
        </Note>
      </Panel>
      <div className="srm-track-grid">
        <TrackingWorkflow />
        <Panel
          title="Update Order Status"
          subtitle="Select an active shipment to manually report its next supplier-owned state."
        >
          <div className="srm-shipment-summary">
            <strong>PO-2402 / DEL-202</strong>
            <Tag tone={shipmentTone(status)}>{status.toUpperCase()}</Tag>
            <small>Rice 5kg · 120 units · Destination: Central Warehouse</small>
          </div>
          <h4>AVAILABLE NEXT STATUSES</h4>
          <div className="srm-track-status-grid">
            {nextStatuses.map((next, i) => (
              <button
                className={`srm-track-choice ${choice === next ? 'selected' : ''} srm-${statusColours[i]}`}
                key={next}
                type="button"
                onClick={() => setChoice(next)}
              >
                {next === 'Arrived at Warehouse' ? 'Arrived / Awaiting Receipt' : next}
              </button>
            ))}
          </div>
          <button className="srm-btn-primary srm-full" onClick={() => setModal('select')}>
            Update Status &amp; Confirm <PageIcon name="arrow" size={14} />
          </button>
        </Panel>
      </div>
      <Panel
        title="Digital Invoices"
        subtitle="Generate the invoice from shipped goods, then review, download PDF or send it to Purchasing Manager."
      >
        <Table
          className="srm-table-invoice"
          columns={[
            'INVOICE / ORDER',
            'PRODUCT / QTY',
            'UNIT PRICE',
            'TOTAL (LKR)',
            'STATUS',
            'ACTIONS',
          ]}
        >
          {sampleInvoices.map(
            ([id, order, product, quantity, unitPrice, total, invoiceStatus, tone]) => (
              <TableRow
                key={id}
                items={[
                  <TableCell primary={id} secondary={order} />,
                  <TableCell primary={product} secondary={quantity} />,
                  unitPrice,
                  <strong className={tone === 'green' ? 'srm-ink-green' : 'srm-ink-orange'}>
                    {total}
                  </strong>,
                  <Tag tone={tone}>{invoiceStatus}</Tag>,
                  <RowAction onClick={() => setModal(id === 'INV-718' ? 'invoice' : 'credit')}>
                    View Invoice
                  </RowAction>,
                ]}
              />
            ),
          )}
        </Table>
        <p className="srm-table-foot">
          Invoice totals follow product quantity × unit price. Returns may require credit notes
          before finalization.
        </p>
      </Panel>
      <div className="srm-bottom-tip">
        <PageIcon name="shield" />
        <div>
          <strong>Order Tracking · Clear accountability</strong>
          <small>
            Supplier submits updates and invoice requests; Purchasing Manager is notified on
            confirmation. Warehouse alone records receipt. Illustrative records only.
          </small>
        </div>
      </div>
      {toast && (
        <div className="srm-toast" role="status">
          <PageIcon name="check" />
          <span>{toast}</span>
          <button onClick={() => setToast('')} aria-label="Dismiss notification">
            <PageIcon name="close" size={16} />
          </button>
        </div>
      )}
      {modal === 'select' && (
        <DemoSelectStatusModal
          status={status}
          onSelect={(next) => {
            setChoice(next)
            setModal('confirm')
          }}
          onClose={closeModal}
        />
      )}
      {modal === 'confirm' && (
        <DemoConfirmStatusModal
          status={status}
          choice={choice}
          onConfirm={finish}
          onChangeStatus={() => setModal('select')}
          onClose={closeModal}
        />
      )}
      {modal === 'details' && <DemoShipmentModal shipment={selected} onClose={closeModal} />}
      {modal === 'invoice' && (
        <DemoInvoiceModal
          onClose={closeModal}
          onSend={() => setModal('sent')}
          onDownload={() => setModal('download')}
        />
      )}
      {modal === 'credit' && <DemoCreditModal onClose={closeModal} />}
      {(modal === 'download' || modal === 'sent') && (
        <DemoInvoiceGuide action={modal} onClose={closeModal} />
      )}
    </div>
  )
}
