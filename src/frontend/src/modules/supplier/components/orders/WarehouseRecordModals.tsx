import type { DeliveryRecord, ReturnRecord } from '../../services/orderRecords'
import { DetailPair, OrderModal } from './OrderUI'

type RecordProps = { delivery?: DeliveryRecord; returned?: ReturnRecord; onClose: () => void }

export function WarehouseRecordModal({ delivery, returned, onClose }: RecordProps) {
  return (
    <OrderModal titleId="receipt-title" onClose={onClose}>
      <h2 id="receipt-title">{delivery ? 'Warehouse receipt' : 'Warehouse return'}</h2>
      <div className="spo-modal-fields">
        <DetailPair label="PURCHASE ORDER" value={delivery?.po ?? returned?.po} />
        <DetailPair label="PRODUCT" value={delivery?.product ?? returned?.product} />
        <DetailPair label="REFERENCE" value={delivery?.id ?? returned?.id} />
        <DetailPair
          label={delivery ? 'RECEIVED' : 'RETURNED'}
          value={delivery?.received ?? returned?.quantity}
        />
      </div>
      <p>
        {delivery?.note ?? [returned?.reason, returned?.reportedOn, returned?.context].join(' · ')}
      </p>
    </OrderModal>
  )
}

export function DemoDeliveryModal({
  delivery,
  onClose,
}: {
  delivery: DeliveryRecord
  onClose: () => void
}) {
  return (
    <OrderModal titleId="spo-delivery-title" onClose={onClose}>
      <p className="spo-modal-eyebrow spo-green-text">SUPPLIER TO WAREHOUSE DELIVERY</p>
      <h2 id="spo-delivery-title">Delivery Record · {delivery.id}</h2>
      <p className="spo-modal-subtitle">AUREVIX &nbsp;/&nbsp; Illustrative record details</p>
      <div className={`spo-detail-banner spo-detail-${delivery.tone}`}>
        <strong>
          {delivery.tone === 'green'
            ? 'Warehouse accepted full delivery'
            : delivery.tone === 'orange'
              ? 'Warehouse reported damaged products'
              : 'Warehouse flagged expired items'}
        </strong>
        <p>
          {delivery.tone === 'green'
            ? 'All dispatched units passed the warehouse receiving inspection.'
            : delivery.tone === 'orange'
              ? 'Damaged packaging or leakage was recorded during warehouse inspection.'
              : 'Some received products were found expired during inspection.'}
        </p>
      </div>
      <span className="spo-overline spo-info-title">RECORD INFORMATION</span>
      <div className="spo-modal-fields">
        <DetailPair label="LINKED PURCHASE ORDER" value={delivery.po} />
        <DetailPair label="DELIVERING SUPPLIER" value="LankaTrade Distributors" />
        <DetailPair label="SUPPLIED PRODUCT" value={delivery.product} />
        <DetailPair label="UNITS DISPATCHED" value={`${delivery.shipped} units`} />
        <DetailPair label="UNITS RECEIVED" value={`${delivery.received} units`} />
        <DetailPair
          label="ACCEPTED AS USABLE"
          value={`${delivery.received - (delivery.tone === 'orange' ? 8 : delivery.tone === 'red' ? 5 : 0)} units`}
        />
        <DetailPair
          label="REJECTED / RETURNED"
          value={`${delivery.tone === 'orange' ? 8 : delivery.tone === 'red' ? 5 : 0} units`}
        />
        <DetailPair label="RECEIVING LOCATION" value="AUREVIX Central Warehouse" />
      </div>
      <div className={`spo-followup spo-detail-${delivery.tone}`}>
        <strong>WAREHOUSE RECEIPT NOTE</strong>
        <p>
          {delivery.tone === 'green'
            ? 'No return case or damaged/expired goods are recorded for this sample delivery.'
            : delivery.note + '. Supplier should follow up with the warehouse return record.'}
        </p>
      </div>
      <p className="spo-modal-small">Sample Figma record · No live inventory or order actions</p>
      <button type="button" className="spo-modal-primary spo-modal-full" onClick={onClose}>
        Close details
      </button>
    </OrderModal>
  )
}

export function DemoReturnModal({
  returned,
  onClose,
}: {
  returned: ReturnRecord
  onClose: () => void
}) {
  return (
    <OrderModal titleId="spo-return-title" onClose={onClose}>
      <p className="spo-modal-eyebrow spo-red-text">WAREHOUSE TO SUPPLIER RETURN</p>
      <h2 id="spo-return-title">Warehouse Return · {returned.id}</h2>
      <p className="spo-modal-subtitle">AUREVIX &nbsp;/&nbsp; Illustrative record details</p>
      <div
        className={`spo-detail-banner spo-detail-${returned.reason === 'Damaged' ? 'red' : 'orange'}`}
      >
        <strong>
          {returned.reason === 'Damaged'
            ? 'Damaged products returned by warehouse'
            : 'Expired products returned by warehouse'}
        </strong>
        <p>
          {returned.reason === 'Damaged'
            ? 'Damaged packaging and leakage found during receiving inspection.'
            : 'Expiry date was flagged during Central Warehouse inspection.'}
        </p>
      </div>
      <span className="spo-overline spo-info-title">RECORD INFORMATION</span>
      <div className="spo-modal-fields">
        <DetailPair label="LINKED PURCHASE ORDER" value={returned.po} />
        <DetailPair
          label="RELATED DELIVERY"
          value={returned.reason === 'Damaged' ? 'DEL-188' : 'DEL-182'}
        />
        <DetailPair label="PRODUCT" value={returned.product} />
        <DetailPair label="QUANTITY RETURNED" value={`${returned.quantity} units`} />
        <DetailPair
          label="RETURN REASON"
          value={
            returned.reason === 'Damaged' ? 'Damaged / leaking seals' : 'Expired on inspection'
          }
        />
        <DetailPair label="REPORTED BY" value="Central Warehouse" />
        <DetailPair label="REPORTED ON" value={returned.reportedOn} />
        <DetailPair label="RESOLUTION" value="Not tracked in this workflow" />
      </div>
      <div className="spo-followup spo-detail-red">
        <strong>RETURN FOLLOW-UP</strong>
        <p>
          Review the warehouse return record. This portal does not record credit, replacement or
          collection actions.
        </p>
      </div>
      <p className="spo-modal-small">Sample Figma record · No live inventory or order actions</p>
      <button type="button" className="spo-modal-primary spo-modal-full" onClick={onClose}>
        Close details
      </button>
    </OrderModal>
  )
}
