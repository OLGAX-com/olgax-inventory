import { useEffect, useRef, useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { ManualSkuModal, WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import { identifyProduct, parseScannedPayload, suggestSkuFromBarcode } from '../data/stockLookup'
import { AdjustmentPanel, PickingPanel, ReceivingPanel } from '../components/StaffOperations'
import type { WarehouseProduct } from '../data/warehouseStaffStore'

type DetectedBarcode = { rawValue?: string }
type BarcodeDetectorInstance = { detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]> }
type BarcodeDetectorConstructor = new (options?: { formats?: string[] }) => BarcodeDetectorInstance

const SUPPORTED_BARCODE_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'qr_code',
  'itf',
]

const STANDARD_ZONE_OPTIONS = [
  { code: 'ZONE-A', name: 'Zone A · Fruits & Vegetables', category: 'Fruits & Vegetables' },
  { code: 'ZONE-B', name: 'Zone B · Meat & Seafood', category: 'Meat & Seafood' },
  { code: 'ZONE-C', name: 'Zone C · Grocery & Dry Products', category: 'Grocery & Dry Products' },
  {
    code: 'ZONE-D',
    name: 'Zone D · Dairy & Chilled Products',
    category: 'Dairy & Chilled Products',
  },
  { code: 'ZONE-E', name: 'Zone E · Frozen Products', category: 'Frozen Products' },
  { code: 'ZONE-F', name: 'Zone F · Bakery & Prepared Food', category: 'Bakery & Prepared Food' },
  { code: 'ZONE-G', name: 'Zone G · Beverages', category: 'Beverages' },
  { code: 'ZONE-H', name: 'Zone H · Personal Care & Health', category: 'Personal Care & Health' },
  { code: 'ZONE-I', name: 'Zone I · Household Products', category: 'Household Products' },
  { code: 'ZONE-J', name: 'Zone J · Other Products', category: 'Other Products' },
]

function getBarcodeDetectorConstructor(): BarcodeDetectorConstructor | undefined {
  return (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector
}

export function Scan({ initialSku = '' }: { initialSku?: string }) {
  const {
    products,
    activities,
    exceptions,
    updateStock,
    addScannedProduct,
    addException,
    shelfLocations = [],
    zones = [],
    isRealMode,
    live,
  } = useWarehouseStaff()
  const initial = products.find((item) => item.sku === initialSku)
  const [selectedSku, setSelectedSku] = useState(initial?.sku ?? (isRealMode ? '' : 'SKU-R25'))
  const [snapshot, setSnapshot] = useState<WarehouseProduct | undefined>(initial)
  const [barcodeInput, setBarcodeInput] = useState('')
  const [quantityInput, setQuantityInput] = useState(
    initial ? String(initial.stock) : isRealMode ? '' : '80',
  )
  const [expiryInput, setExpiryInput] = useState(
    initial?.expiry ?? (isRealMode ? '' : '2027-02-28'),
  )
  const [destBin, setDestBin] = useState(isRealMode ? '' : (initial?.bin ?? 'Bin A01'))
  const [affected, setAffected] = useState('')
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraStatus, setCameraStatus] = useState('')
  const [scannerMode, setScannerMode] = useState<'camera' | 'barcode'>('camera')
  const [manualSkuModalOpen, setManualSkuModalOpen] = useState(false)
  const [newProductOpen, setNewProductOpen] = useState(false)
  const [newBarcode, setNewBarcode] = useState('')
  const [newSku, setNewSku] = useState('')
  const [newName, setNewName] = useState('')
  const [newCategory, setNewCategory] = useState('')
  const [newSupplier, setNewSupplier] = useState('')
  const [newZoneCode, setNewZoneCode] = useState('ZONE-C')
  const [newLocationCode, setNewLocationCode] = useState('')
  const [newStockQty, setNewStockQty] = useState('1')
  const [newReorderLevel, setNewReorderLevel] = useState('25')
  const [newBatchNumber, setNewBatchNumber] = useState('')
  const [newExpiryDate, setNewExpiryDate] = useState('')
  const [newUnitPrice, setNewUnitPrice] = useState('0')
  const [savingScannedProduct, setSavingScannedProduct] = useState(false)
  const [scanAddError, setScanAddError] = useState('')
  const [feedbackModal, setFeedbackModal] = useState<{
    title: string
    badgeText: string
    description: string
    summaryTitle: string
    details: React.ReactNode
    backLabel: string
    tone: 'green' | 'red' | 'amber' | 'blue'
  } | null>(null)
  const [errorMessage, setErrorMessage] = useState('')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanTimerRef = useRef<number | null>(null)
  const barcodeInputRef = useRef<HTMLInputElement | null>(null)
  const imageInputRef = useRef<HTMLInputElement | null>(null)

  const activeProduct = isRealMode
    ? snapshot
    : products.find((p) => p.sku === selectedSku) || products[0]
  const changed =
    isRealMode &&
    activeProduct &&
    products.find((p) => p.sku === activeProduct.sku)?.version !== activeProduct.version
  const availableZones = zones.length > 0 ? zones : STANDARD_ZONE_OPTIONS
  const zoneShelves = shelfLocations.filter(
    (s) => s.zoneCode === newZoneCode && s.status !== 'Unavailable / Maintenance',
  )

  function stopCamera() {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current)
      scanTimerRef.current = null
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop()
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraActive(false)
  }

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) window.clearInterval(scanTimerRef.current)
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) track.stop()
      }
    }
  }, [])

  function openNewScannedProductForm(rawTerm: string) {
    const parsed = parseScannedPayload(rawTerm)
    const fallbackZone = availableZones[0]?.code ?? 'ZONE-C'
    const resolvedZone =
      parsed.zoneCode && availableZones.some((z) => z.code === parsed.zoneCode)
        ? parsed.zoneCode
        : newZoneCode || fallbackZone
    const matchedZoneObj = availableZones.find((z) => z.code === resolvedZone)
    setNewBarcode(parsed.barcode)
    setNewSku(parsed.sku ?? suggestSkuFromBarcode(parsed.barcode))
    setNewName(parsed.name ?? '')
    setNewCategory(parsed.category ?? matchedZoneObj?.category ?? '')
    setNewSupplier(parsed.supplier ?? '')
    setNewZoneCode(resolvedZone)
    setNewLocationCode('')
    setNewStockQty(parsed.stockQty !== undefined ? String(parsed.stockQty) : '1')
    setNewReorderLevel('25')
    setNewBatchNumber(parsed.batchNumber ?? '')
    setNewExpiryDate(parsed.expiryDate ?? '')
    setNewUnitPrice(parsed.unitPriceLkr !== undefined ? String(parsed.unitPriceLkr) : '0')
    setScanAddError('')
    setNewProductOpen(true)
  }

  function choose(product: WarehouseProduct) {
    setSnapshot(product)
    setSelectedSku(product.sku)
    setQuantityInput(String(product.stock))
    setExpiryInput(product.expiry)
    setDestBin(isRealMode ? '' : product.bin)
    setAffected('')
    setErrorMessage('')
    setScanAddError('')
    setNewProductOpen(false)
    setBarcodeInput('')
  }

  function processScannedCode(rawValue: string) {
    const parsed = parseScannedPayload(rawValue)
    const term = parsed.lookupCode.trim()
    if (!term) return
    setBarcodeInput(term)
    const match = isRealMode
      ? identifyProduct(products, term)
      : products.find(
          (p) =>
            p.barcode === term ||
            p.sku.toLowerCase() === term.toLowerCase() ||
            p.name.toLowerCase().includes(term.toLowerCase()),
        )
    if (match) {
      choose(match)
      setFeedbackModal({
        title: 'Product identified successfully!',
        badgeText: 'PRODUCT VERIFIED',
        description: isRealMode
          ? 'Matched ' + match.name + ' in warehouse inventory.'
          : `Verified ${match.name} in Central Warehouse sample catalog.`,
        summaryTitle: 'PRODUCT SPECIFICATION',
        details: (
          <>
            <div className="ws-modal-item-row">
              <span style={{ color: 'var(--ws-muted)' }}>Product</span>
              <strong>{match.name}</strong>
            </div>
            <div className="ws-modal-item-row">
              <span style={{ color: 'var(--ws-muted)' }}>SKU / Barcode</span>
              <strong>
                {match.sku} · {match.barcode}
              </strong>
            </div>
            <div className="ws-modal-item-row">
              <span style={{ color: 'var(--ws-muted)' }}>Current Stock</span>
              <strong>{match.stock} units</strong>
            </div>
            <div className="ws-modal-item-row">
              <span style={{ color: 'var(--ws-muted)' }}>Storage Location</span>
              <strong>
                {match.zoneEmoji} {match.zone} / {match.bin}
              </strong>
            </div>
          </>
        ),
        backLabel: 'Back to Scan',
        tone: 'green',
      })
    } else {
      if (isRealMode) setSnapshot(undefined)
      setErrorMessage('No unique inventory match. Check the SKU or barcode.')
      openNewScannedProductForm(rawValue)
    }
  }

  function handleIdentify() {
    processScannedCode(barcodeInput)
  }

  async function toggleCamera() {
    if (cameraActive) {
      stopCamera()
      setCameraStatus('')
      return
    }
    setCameraStatus('')
    setScannerMode('camera')
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraStatus(
        'Camera access is not available in this browser. Upload a barcode image or enter the code below.',
      )
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      })
      streamRef.current = stream
      setCameraActive(true)

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          void videoRef.current.play().catch(() => {})
        }
      }, 0)

      const Detector = getBarcodeDetectorConstructor()
      if (!Detector) {
        setCameraStatus(
          'Camera preview active. Auto-decode requires Chromium BarcodeDetector; type or paste scanned digits below.',
        )
        return
      }
      const detector = new Detector({ formats: SUPPORTED_BARCODE_FORMATS })
      setCameraStatus('Live scanner ready — hold the barcode steady inside the frame.')
      scanTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current
        if (!video || video.readyState < 2) return
        try {
          const hits = await detector.detect(video)
          const value = hits.find((h) => h.rawValue && h.rawValue.trim())?.rawValue?.trim()
          if (value) {
            stopCamera()
            setCameraStatus(`Scanned code: ${value}`)
            processScannedCode(value)
          }
        } catch {
          // Ignore single-frame decode errors while camera focuses.
        }
      }, 350)
    } catch {
      stopCamera()
      setCameraStatus(
        'Camera permission denied or no camera device detected. You can upload a barcode image or enter the SKU/barcode below.',
      )
    }
  }

  async function handleBarcodeImageUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const Detector = getBarcodeDetectorConstructor()
    if (!Detector) {
      setCameraStatus(
        'Barcode image decoding requires a browser with BarcodeDetector support (Chrome or Edge). Enter the code manually below.',
      )
      return
    }
    try {
      const bitmap = await createImageBitmap(file)
      const detector = new Detector({ formats: SUPPORTED_BARCODE_FORMATS })
      const hits = await detector.detect(bitmap)
      bitmap.close?.()
      const value = hits.find((h) => h.rawValue && h.rawValue.trim())?.rawValue?.trim()
      if (!value) {
        setCameraStatus(
          'No readable barcode or QR code was found in that image. Try a clearer photo or enter the code manually.',
        )
        return
      }
      setCameraStatus(`Read barcode from image: ${value}`)
      processScannedCode(value)
    } catch {
      setCameraStatus(
        'Unable to read that image file. Try a clear PNG or JPEG photo of the barcode.',
      )
    }
  }

  async function handleAddScannedProduct(event: React.FormEvent) {
    event.preventDefault()
    const sku = newSku.trim().toUpperCase()
    const barcode = newBarcode.trim()
    const name = newName.trim()
    const stockQty = Number(newStockQty)
    const reorderLevel = Number(newReorderLevel)
    const unitPriceLkr = Number(newUnitPrice || '0')

    if (!sku || !barcode || !name) {
      setScanAddError('SKU, barcode, and product name are required.')
      return
    }
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      setScanAddError('Initial stock quantity must be zero or a positive whole number.')
      return
    }
    if (!Number.isInteger(reorderLevel) || reorderLevel < 0) {
      setScanAddError('Reorder level must be zero or a positive whole number.')
      return
    }
    if (!Number.isFinite(unitPriceLkr) || unitPriceLkr < 0) {
      setScanAddError('Unit price must be zero or greater.')
      return
    }

    setScanAddError('')
    setSavingScannedProduct(true)
    try {
      const created = await addScannedProduct({
        sku,
        barcode,
        name,
        category: newCategory.trim() || undefined,
        supplier: newSupplier.trim() || undefined,
        zoneCode: newZoneCode,
        locationCode: newLocationCode || undefined,
        stockQty,
        reorderLevel,
        batchNumber: newBatchNumber.trim() || undefined,
        expiryDate: newExpiryDate.trim() || undefined,
        unitPriceLkr,
      })
      if (created) {
        choose(created)
        setFeedbackModal({
          title: 'Product added to inventory!',
          badgeText: 'SCANNED PRODUCT SAVED',
          description: isRealMode
            ? `${created.name} is now recorded in PostgreSQL and visible on the Warehouse Inventory page.`
            : `${created.name} has been added to Warehouse Inventory.`,
          summaryTitle: 'NEW INVENTORY RECORD',
          details: (
            <>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Product</span>
                <strong>{created.name}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>SKU / Barcode</span>
                <strong>
                  {created.sku} · {created.barcode}
                </strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Initial Stock</span>
                <strong>{created.stock} units</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Storage Location</span>
                <strong>
                  {created.zoneEmoji} {created.zone} / {created.bin}
                </strong>
              </div>
            </>
          ),
          backLabel: 'Back to Scan',
          tone: 'green',
        })
      }
    } catch (err) {
      setScanAddError(err instanceof Error ? err.message : 'Unable to save scanned product.')
    } finally {
      setSavingScannedProduct(false)
    }
  }

  async function handleStockUpdate() {
    if (!activeProduct || changed) return
    const qty = Number(quantityInput)
    if (!quantityInput.trim() || !Number.isInteger(qty) || qty < 0) {
      setErrorMessage('Enter a stock balance of zero or more whole units.')
      return
    }
    setErrorMessage('')
    if (
      (await updateStock(activeProduct.sku, qty, destBin || undefined, activeProduct.version)) ===
      false
    )
      return
    if (isRealMode) setSnapshot(undefined)
    setFeedbackModal({
      title: isRealMode ? 'Stock updated' : 'Stock received successfully!',
      badgeText: isRealMode ? 'STOCK UPDATE SAVED' : 'STOCK RECEIPT SAVED',
      description: isRealMode
        ? 'The recorded stock balance has been updated.'
        : 'The inbound receipt has been recorded for Central Warehouse. Verify the destination bin before putaway.',
      summaryTitle: isRealMode ? 'STOCK SUMMARY' : 'STOCK RECEIPT SUMMARY',
      details: (
        <>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Product</span>
            <strong>{activeProduct.name}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span>{isRealMode ? 'Stock balance' : 'Received Stock'}</span>
            <strong>{qty} units</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Batch Reference</span>
            <strong>{activeProduct.batch}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Destination Bin</span>
            <strong>{destBin || activeProduct.bin || '—'}</strong>
          </div>
        </>
      ),
      backLabel: 'Back to Scan',
      tone: 'green',
    })
  }

  async function handleReport(type: 'Damaged' | 'Expired' | 'Near Expiry') {
    if (!activeProduct || changed) return
    if (isRealMode && (!Number.isInteger(Number(affected)) || Number(affected) <= 0)) {
      return setErrorMessage('Enter the affected quantity before reporting.')
    }
    const id = await addException({
      sku: activeProduct.sku,
      product: activeProduct.name,
      type,
      source: 'Stored stock',
      qty: isRealMode ? Number(affected) : 2,
      batch: activeProduct.batch,
      note: `Reported from Scan Products page for ${activeProduct.name}`,
      location: `${activeProduct.zone} / ${activeProduct.bin}`,
    })
    if (!id) return
    setAffected('')
    setErrorMessage('')
    setFeedbackModal({
      title: `${type} report sent!`,
      badgeText: `${type.toUpperCase()} FLAGGED`,
      description:
        'The exception has been dispatched to the Warehouse Manager. Quarantine affected units in holding area.',
      summaryTitle: 'EXCEPTION DETAILS',
      details: (
        <>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Case Reference</span>
            <strong>{id}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Item</span>
            <strong>{activeProduct.name}</strong>
          </div>
          <div className="ws-modal-item-row">
            <span style={{ color: 'var(--ws-muted)' }}>Condition Flag</span>
            <strong>{type}</strong>
          </div>
        </>
      ),
      backLabel: 'Back to Scan',
      tone: type === 'Damaged' || type === 'Expired' ? 'red' : 'amber',
    })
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
        {/* Left: Barcode Scanner Workspace (Figma 575:2549) */}
        <WarehouseStaffPanel
          title="Scan barcode or QR code"
          description="Scan received cartons or stored products using your device camera or barcode reader."
        >
          <div className="ws-scanner-modes">
            <button
              type="button"
              className={scannerMode === 'camera' ? 'active' : ''}
              onClick={() => setScannerMode('camera')}
            >
              ▣ &nbsp; Camera Scan
            </button>
            <button
              type="button"
              className={scannerMode === 'barcode' ? 'active' : ''}
              onClick={() => {
                stopCamera()
                setScannerMode('barcode')
                window.setTimeout(() => barcodeInputRef.current?.focus(), 0)
              }}
            >
              ⌕ &nbsp; Enter Barcode
            </button>
          </div>

          {scannerMode === 'camera' && (
            <div className={`ws-viewfinder-box ${cameraActive ? 'ws-camera-active' : ''}`}>
              {cameraActive && (
                <video ref={videoRef} autoPlay playsInline muted className="ws-camera-video" />
              )}
              {cameraActive && <div className="ws-laser-line" />}
              <div className="ws-viewfinder-reticle">
                <div className="ws-corner-tl" />
                <div className="ws-corner-tr" />
                <div className="ws-corner-bl" />
                <div className="ws-corner-br" />
                {!cameraActive && (
                  <svg
                    className="ws-barcode-svg"
                    viewBox="0 0 180 68"
                    width="172"
                    height="66"
                    aria-hidden="true"
                  >
                    <rect x="6" y="4" width="5" height="60" rx="1" fill="currentColor" />
                    <rect x="14" y="4" width="2" height="60" rx="1" fill="currentColor" />
                    <rect x="20" y="4" width="6" height="60" rx="1" fill="currentColor" />
                    <rect x="30" y="4" width="3" height="60" rx="1" fill="currentColor" />
                    <rect x="37" y="4" width="2" height="60" rx="1" fill="currentColor" />
                    <rect x="43" y="4" width="7" height="60" rx="1" fill="currentColor" />
                    <rect x="54" y="4" width="3" height="60" rx="1" fill="currentColor" />
                    <rect x="61" y="4" width="5" height="60" rx="1" fill="currentColor" />
                    <rect x="70" y="4" width="2" height="60" rx="1" fill="currentColor" />
                    <rect x="76" y="4" width="4" height="60" rx="1" fill="currentColor" />
                    <rect x="85" y="4" width="7" height="60" rx="1" fill="currentColor" />
                    <rect x="96" y="4" width="2" height="60" rx="1" fill="currentColor" />
                    <rect x="102" y="4" width="5" height="60" rx="1" fill="currentColor" />
                    <rect x="111" y="4" width="3" height="60" rx="1" fill="currentColor" />
                    <rect x="118" y="4" width="6" height="60" rx="1" fill="currentColor" />
                    <rect x="128" y="4" width="2" height="60" rx="1" fill="currentColor" />
                    <rect x="134" y="4" width="4" height="60" rx="1" fill="currentColor" />
                    <rect x="142" y="4" width="7" height="60" rx="1" fill="currentColor" />
                    <rect x="153" y="4" width="3" height="60" rx="1" fill="currentColor" />
                    <rect x="160" y="4" width="2" height="60" rx="1" fill="currentColor" />
                    <rect x="166" y="4" width="6" height="60" rx="1" fill="currentColor" />
                  </svg>
                )}
              </div>
              <span className="ws-viewfinder-hint">
                {cameraActive
                  ? 'Scanning active... hold barcode steady'
                  : 'Center the barcode inside the frame'}
              </span>
            </div>
          )}

          <div className="ws-scan-actions">
            <button
              type="button"
              className={cameraActive ? 'ws-btn-secondary' : 'ws-btn-primary'}
              style={{ flex: 1 }}
              onClick={() => {
                void toggleCamera()
              }}
            >
              ▣ &nbsp; {cameraActive ? 'Stop Camera' : 'Start Camera'}
            </button>
            <button
              type="button"
              className="ws-btn-secondary"
              style={{ flex: 1 }}
              onClick={() => setManualSkuModalOpen(true)}
            >
              ⌕ &nbsp; Enter SKU / Barcode
            </button>
          </div>

          <div className="ws-camera-footer-note">
            <span>Camera permission required for live scanning.</span>
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                void handleBarcodeImageUpload(e)
              }}
            />
            <button
              type="button"
              className="ws-btn-secondary"
              style={{ padding: '4px 10px', fontSize: '11px' }}
              onClick={() => imageInputRef.current?.click()}
            >
              Scan from Image
            </button>
          </div>

          {cameraStatus && (
            <p
              role="status"
              style={{
                fontSize: '12px',
                color: 'var(--ws-muted)',
                marginTop: '8px',
                marginBottom: 0,
              }}
            >
              {cameraStatus}
            </p>
          )}

          <div className="ws-barcode-input-row">
            <input
              ref={barcodeInputRef}
              value={barcodeInput}
              onChange={(e) => {
                setBarcodeInput(e.target.value)
                if (isRealMode) setSnapshot(undefined)
              }}
              onKeyDown={(e) => e.key === 'Enter' && handleIdentify()}
              placeholder={isRealMode ? 'SKU or barcode' : 'e.g. 4790123456796 or SKU-R25'}
              aria-label="Barcode input"
            />
            <button type="button" className="ws-btn-primary" onClick={handleIdentify}>
              Identify Product
            </button>
          </div>

          {errorMessage && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                flexWrap: 'wrap',
                marginTop: '8px',
              }}
            >
              <p role="alert" style={{ color: 'var(--ws-red)', margin: 0 }}>
                {errorMessage}
              </p>
              <button
                type="button"
                className="ws-btn-secondary"
                style={{ padding: '5px 10px', fontSize: '11px' }}
                onClick={() => openNewScannedProductForm(barcodeInput || newBarcode)}
              >
                + Register Scanned Product
              </button>
            </div>
          )}
        </WarehouseStaffPanel>

        {/* Right: Scanned Product Details (Figma 575:2549) */}
        <WarehouseStaffPanel
          title="Scanned product details"
          description={isRealMode ? 'Warehouse catalog' : 'Central Warehouse sample catalog'}
        >
          {!activeProduct ? (
            <p>
              {products.length
                ? 'Identify a product to see its stock and location.'
                : 'No stock records available.'}
            </p>
          ) : (
            <>
              <div className="ws-product-hero">
                <div className="ws-product-hero-info">
                  <div className="ws-product-hero-icon">{activeProduct.zoneEmoji}</div>
                  <div>
                    <strong>{activeProduct.name}</strong>
                    <small>
                      {activeProduct.sku} · {activeProduct.category}
                    </small>
                  </div>
                </div>
                <span className="ws-pill ws-pill--green">✓ Verified</span>
              </div>

              <div className="ws-kv-row">
                <small>BARCODE</small>
                <strong>{activeProduct.barcode}</strong>
              </div>
              <div className="ws-kv-row">
                <small>SUPPLIER</small>
                <strong>{activeProduct.supplier}</strong>
              </div>
              <div className="ws-kv-row">
                <small>CURRENT STOCK</small>
                <strong>{activeProduct.stock} units</strong>
              </div>
              <div className="ws-kv-row">
                <small>BATCH NUMBER</small>
                <strong>{activeProduct.batch}</strong>
              </div>
              <div className="ws-kv-row">
                <small>EXPIRY DATE</small>
                <strong>{activeProduct.expiry}</strong>
              </div>
              <div className="ws-kv-row">
                <small>ASSIGNED BIN</small>
                <strong>
                  {activeProduct.zoneEmoji} {activeProduct.zone} / {activeProduct.bin}
                </strong>
              </div>

              <div
                style={{
                  marginTop: '14px',
                  padding: '10px 14px',
                  borderRadius: '8px',
                  background: 'var(--ws-green-light)',
                  color: 'var(--ws-green)',
                  fontSize: '11px',
                  fontWeight: 600,
                }}
              >
                {isRealMode ? activeProduct.status : '✓ Product verified — ready for putaway'}
              </div>
            </>
          )}
        </WarehouseStaffPanel>
      </div>

      {newProductOpen && (
        <WarehouseStaffPanel
          title="Add scanned product to inventory"
          description="Register a newly scanned product directly into Warehouse Inventory and assign its storage zone."
          extra={
            <button
              type="button"
              className="ws-btn-secondary"
              onClick={() => setNewProductOpen(false)}
            >
              Close
            </button>
          }
        >
          <form
            className="ws-form-grid"
            onSubmit={(e) => {
              void handleAddScannedProduct(e)
            }}
          >
            <label>
              SCANNED BARCODE *
              <input
                required
                value={newBarcode}
                onChange={(e) => setNewBarcode(e.target.value)}
                placeholder="Barcode digits"
              />
            </label>
            <label>
              SKU CODE *
              <input
                required
                value={newSku}
                onChange={(e) => setNewSku(e.target.value)}
                placeholder="e.g. SKU-456999"
              />
            </label>
            <label className="ws-col-full">
              PRODUCT NAME *
              <input
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Enter scanned product name"
              />
            </label>
            <label>
              STORAGE ZONE *
              <select
                value={newZoneCode}
                onChange={(e) => {
                  const nextZone = e.target.value
                  setNewZoneCode(nextZone)
                  setNewLocationCode('')
                  const matchZone = availableZones.find((z) => z.code === nextZone)
                  if (matchZone && !newCategory) setNewCategory(matchZone.category)
                }}
              >
                {availableZones.map((z) => (
                  <option key={z.code} value={z.code}>
                    {z.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              SHELF LOCATION (OPTIONAL)
              <select value={newLocationCode} onChange={(e) => setNewLocationCode(e.target.value)}>
                <option value="">Receiving / Staging (Awaiting Putaway)</option>
                {zoneShelves.map((s) => (
                  <option key={s.id} value={s.locationCode}>
                    {s.locationCode} · {s.bin} ({s.status})
                  </option>
                ))}
              </select>
            </label>
            <label>
              CATEGORY
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Product category"
              />
            </label>
            <label>
              SUPPLIER
              <input
                value={newSupplier}
                onChange={(e) => setNewSupplier(e.target.value)}
                placeholder="Supplier name"
              />
            </label>
            <label>
              INITIAL STOCK QUANTITY *
              <input
                type="number"
                min="0"
                required
                value={newStockQty}
                onChange={(e) => setNewStockQty(e.target.value)}
              />
            </label>
            <label>
              UNIT PRICE (LKR)
              <input
                type="number"
                min="0"
                step="0.01"
                value={newUnitPrice}
                onChange={(e) => setNewUnitPrice(e.target.value)}
              />
            </label>
            <label>
              BATCH NUMBER
              <input
                value={newBatchNumber}
                onChange={(e) => setNewBatchNumber(e.target.value)}
                placeholder="Optional batch ref"
              />
            </label>
            <label>
              EXPIRY DATE
              <input
                type="date"
                value={newExpiryDate}
                onChange={(e) => setNewExpiryDate(e.target.value)}
              />
            </label>
            <label>
              REORDER LEVEL
              <input
                type="number"
                min="0"
                value={newReorderLevel}
                onChange={(e) => setNewReorderLevel(e.target.value)}
              />
            </label>
            {scanAddError && (
              <p role="alert" className="ws-col-full" style={{ color: 'var(--ws-red)', margin: 0 }}>
                {scanAddError}
              </p>
            )}
            <div
              className="ws-col-full"
              style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}
            >
              <button
                type="button"
                className="ws-btn-secondary"
                onClick={() => setNewProductOpen(false)}
              >
                Cancel
              </button>
              <button type="submit" className="ws-btn-primary" disabled={savingScannedProduct}>
                {savingScannedProduct ? 'Adding Product…' : 'Add Product to Inventory'}
              </button>
            </div>
          </form>
        </WarehouseStaffPanel>
      )}

      {changed && (
        <p role="alert">Stock changed. Identify the product again to review its new balance.</p>
      )}
      {activeProduct && !changed && (
        <div className="ws-grid-2">
          {/* Receive & Update Stock Form */}
          <WarehouseStaffPanel
            title={isRealMode ? 'Stock balance & putaway' : 'Receive & update warehouse stock'}
            description={
              isRealMode
                ? 'Enter the resulting balance. Record deliveries under Receive inbound goods.'
                : 'Confirm physical stock count after scanning the shipment.'
            }
          >
            <div className="ws-form-grid">
              <label>
                CURRENT COUNT
                <input value={`${activeProduct.stock} units`} readOnly />
              </label>
              <label>
                {isRealMode ? 'NEW STOCK BALANCE' : 'RECEIVED QUANTITY'}
                <input
                  type="number"
                  min="0"
                  value={quantityInput}
                  onChange={(e) => setQuantityInput(e.target.value)}
                />
              </label>
              <label className="ws-col-full">
                EXPIRY DATE *
                <input
                  type="date"
                  value={expiryInput}
                  readOnly={isRealMode}
                  onChange={(e) => setExpiryInput(e.target.value)}
                />
              </label>
              <label className="ws-col-full">
                DESTINATION BIN
                <select value={destBin} onChange={(e) => setDestBin(e.target.value)}>
                  {isRealMode && <option value="">Keep current location</option>}
                  {isRealMode ? (
                    shelfLocations
                      .filter((s) => s.status !== 'Unavailable / Maintenance')
                      .map((s) => (
                        <option key={s.id} value={s.locationCode}>
                          {s.zoneName} / Rack {s.rack} / {s.bin} ({s.locationCode} · {s.status})
                        </option>
                      ))
                  ) : (
                    <>
                      <option value="Bin A01">
                        Zone A / Rack 01 / Bin A01 (Fruits & Vegetables – Fresh Produce)
                      </option>
                      <option value="Bin B01">
                        Zone B / Rack 01 / Bin B01 (Meat & Seafood – Cold Storage)
                      </option>
                      <option value="Bin C01">
                        Zone C / Rack 01 / Bin C01 (Grocery & Dry Products – Dry Storage)
                      </option>
                      <option value="Bin D02">
                        Zone D / Rack 02 / Bin D02 (Dairy & Chilled Products – Chilled Storage)
                      </option>
                      <option value="Bin E01">
                        Zone E / Rack 01 / Bin E01 (Frozen Products – Freezer)
                      </option>
                      <option value="Bin F01">
                        Zone F / Rack 01 / Bin F01 (Bakery & Prepared Food – Bakery Storage)
                      </option>
                      <option value="Bin G01">
                        Zone G / Rack 01 / Bin G01 (Beverages – Dry / Chilled)
                      </option>
                      <option value="Bin H01">
                        Zone H / Rack 01 / Bin H01 (Personal Care & Health – General Storage)
                      </option>
                      <option value="Bin I01">
                        Zone I / Rack 01 / Bin I01 (Household Products – General Storage)
                      </option>
                      <option value="Bin J01">
                        Zone J / Rack 01 / Bin J01 (Other Products – General Storage)
                      </option>
                    </>
                  )}
                </select>
              </label>
            </div>

            <div className="ws-info-box" style={{ marginTop: '16px' }}>
              <span>ℹ</span>
              <div>
                <strong>Expiry monitoring</strong>
                <p>Alert the warehouse manager when batch shelf life drops below 30 days.</p>
              </div>
            </div>

            <button
              type="button"
              className="ws-btn-primary ws-btn-wide"
              style={{ marginTop: '16px', minHeight: '44px' }}
              disabled={
                isRealMode &&
                (activeProduct.status === 'Quarantined' ||
                  !quantityInput.trim() ||
                  (!destBin && Number(quantityInput) === activeProduct.stock))
              }
              onClick={handleStockUpdate}
            >
              {isRealMode ? 'Confirm stock update' : '✓ Confirm Stock Receipt'}
            </button>
          </WarehouseStaffPanel>

          {/* Product Condition Reports */}
          <WarehouseStaffPanel
            title="Product condition reports"
            description="Flag damaged, expired or near-expiry goods for manager action."
          >
            {isRealMode && (
              <div className="ws-form-grid">
                <label>
                  Affected units
                  <input
                    type="number"
                    min="1"
                    value={affected}
                    onChange={(e) => setAffected(e.target.value)}
                  />
                </label>
              </div>
            )}
            <div className="ws-action-list">
              <button
                type="button"
                className="ws-action-btn"
                onClick={() => handleReport('Damaged')}
              >
                <div
                  className="ws-action-icon-wrap"
                  style={{ background: 'var(--ws-red-light)', color: 'var(--ws-red)' }}
                >
                  !
                </div>
                <div className="ws-action-text">
                  <strong>Damaged Product</strong>
                  <small>Broken packaging, leakage or torn sack</small>
                </div>
                <span
                  className="ws-btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '11px' }}
                >
                  Report Damage →
                </span>
              </button>

              <button
                type="button"
                className="ws-action-btn"
                onClick={() => handleReport('Expired')}
              >
                <div
                  className="ws-action-icon-wrap"
                  style={{ background: 'var(--ws-red-light)', color: 'var(--ws-red)' }}
                >
                  ×
                </div>
                <div className="ws-action-text">
                  <strong>Expired Product</strong>
                  <small>Expired stock must be quarantined immediately</small>
                </div>
                <span
                  className="ws-btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '11px' }}
                >
                  Report Expiry →
                </span>
              </button>

              <button
                type="button"
                className="ws-action-btn"
                onClick={() => handleReport('Near Expiry')}
              >
                <div
                  className="ws-action-icon-wrap"
                  style={{ background: 'var(--ws-amber-light)', color: 'var(--ws-amber)' }}
                >
                  ⌛
                </div>
                <div className="ws-action-text">
                  <strong>Near-Expiry Product</strong>
                  <small>Stock nearing shelf-life warning threshold</small>
                </div>
                <span
                  className="ws-btn-secondary"
                  style={{ padding: '6px 12px', fontSize: '11px' }}
                >
                  Flag for Review →
                </span>
              </button>
            </div>

            <div className="ws-info-box" style={{ marginTop: '16px' }}>
              <span>◈</span>
              <div>
                <strong>Expiry alerts to Warehouse Manager</strong>
                <p>1. Scan product and verify batch expiry date.</p>
                <p>2. Record stock receipt with exact destination bin.</p>
                <p>
                  {isRealMode
                    ? '3. Report the affected quantity for manager review.'
                    : '3. Automatic alerts trigger if expiration is within critical window.'}
                </p>
              </div>
            </div>
          </WarehouseStaffPanel>
        </div>
      )}
      {isRealMode && (
        <>
          <AdjustmentPanel key={activeProduct?.sku} item={changed ? undefined : activeProduct} />
          <ReceivingPanel />
          <PickingPanel />
        </>
      )}

      {/* Recent Scans Table */}
      <WarehouseStaffPanel
        title={isRealMode ? 'Warehouse activity' : 'Recent warehouse scans & movements'}
        description={
          isRealMode ? 'Your recent activity' : 'Latest scanned items at Central Warehouse'
        }
      >
        <div className="ws-table-container">
          <table className="ws-table">
            <thead>
              <tr>
                <th>{isRealMode ? 'DETAIL / REFERENCE' : 'PRODUCT / SKU'}</th>
                <th>{isRealMode ? 'ACTIVITY' : 'SCAN TYPE'}</th>
                {!isRealMode && <th>QUANTITY</th>}
                <th>LOCATION</th>
                <th>TIME</th>
                <th>STATUS</th>
              </tr>
            </thead>
            <tbody>
              {!activities.length && (
                <tr>
                  <td colSpan={5}>No recorded movements.</td>
                </tr>
              )}
              {activities.map((a) => (
                <tr key={a.id}>
                  <td>
                    <strong>
                      {a.product} · {a.sku}
                    </strong>
                  </td>
                  <td>{a.action}</td>
                  {!isRealMode && <td>{a.qty} units</td>}
                  <td>{a.location}</td>
                  <td>{a.time}</td>
                  <td>
                    <span
                      className={`ws-pill ${
                        a.status === 'Verified' || a.status === 'Scanned' || a.status === 'Received'
                          ? 'ws-pill--green'
                          : a.status === 'Flagged'
                            ? 'ws-pill--red'
                            : 'ws-pill--blue'
                      }`}
                    >
                      {a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </WarehouseStaffPanel>

      {/* Modals */}
      {manualSkuModalOpen && (
        <ManualSkuModal
          onClose={() => setManualSkuModalOpen(false)}
          onIdentified={(prod) => {
            choose(prod)
            setManualSkuModalOpen(false)
          }}
        />
      )}

      {feedbackModal && (
        <WarehouseConfirmModal
          title={feedbackModal.title}
          badgeText={feedbackModal.badgeText}
          description={feedbackModal.description}
          summaryTitle={feedbackModal.summaryTitle}
          details={feedbackModal.details}
          backLabel={feedbackModal.backLabel}
          onClose={() => setFeedbackModal(null)}
          tone={feedbackModal.tone}
        />
      )}
    </>
  )
}
