import {
  DetailsGrid,
  Modal,
  ModalButtons,
  ModalTitle,
  Note,
  Table,
  TableCell,
  TableRow,
} from '../ui/SupplierUI'

type CloseProps = { onClose: () => void }

export function DemoInvoiceModal({
  onClose,
  onSend,
  onDownload,
}: CloseProps & { onSend: () => void; onDownload: () => void }) {
  return (
    <Modal onClose={onClose} size="wide">
      <ModalTitle
        eyebrow="SUPPLIER DIGITAL INVOICE / SAMPLE DOCUMENT"
        title="INVOICE · INV-718"
        subtitle="READY TO SEND"
      />
      <div className="srm-invoice-address">
        <div>
          <strong>LankaTrade Distributors</strong>
          <small>Supplier: Amaya Senadheera</small>
          <small>Issue: 21 Oct 2026</small>
        </div>
        <div>
          <strong>BILL TO</strong>
          <small>AUREVIX Purchasing Manager</small>
          <small>Purchase Order PO-2384</small>
        </div>
        <div>
          <strong>SHIP TO / DELIVERY</strong>
          <small>AUREVIX Central Warehouse</small>
          <small>Warehouse-verified DEL-185</small>
        </div>
      </div>
      <h3>INVOICE PRODUCTS</h3>
      <Table
        className="srm-table-simple4"
        columns={['PRODUCT', 'QTY', 'UNIT PRICE', 'TOTAL (LKR)']}
      >
        <TableRow
          items={[
            <TableCell primary="White Rice 5kg" secondary="DEL-185 · PO-2384" />,
            '150',
            '1,250.00',
            '187,500.00',
          ]}
        />
      </Table>
      <div className="srm-invoice-totals">
        <span>Subtotal</span>
        <strong>LKR 187,500.00</strong>
        <span>Credits / adjustments</span>
        <strong>LKR 0.00</strong>
        <span>TOTAL / BEFORE UNASSESSED TAX</span>
        <strong>LKR 187,500.00</strong>
      </div>
      <p className="srm-modal-caveat">
        Tax and payment terms: to be confirmed in the production invoice.
      </p>
      <ModalButtons
        main="Send to Purchasing Manager →"
        alt="Download Invoice PDF ↓"
        onMain={onSend}
        onAlt={onDownload}
      />
      <p className="srm-modal-caveat">
        Demo invoice only. PDF export and sending require the real application.
      </p>
    </Modal>
  )
}

export function DemoCreditModal({ onClose }: CloseProps) {
  return (
    <Modal onClose={onClose}>
      <ModalTitle
        eyebrow="RETURN ADJUSTMENT PENDING"
        title="Invoice INV-717"
        subtitle="Yogurt Cups · PO-2388 · DEL-188"
      />
      <Note tone="red">
        <strong>8 DAMAGED UNITS FLAGGED AT WAREHOUSE</strong>
        <div>
          90 units shipped / received, 8 damaged. Credit resolution must be approved before invoice
          finalization.
        </div>
      </Note>
      <DetailsGrid
        items={[
          ['Product supplied', '90 units'],
          ['Unit price', 'LKR 240.00'],
          ['Original gross amount', 'LKR 21,600.00'],
          ['8 damaged units credit', '– LKR 1,920.00'],
          ['PROVISIONAL AFTER CREDIT', 'LKR 19,680.00'],
        ]}
      />
      <p className="srm-modal-caveat">
        Await Purchasing Manager credit / return approval. No final PDF yet.
      </p>
      <ModalButtons main="Close Invoice" onMain={onClose} />
    </Modal>
  )
}

/** Explains that downloading and sending need the real application. */
export function DemoInvoiceGuide({
  action,
  onClose,
}: CloseProps & { action: 'download' | 'sent' }) {
  const download = action === 'download'
  return (
    <Modal onClose={onClose} size="small">
      <ModalTitle
        eyebrow="SUPPLIER INVOICE / DEMO PREVIEW"
        title={download ? 'Invoice Download Guide' : 'Invoice Sending Preview'}
        subtitle="This prototype does not perform live invoice operations."
      />
      <Note>
        <strong>
          {download ? 'PDF download is not connected' : 'Purchasing Manager notification preview'}
        </strong>
        <div>
          {download
            ? 'A production endpoint must generate the PDF and return a downloadable file.'
            : 'INV-718 is ready for Purchasing Manager review. No actual notification was sent.'}
        </div>
      </Note>
      <ModalButtons main="Back to Invoices" onMain={onClose} />
    </Modal>
  )
}
