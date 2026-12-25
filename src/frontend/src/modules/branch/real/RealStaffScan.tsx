import { useState } from 'react'
import {
  BarcodePanel,
  IdentifiedProduct,
  ReportIssuePanel,
  StockUpdateForm,
  type IssueType,
} from '../../branch-staff/components/scan/ScanPanels'
import {
  ActivityTable,
  StaffMetrics,
  StaffPanel,
  StaffTitle,
} from '../../branch-staff/components/StaffUI'
import { exceptionTypes, findScannedProduct } from '../../branch-staff/services/staffRules'
import {
  productBySku,
  staffActivities,
  staffExceptions,
  staffScanProducts,
  stockOf,
} from '../services/branchViews'
import type { SaveBranchRecord, Workspace } from './branchApi'
import { CameraScan } from './CameraScan'

export function RealStaffScan({ data, save }: { data: Workspace; save: SaveBranchRecord }) {
  const products = staffScanProducts(data)
  const activities = staffActivities(data)
  const [sku, setSku] = useState(products[0]?.sku ?? '')
  const [quantity, setQuantity] = useState(String(products[0]?.stock ?? ''))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const product = products.find((item) => item.sku === sku)
  const skuId = productBySku(data, sku)?.id ?? null
  const branch = data.member.name

  /** Saves one scan or issue of a product. The success text appears only after the save worked. */
  async function saveEntry(entry: object, success: string) {
    setNotice('')
    if (await save('entries', 'POST', { recipientId: null, ...entry })) setNotice(success)
  }

  function identify(code: string) {
    const found = findScannedProduct(products, code)
    setError(found ? '' : 'Barcode or SKU not found in branch inventory.')
    setNotice('')
    if (!found) return
    setSku(found.sku)
    setQuantity(String(found.stock))
    void saveEntry(
      {
        kind: 'Scan',
        skuId: productBySku(data, found.sku)?.id,
        quantity: 1,
        note: 'Barcode / SKU lookup',
      },
      `Product identified: ${found.name}`,
    )
  }

  async function saveCount(counted: number, reason: string) {
    if (!product) return
    setNotice('')
    const saved = await save('stock', 'PUT', {
      skuId,
      quantity: counted,
      expectedVersion: stockOf(data, skuId)?.version,
      reason,
      threshold: null,
    })
    if (saved) setNotice(`Stock updated to ${counted} units for ${product.name}.`)
  }

  function report(type: IssueType) {
    const kind = exceptionTypes[type]
    void saveEntry(
      {
        kind,
        skuId,
        quantity: 1,
        note: 'Reported from Scan Products page. Batch details unavailable.',
      },
      `${kind} report recorded for manager review.`,
    )
  }

  const countOf = (action: string) =>
    String(activities.filter((activity) => activity.action === action).length)
  const openIssues = staffExceptions(data).filter((item) => item.status === 'Pending').length

  return (
    <>
      <StaffTitle
        eyebrow="scan"
        title="Scan Products"
        description="Scan barcodes, confirm product identity and update branch inventory accurately."
        branch={branch}
      />
      <StaffMetrics
        cards={[
          { title: 'PRODUCTS SCANNED', value: countOf('Scan'), detail: 'Recorded in this branch' },
          { title: 'STOCK UPDATED', value: countOf('Count'), detail: 'Recorded counts' },
          {
            title: 'ISSUES FLAGGED',
            value: String(openIssues).padStart(2, '0'),
            detail: 'Awaiting review',
          },
          { title: 'PENDING SYNC', value: '00', detail: 'Changes saved to branch API' },
        ]}
      />
      <div className="bs-grid bs-scan-top">
        <BarcodePanel
          placeholder="Barcode or SKU"
          hint="Camera scanning requires browser support and device permission."
          error={error}
          camera={(onScan) => <CameraScan onScan={onScan} />}
          onIdentify={identify}
        />
        <IdentifiedProduct product={product} description={branch} />
      </div>
      <div className="bs-grid bs-two-cols">
        <StockUpdateForm
          product={product}
          quantity={quantity}
          onQuantityChange={setQuantity}
          hint="Expiry monitoring is not available for branch stock in the current schema."
          onSave={(counted, reason) => void saveCount(counted, reason)}
        />
        <ReportIssuePanel disabled={!product} actionText={() => 'Report →'} onReport={report}>
          <strong>REPORT + REVIEW + ACTION</strong>
          <p>
            Staff reports an issue. The branch manager reviews it. Batch and expiry detail is not
            stored by the current branch schema.
          </p>
        </ReportIssuePanel>
      </div>
      <StaffPanel
        title="Recent scans & stock changes"
        description={`Latest recorded operations at ${branch}`}
      >
        <ActivityTable
          activities={activities}
          rows={8}
          actionTitle="SCAN TYPE"
          empty="No recorded stock activity."
        />
      </StaffPanel>
      {notice && <p role="status">{notice}</p>}
    </>
  )
}
