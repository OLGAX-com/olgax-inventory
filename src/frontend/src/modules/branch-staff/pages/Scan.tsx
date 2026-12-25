import { useState } from 'react'
import {
  BarcodePanel,
  IdentifiedProduct,
  ReportIssuePanel,
  StockUpdateForm,
  type IssueType,
} from '../components/scan/ScanPanels'
import {
  ActivityTable,
  StaffDialog,
  StaffMetrics,
  StaffPanel,
  StaffTitle,
} from '../components/StaffUI'
import { useStaff } from '../data/staffStore'
import { findScannedProduct } from '../services/staffRules'

const issueActions: Record<IssueType, string> = {
  Damaged: 'Report Damage →',
  Expired: 'Report Expiry →',
  'Near Expiry': 'Flag for Review →',
}

export function Scan() {
  const { products, activities, exceptions, updateProduct, addException } = useStaff()
  const [sku, setSku] = useState('SKU-M01')
  const [quantity, setQuantity] = useState('50')
  const [dialog, setDialog] = useState('')
  const [error, setError] = useState('')
  const product = products.find((item) => item.sku === sku) ?? products[0]

  function identify(code: string) {
    const found = findScannedProduct(products, code)
    setError(found ? '' : 'Barcode or SKU not found in sample inventory.')
    if (!found) return
    setSku(found.sku)
    setQuantity(String(found.stock))
    setDialog(`Product identified: ${found.name}`)
  }

  function report(type: IssueType) {
    addException({
      id: `EXC-${Date.now().toString().slice(-5)}`,
      product: product.name,
      sku: product.sku,
      type,
      qty: 1,
      date: new Date().toLocaleDateString(),
      status: 'Sent to Manager',
      batch: product.batch,
      note: 'Submitted from Scan Products page',
    })
    setDialog(`${type} report recorded for manager review`)
  }

  return (
    <>
      <StaffTitle
        eyebrow="scan"
        title="Scan Products"
        description="Scan barcodes, confirm product identity and update branch inventory accurately."
      />
      <StaffMetrics
        cards={[
          { title: 'PRODUCTS SCANNED', value: '48', detail: 'Today' },
          { title: 'STOCK UPDATED', value: '16', detail: 'Today' },
          {
            title: 'ISSUES FLAGGED',
            value: String(exceptions.length).padStart(2, '0'),
            detail: 'Awaiting review',
          },
          { title: 'PENDING SYNC', value: '00', detail: 'All demo changes saved locally' },
        ]}
      />
      <div className="bs-grid bs-scan-top">
        <BarcodePanel
          placeholder="4790123456789 or SKU-M01"
          hint="Camera permission and barcode decoding require a supported device integration."
          error={error}
          camera={() => (
            <div className="bs-info">
              Camera preview and live barcode decoding are not connected in this frontend demo.
              Enter the barcode manually below.
            </div>
          )}
          onIdentify={identify}
        />
        <IdentifiedProduct product={product} description="Sample branch inventory">
          <div className="bs-warning">Near expiry — inspect before stocking</div>
        </IdentifiedProduct>
      </div>
      <div className="bs-grid bs-two-cols">
        <StockUpdateForm
          product={product}
          quantity={quantity}
          onQuantityChange={setQuantity}
          hint="Expiry monitoring: alert the branch manager before the expiry date."
          onSave={(counted) => {
            updateProduct(product.sku, counted)
            setDialog(`Stock updated to ${counted} units for ${product.name}`)
          }}
        />
        <ReportIssuePanel
          disabled={false}
          actionText={(type) => issueActions[type]}
          onReport={report}
        >
          <strong>Expiry alerts to Branch Manager</strong>
          <p>1. Scan product and confirm batch expiry date.</p>
          <p>2. Save stock update with the expiry information.</p>
          <p>3. Generate an alert when the warning period is reached.</p>
        </ReportIssuePanel>
      </div>
      <StaffPanel
        title="Recent scans & stock changes"
        description="Latest scanned items at Moratuwa Branch"
      >
        <ActivityTable activities={activities} rows={8} actionTitle="SCAN TYPE" />
      </StaffPanel>
      {dialog && (
        <StaffDialog
          title={dialog}
          message="The action has been recorded in your browser-local sample workspace."
          back="Back to Scan"
          onClose={() => setDialog('')}
        />
      )}
    </>
  )
}
