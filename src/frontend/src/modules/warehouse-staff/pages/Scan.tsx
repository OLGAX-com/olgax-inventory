import { useState } from 'react'
import { WarehouseStaffTitle, WarehouseStaffMetrics } from '../components/WarehouseStaffChrome'
import { ManualSkuModal, WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { AdjustmentPanel } from '../components/operations/AdjustmentPanel'
import { PickingPanel } from '../components/operations/PickingPanel'
import { ReceivingPanel } from '../components/operations/ReceivingPanel'
import { ActivityTable } from '../components/scan/ActivityTable'
import { ConditionReports } from '../components/scan/ConditionReports'
import { NewProductForm } from '../components/scan/NewProductForm'
import { ScannedProductDetails } from '../components/scan/ScannedProductDetails'
import { ScannerPanel } from '../components/scan/ScannerPanel'
import { StockUpdatePanel } from '../components/scan/StockUpdatePanel'
import { draftFromScan, type NewProductDraft } from '../components/scan/newProductRules'
import {
  addedFeedback,
  identifiedFeedback,
  reportedFeedback,
  stockSavedFeedback,
  type ScanFeedback,
} from '../components/scan/scanFeedback'
import { standardZones } from '../data/demo/zones'
import { identifyDemoProduct, identifyProduct, parseScannedPayload } from '../data/stockLookup'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseProduct } from '../types/warehouseStaffTypes'

const demoStartSku = 'SKU-R25'
const defaultZoneCode = 'ZONE-C'

export function Scan({ initialSku = '' }: { initialSku?: string }) {
  const { products, activities, exceptions, zones, isRealMode, live } = useWarehouseStaff()
  const [selected, setSelected] = useState<WarehouseProduct | undefined>(() =>
    products.find((item) => item.sku === (initialSku || (isRealMode ? '' : demoStartSku))),
  )
  // Changes with every selection, so the stock forms start again with the new product's values.
  const [selectionNumber, setSelectionNumber] = useState(0)
  const [code, setCode] = useState('')
  const [notFound, setNotFound] = useState(false)
  const [newProduct, setNewProduct] = useState<NewProductDraft | null>(null)
  const [lastZoneCode, setLastZoneCode] = useState(defaultZoneCode)
  const [manualEntryOpen, setManualEntryOpen] = useState(false)
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null)

  const latest = products.find((item) => item.sku === selected?.sku)
  // Real mode keeps the product as it was identified, so a stock change by another person is noticed.
  const product = isRealMode ? selected : (latest ?? products[0])
  const changed = isRealMode && product !== undefined && latest?.version !== product.version
  const availableZones = zones.length > 0 ? zones : standardZones

  function select(chosen: WarehouseProduct) {
    setSelected(chosen)
    setSelectionNumber((current) => current + 1)
    setCode('')
    setNotFound(false)
    setNewProduct(null)
  }

  function openNewProductForm(scannedText: string) {
    setNewProduct(draftFromScan(scannedText, availableZones, lastZoneCode))
  }

  function identify(scannedText: string) {
    const { lookupCode } = parseScannedPayload(scannedText)
    if (!lookupCode) return
    const match = isRealMode
      ? identifyProduct(products, lookupCode)
      : identifyDemoProduct(products, lookupCode)
    if (match) {
      select(match)
      setFeedback(identifiedFeedback(match, isRealMode))
      return
    }
    if (isRealMode) setSelected(undefined)
    setCode(lookupCode)
    setNotFound(true)
    openNewProductForm(scannedText)
  }

  function finishStockUpdate(updated: WarehouseProduct, quantity: number, destination: string) {
    if (isRealMode) setSelected(undefined)
    setFeedback(stockSavedFeedback(updated, quantity, destination, isRealMode))
  }

  return (
    <>
      <WarehouseStaffTitle
        eyebrow="SCAN"
        title="Scan & Identify Products"
        description="Scan warehouse barcodes or enter a product SKU to verify stock identity, receive stock and report exceptions."
      />

      <WarehouseStaffMetrics
        cards={[
          {
            title: isRealMode ? 'RECENT ACTIVITIES' : 'PRODUCTS SCANNED',
            value: isRealMode ? String(activities.length) : '128',
            caption: isRealMode ? 'Recorded warehouse activity logs' : 'Recorded this shift',
            accentColor: '#2563eb',
          },
          {
            title: isRealMode ? 'RECEIPTS' : 'STOCK RECEIVED',
            value: isRealMode ? String(live?.goodsReceipts?.length ?? 0) : '30 units',
            caption: isRealMode ? 'Recorded inbound deliveries' : 'Latest shipment receipt',
            accentColor: '#15803d',
          },
          {
            title: 'OPEN EXCEPTIONS',
            value: String(
              isRealMode
                ? exceptions.filter((e) => e.status !== 'Resolved').length
                : exceptions.length,
            ).padStart(2, '0'),
            caption: 'Damage / expiry flagged',
            accentColor: '#bd4850',
          },
          {
            title: 'PENDING PUTAWAY',
            value: isRealMode
              ? `${products.filter((p) => p.status === 'Awaiting Putaway').length} SKUs`
              : '12 units',
            caption: 'Awaiting bin assignment',
            accentColor: '#a76813',
          },
        ]}
      />

      <div className="ws-grid-2-1">
        <ScannerPanel
          code={code}
          notFound={notFound}
          onCodeChange={(text) => {
            setCode(text)
            if (isRealMode) setSelected(undefined)
          }}
          onScanned={identify}
          onEnterManually={() => setManualEntryOpen(true)}
          onRegister={openNewProductForm}
        />
        <ScannedProductDetails product={product} />
      </div>

      {newProduct && (
        <NewProductForm
          key={newProduct.barcode}
          initialDraft={newProduct}
          zones={availableZones}
          onClose={() => setNewProduct(null)}
          onAdded={(created) => {
            if (created.zoneCode) setLastZoneCode(created.zoneCode)
            select(created)
            setFeedback(addedFeedback(created, isRealMode))
          }}
        />
      )}

      {changed && (
        <p role="alert">Stock changed. Identify the product again to review its new balance.</p>
      )}
      {product && !changed && (
        <div className="ws-grid-2" key={selectionNumber}>
          <StockUpdatePanel
            product={product}
            onSaved={(quantity, destination) => finishStockUpdate(product, quantity, destination)}
          />
          <ConditionReports
            product={product}
            onReported={(condition, caseId) =>
              setFeedback(reportedFeedback(product, condition, caseId))
            }
          />
        </div>
      )}
      {isRealMode && (
        <>
          <AdjustmentPanel key={product?.sku} item={changed ? undefined : product} />
          <ReceivingPanel />
          <PickingPanel />
        </>
      )}

      <ActivityTable />

      {manualEntryOpen && (
        <ManualSkuModal
          onClose={() => setManualEntryOpen(false)}
          onIdentified={(match) => {
            select(match)
            setManualEntryOpen(false)
          }}
        />
      )}
      {feedback && (
        <WarehouseConfirmModal
          {...feedback}
          backLabel="Back to Scan"
          onClose={() => setFeedback(null)}
        />
      )}
    </>
  )
}
