import { useEffect, useRef, useState } from 'react'
import {
  WarehouseStaffTitle,
  WarehouseStaffMetrics,
  WarehouseStaffPanel,
} from '../components/WarehouseStaffChrome'
import { WarehouseConfirmModal } from '../components/WarehouseStaffPopups'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import {
  WAREHOUSE_DEPARTMENTS,
  classifyProductDepartmentAndZone,
  getProductNameCatalogSuggestions,
  identifyProduct,
  parseScannedPayload,
  pickAvailableShelfForZone,
  resolveScannedProductByName,
  resolveScannedProductMetadata,
  type ProductNameSuggestion,
  type WarehouseDepartment,
} from '../data/stockLookup'
import { AdjustmentPanel, PickingPanel, ReceivingPanel } from '../components/StaffOperations'
import type { WarehouseProduct } from '../data/warehouseStaffStore'
import {
  formatInventoryAddedDateTime,
  notifyWarehouseInventoryUpdated,
  pushDemoProductHistoryEntry,
  pushDemoScannedInventorySync,
  saveScannedProductSpecs,
} from '../../warehouse/data/expiryRulesAndSpecs'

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
  { code: 'ZONE-A', name: 'Zone A · Fruits & Vegetables', category: 'Fruits & Vegetables', department: 'Vegetable & Fresh Foods' as WarehouseDepartment },
  { code: 'ZONE-B', name: 'Zone B · Meat & Seafood', category: 'Meat & Seafood', department: 'Meat & Seafood' as WarehouseDepartment },
  { code: 'ZONE-C', name: 'Zone C · Grocery & Dry Products', category: 'Grocery & Dry Products', department: 'Dry department' as WarehouseDepartment },
  { code: 'ZONE-D', name: 'Zone D · Dairy & Chilled Products', category: 'Dairy & Chilled Products', department: 'Vegetable & Fresh Foods' as WarehouseDepartment },
  { code: 'ZONE-E', name: 'Zone E · Frozen Products', category: 'Frozen Products', department: 'Meat & Seafood' as WarehouseDepartment },
  { code: 'ZONE-F', name: 'Zone F · Bakery & Prepared Food', category: 'Bakery & Prepared Food', department: 'Hot Kitchen' as WarehouseDepartment },
  { code: 'ZONE-G', name: 'Zone G · Beverages', category: 'Beverages', department: 'Dry department' as WarehouseDepartment },
  { code: 'ZONE-H', name: 'Zone H · Personal Care & Health', category: 'Personal Care & Health', department: 'Dry department' as WarehouseDepartment },
  { code: 'ZONE-I', name: 'Zone I · Household Products', category: 'Household Products', department: 'Dry department' as WarehouseDepartment },
  { code: 'ZONE-J', name: 'Zone J · Other Products', category: 'Other Products', department: 'Dry department' as WarehouseDepartment },
]

const DEMO_FALLBACK_SHELVES = [
  { id: 'A-R04-S01', locationCode: 'A-R04-S01', zoneCode: 'ZONE-A', zoneName: 'Zone A · Fruits & Vegetables', rack: '04', bin: 'Bin A04', status: 'Available' },
  { id: 'A-R01-S01', locationCode: 'A-R01-S01', zoneCode: 'ZONE-A', zoneName: 'Zone A · Fruits & Vegetables', rack: '01', bin: 'Bin A01', status: 'Occupied' },
  { id: 'B-R02-S04', locationCode: 'B-R02-S04', zoneCode: 'ZONE-B', zoneName: 'Zone B · Meat & Seafood', rack: '02', bin: 'Bin B04', status: 'Available' },
  { id: 'B-R01-S02', locationCode: 'B-R01-S02', zoneCode: 'ZONE-B', zoneName: 'Zone B · Meat & Seafood', rack: '01', bin: 'Bin B01', status: 'Occupied' },
  { id: 'C-R07-S11', locationCode: 'C-R07-S11', zoneCode: 'ZONE-C', zoneName: 'Zone C · Grocery & Dry Products', rack: '07', bin: 'Bin C11', status: 'Available' },
  { id: 'C-R04-S02', locationCode: 'C-R04-S02', zoneCode: 'ZONE-C', zoneName: 'Zone C · Grocery & Dry Products', rack: '04', bin: 'Bin C02', status: 'Occupied' },
  { id: 'D-R04-S03', locationCode: 'D-R04-S03', zoneCode: 'ZONE-D', zoneName: 'Zone D · Dairy & Chilled Products', rack: '04', bin: 'Bin D03', status: 'Available' },
  { id: 'D-R02-S01', locationCode: 'D-R02-S01', zoneCode: 'ZONE-D', zoneName: 'Zone D · Dairy & Chilled Products', rack: '02', bin: 'Bin D01', status: 'Occupied' },
  { id: 'E-R03-S01', locationCode: 'E-R03-S01', zoneCode: 'ZONE-E', zoneName: 'Zone E · Frozen Products', rack: '03', bin: 'Bin E04', status: 'Available' },
  { id: 'F-R02-S02', locationCode: 'F-R02-S02', zoneCode: 'ZONE-F', zoneName: 'Zone F · Bakery & Prepared Food', rack: '02', bin: 'Bin F03', status: 'Available' },
  { id: 'G-R02-S02', locationCode: 'G-R02-S02', zoneCode: 'ZONE-G', zoneName: 'Zone G · Beverages', rack: '02', bin: 'Bin G03', status: 'Available' },
  { id: 'H-R01-S03', locationCode: 'H-R01-S03', zoneCode: 'ZONE-H', zoneName: 'Zone H · Personal Care & Health', rack: '01', bin: 'Bin H03', status: 'Available' },
  { id: 'I-R01-S03', locationCode: 'I-R01-S03', zoneCode: 'ZONE-I', zoneName: 'Zone I · Household Products', rack: '01', bin: 'Bin I03', status: 'Available' },
  { id: 'J-R01-S02', locationCode: 'J-R01-S02', zoneCode: 'ZONE-J', zoneName: 'Zone J · Other Products', rack: '01', bin: 'Bin J02', status: 'Available' },
]

function getBarcodeDetectorConstructor(): BarcodeDetectorConstructor | undefined {
  return (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector
}

export function Scan({ initialSku = '' }: { initialSku?: string }) {
  const { products, activities, exceptions, updateStock, addScannedProduct, addException, shelfLocations = [], zones = [], isRealMode, live } = useWarehouseStaff()
  const initial = products.find(item => item.sku === initialSku)
  const [selectedSku, setSelectedSku] = useState(initial?.sku ?? (isRealMode ? '' : 'SKU-R25'))
  const [snapshot, setSnapshot] = useState<WarehouseProduct | undefined>(initial)
  const [barcodeInput, setBarcodeInput] = useState('')
  const [quantityInput, setQuantityInput] = useState(initial ? String(initial.stock) : isRealMode ? '' : '80')
  const [expiryInput, setExpiryInput] = useState(initial?.expiry ?? (isRealMode ? '' : '2027-02-28'))
  const [destBin, setDestBin] = useState(isRealMode ? '' : initial?.bin ?? 'Bin A01')
  const [affected, setAffected] = useState('')
  const [cameraActive, setCameraActive] = useState(false)
  const [cameraStatus, setCameraStatus] = useState('')
  const [scannerMode, setScannerMode] = useState<'camera' | 'barcode' | 'name'>('camera')
  const [productNameInput, setProductNameInput] = useState('')
  const [nameSuggestOpen, setNameSuggestOpen] = useState(false)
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
  const [scanAlertOpen, setScanAlertOpen] = useState(false)
  const [scanExistingProduct, setScanExistingProduct] = useState<WarehouseProduct | null>(null)
  const [scanBrandName, setScanBrandName] = useState('')
  const [scanManufacturer, setScanManufacturer] = useState('')
  const [scanNetWeight, setScanNetWeight] = useState('')
  const [scanVariant, setScanVariant] = useState('')
  const [scanCountry, setScanCountry] = useState('Sri Lanka')
  const [scanDepartment, setScanDepartment] = useState<WarehouseDepartment>('Dry department')
  const [scanAddedAtIso, setScanAddedAtIso] = useState<string>(() => new Date().toISOString())
  const [scanPlacementAutoNote, setScanPlacementAutoNote] = useState('')
  const [deptManuallyChosen, setDeptManuallyChosen] = useState(false)
  const [zoneManuallyChosen, setZoneManuallyChosen] = useState(false)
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
  const nameInputRef = useRef<HTMLInputElement | null>(null)

  const activeProduct = isRealMode ? snapshot : products.find(p => p.sku === selectedSku) || products[0]
  const nameSuggestions = getProductNameCatalogSuggestions(products, productNameInput)
  const changed = isRealMode && activeProduct && products.find(p => p.sku === activeProduct.sku)?.version !== activeProduct.version
  const availableZones = zones.length > 0 ? zones : STANDARD_ZONE_OPTIONS
  const effectiveShelves = shelfLocations.length > 0 ? shelfLocations : DEMO_FALLBACK_SHELVES
  const zoneShelves = effectiveShelves
    .filter((s) => s.zoneCode === newZoneCode && s.status !== 'Unavailable / Maintenance')
    .sort((a, b) => (a.status === 'Available' ? 0 : 1) - (b.status === 'Available' ? 0 : 1))
  const activeProfileMeta = activeProduct
    ? resolveScannedProductMetadata(activeProduct.barcode || activeProduct.sku, activeProduct)
    : null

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

  useEffect(() => {
    if (!scanAlertOpen) return
    const timer = window.setInterval(() => {
      setScanAddedAtIso(new Date().toISOString())
    }, 1000)
    return () => window.clearInterval(timer)
  }, [scanAlertOpen])

  function openScanIntakeAlert(rawTerm: string, matched?: WarehouseProduct) {
    const parsed = parseScannedPayload(rawTerm)
    const meta = resolveScannedProductMetadata(rawTerm, matched)
    const resolvedZone = availableZones.some((z) => z.code === meta.zoneCode)
      ? meta.zoneCode
      : availableZones[0]?.code ?? 'ZONE-C'
    const shelfPick = pickAvailableShelfForZone(effectiveShelves, resolvedZone, matched?.bin)

    setScanExistingProduct(matched ?? null)
    setNewBarcode(meta.barcode)
    setNewSku(meta.sku)
    setNewName(meta.name)
    setScanBrandName(meta.brandName)
    setScanManufacturer(meta.manufacturer)
    setScanNetWeight(meta.netWeight)
    setScanVariant(meta.variant)
    setScanCountry(meta.countryOfRegistration)
    setNewUnitPrice(meta.unitPriceLkr)
    setNewCategory(meta.category)
    setNewSupplier(meta.supplier)
    setScanDepartment(meta.department)
    setNewZoneCode(resolvedZone)
    setNewLocationCode(shelfPick.locationCode)
    setNewStockQty(matched ? '1' : parsed.stockQty !== undefined ? String(parsed.stockQty) : '1')
    setNewReorderLevel('25')
    setNewBatchNumber(matched?.batch || parsed.batchNumber || '')
    setNewExpiryDate(matched?.expiry || parsed.expiryDate || '')
    setScanAddedAtIso(new Date().toISOString())
    setDeptManuallyChosen(false)
    setZoneManuallyChosen(false)
    setScanPlacementAutoNote(
      shelfPick.locationCode
        ? `Auto-selected ${meta.department} → ${resolvedZone} → ${shelfPick.locationCode} (${shelfPick.status})`
        : `Auto-selected ${meta.department} → ${resolvedZone}`
    )
    setScanAddError('')
    setNewProductOpen(false)
    setScanAlertOpen(true)
  }

  function openNewScannedProductForm(rawTerm: string) {
    openScanIntakeAlert(rawTerm)
  }

  function handleScanNameChange(nextName: string) {
    setNewName(nextName)
    const meta = resolveScannedProductMetadata(nextName || newBarcode, scanExistingProduct ?? undefined)
    if (!scanVariant || scanVariant === 'Standard Grade') setScanVariant(meta.variant)
    if (scanNetWeight === 'Standard Pack' && meta.netWeight !== 'Standard Pack') setScanNetWeight(meta.netWeight)
    if (!deptManuallyChosen || !zoneManuallyChosen) {
      const auto = classifyProductDepartmentAndZone(nextName, newCategory)
      if (!deptManuallyChosen) setScanDepartment(auto.department)
      if (!zoneManuallyChosen) {
        setNewZoneCode(auto.zoneCode)
        setNewCategory(auto.category)
        const shelfPick = pickAvailableShelfForZone(effectiveShelves, auto.zoneCode)
        setNewLocationCode(shelfPick.locationCode)
        setScanPlacementAutoNote(
          shelfPick.locationCode
            ? `Auto-selected ${auto.department} → ${auto.zoneCode} → ${shelfPick.locationCode} (${shelfPick.status})`
            : `Auto-selected ${auto.department} → ${auto.zoneCode}`
        )
      }
    }
  }

  function handleScanDepartmentChange(nextDept: WarehouseDepartment) {
    setScanDepartment(nextDept)
    setDeptManuallyChosen(true)
    const currentZoneMeta = STANDARD_ZONE_OPTIONS.find((z) => z.code === newZoneCode)
    if (!zoneManuallyChosen && currentZoneMeta && currentZoneMeta.department !== nextDept) {
      const matchingZone = STANDARD_ZONE_OPTIONS.find((z) => z.department === nextDept)
      if (matchingZone) {
        setNewZoneCode(matchingZone.code)
        setNewCategory(matchingZone.category)
        const shelfPick = pickAvailableShelfForZone(effectiveShelves, matchingZone.code)
        setNewLocationCode(shelfPick.locationCode)
      }
    }
  }

  function handleScanZoneChange(nextZone: string) {
    setNewZoneCode(nextZone)
    setZoneManuallyChosen(true)
    const matchedZone = availableZones.find((z) => z.code === nextZone)
    if (matchedZone) setNewCategory(matchedZone.category)
    const shelfPick = pickAvailableShelfForZone(effectiveShelves, nextZone)
    setNewLocationCode(shelfPick.locationCode)
    setScanPlacementAutoNote(
      shelfPick.locationCode
        ? `Auto-selected ${shelfPick.locationCode} (${shelfPick.status}) in ${nextZone}`
        : `No shelf available in ${nextZone}; using Receiving/Staging`
    )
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
    setErrorMessage('')
    let match = isRealMode ? identifyProduct(products, term) : products.find(
      (p) =>
        p.barcode === term ||
        p.sku.toLowerCase() === term.toLowerCase() ||
        p.name.toLowerCase().includes(term.toLowerCase())
    )
    if (!match && isRealMode) {
      const lower = term.toLowerCase()
      const exactMatches = products.filter(
        (p) =>
          p.barcode === term ||
          p.sku.trim().toLowerCase() === lower ||
          p.name.trim().toLowerCase() === lower
      )
      if (exactMatches.length === 1) {
        match = exactMatches[0]
      }
    }
    if (match) {
      choose(match)
      openScanIntakeAlert(rawValue, match)
    } else {
      if (isRealMode) setSnapshot(undefined)
      setCameraStatus(`New barcode (${term}) loaded. Enter expiry date & quantity in the popup to save into inventory.`)
      openScanIntakeAlert(rawValue)
    }
  }

  function handleIdentify() {
    if (!barcodeInput.trim()) {
      setErrorMessage('Enter a barcode number or SKU first.')
      return
    }
    processScannedCode(barcodeInput)
  }

  function processProductName(rawName: string, explicitProduct?: WarehouseProduct) {
    const trimmed = rawName.trim()
    if (!trimmed) {
      setErrorMessage('Enter or select a product name first.')
      return
    }
    setErrorMessage('')
    setNameSuggestOpen(false)
    setProductNameInput('')

    if (explicitProduct) {
      choose(explicitProduct)
      openScanIntakeAlert(explicitProduct.barcode || explicitProduct.sku, explicitProduct)
      return
    }

    const resolved = resolveScannedProductByName(trimmed, products)
    if (resolved.matched) {
      choose(resolved.matched)
      openScanIntakeAlert(resolved.payload, resolved.matched)
    } else if (resolved.payload) {
      if (isRealMode) setSnapshot(undefined)
      setCameraStatus(`Product "${trimmed}" loaded. Enter expiry date & quantity in the popup to save into inventory.`)
      openScanIntakeAlert(resolved.payload)
    }
  }

  function handleSelectNameSuggestion(item: ProductNameSuggestion) {
    const matched = item.source === 'inventory'
      ? products.find((p) => p.sku === item.sku || p.name.toLowerCase() === item.name.toLowerCase())
      : undefined
    processProductName(item.name, matched)
  }

  function handleIdentifyByName() {
    processProductName(productNameInput)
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
      setCameraStatus('Camera access is not available in this browser. Select "Enter Barcode Number" to enter the code manually.')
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
        setCameraStatus('Camera preview active. Auto-decode requires Chromium BarcodeDetector; use "Enter Barcode Number" to enter digits manually.')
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
      setCameraStatus('Camera permission denied or no camera device detected. Select "Enter Barcode Number" to type the code manually.')
    }
  }

  async function handleAddScannedProduct(event: React.FormEvent) {
    event.preventDefault()
    const sku = newSku.trim().toUpperCase()
    const barcode = newBarcode.trim()
    const name = newName.trim()
    const enteredQty = Number(newStockQty)
    const reorderLevel = Number(newReorderLevel)
    const unitPriceLkr = Number(newUnitPrice || '0')
    const expiryDate = newExpiryDate.trim()

    if (!sku || !barcode || !name) {
      setScanAddError('SKU, barcode, and product name are required.')
      return
    }
    if (!expiryDate) {
      setScanAddError('Please enter the product expiry date.')
      return
    }
    if (!Number.isInteger(enteredQty) || enteredQty < (scanExistingProduct ? 1 : 0)) {
      setScanAddError(
        scanExistingProduct
          ? 'Enter a whole number of units to add (minimum 1).'
          : 'Initial stock quantity must be zero or a positive whole number.'
      )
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
      if (scanExistingProduct) {
        const nextTotalStock = scanExistingProduct.stock + enteredQty
        const shelfTarget = newLocationCode || undefined
        const ok = await updateStock(
          scanExistingProduct.sku,
          nextTotalStock,
          shelfTarget,
          scanExistingProduct.version,
          expiryDate,
          newCategory.trim() || undefined,
          unitPriceLkr
        )
        if (ok === false) return

        const submittedAtIso = new Date().toISOString()
        const calcTotalPriceLkr = Math.round(unitPriceLkr * enteredQty * 100) / 100
        const matchedZoneInfo = availableZones.find((z) => z.code === newZoneCode)
        const selectedShelf = effectiveShelves.find((s) => s.locationCode === newLocationCode)
        saveScannedProductSpecs({
          sku: scanExistingProduct.sku,
          barcode: scanExistingProduct.barcode || barcode,
          name,
          brandName: scanBrandName.trim() || 'Aurevix Certified',
          manufacturer: scanManufacturer.trim() || scanBrandName.trim() || scanExistingProduct.supplier,
          netWeight: scanNetWeight.trim() || 'Standard Pack',
          variant: scanVariant.trim() || 'Standard Grade',
          countryOfRegistration: scanCountry.trim() || 'Sri Lanka',
          department: scanDepartment,
          category: newCategory.trim() || scanExistingProduct.category,
          unitPriceLkr,
          updatedAt: submittedAtIso,
        })
        notifyWarehouseInventoryUpdated()
        if (!isRealMode) {
          pushDemoScannedInventorySync({
            sku: scanExistingProduct.sku,
            barcode: scanExistingProduct.barcode || barcode,
            name,
            brandName: scanBrandName.trim() || 'Aurevix Certified',
            manufacturer: scanManufacturer.trim() || scanBrandName.trim() || scanExistingProduct.supplier,
            netWeight: scanNetWeight.trim() || 'Standard Pack',
            variant: scanVariant.trim() || 'Standard Grade',
            countryOfRegistration: scanCountry.trim() || 'Sri Lanka',
            department: scanDepartment,
            category: newCategory.trim() || scanExistingProduct.category,
            unitPriceLkr,
            zoneCode: newZoneCode,
            zoneName: matchedZoneInfo?.name || scanExistingProduct.zone,
            rack: selectedShelf ? `Rack ${selectedShelf.rack}` : scanExistingProduct.rack,
            bin: selectedShelf?.bin || newLocationCode || scanExistingProduct.bin,
            stockQty: nextTotalStock,
            reorderLevel,
            batchNumber: newBatchNumber.trim() || scanExistingProduct.batch,
            expiryDate,
            updatedAt: submittedAtIso,
            mode: 'update',
          })
          pushDemoProductHistoryEntry({
            sku: scanExistingProduct.sku,
            barcode: scanExistingProduct.barcode || barcode,
            productName: name,
            entryType: 'Scan Restock',
            addedQty: enteredQty,
            stockBefore: scanExistingProduct.stock,
            stockAfter: nextTotalStock,
            unitPriceLkr,
            totalPriceLkr: calcTotalPriceLkr,
            expiryDate,
            zoneCode: newZoneCode,
            locationSummary: `${newZoneCode} · ${selectedShelf?.bin || newLocationCode || scanExistingProduct.bin}`,
            actor: 'Warehouse Staff',
            notes: `Added +${enteredQty} units under existing product (${scanExistingProduct.stock} -> ${nextTotalStock} units).`,
            recordedAtUtc: submittedAtIso,
          })
        }

        setScanAlertOpen(false)
        setErrorMessage('')
        setFeedbackModal({
          title: 'Scanned stock & expiry saved!',
          badgeText: 'STOCK & EXPIRY UPDATED',
          description: `Added ${enteredQty} units of ${name} (${scanExistingProduct.stock} → ${nextTotalStock} units) with expiry ${expiryDate}.`,
          summaryTitle: 'SCAN INTAKE SUMMARY',
          details: (
            <>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Product / Brand</span>
                <strong>{name} ({scanBrandName})</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Department</span>
                <strong>{scanDepartment}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Updated Balance</span>
                <strong>{nextTotalStock} units (+{enteredQty})</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Unit Price / Total Price</span>
                <strong>
                  LKR {unitPriceLkr.toLocaleString(undefined, { maximumFractionDigits: 2 })} · Total LKR{' '}
                  {calcTotalPriceLkr.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Expiry Date</span>
                <strong>{expiryDate}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Added Date &amp; Time</span>
                <strong>{formatInventoryAddedDateTime(submittedAtIso)}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Storage Zone / Bin</span>
                <strong>{newZoneCode} / {newLocationCode || scanExistingProduct.bin}</strong>
              </div>
            </>
          ),
          backLabel: 'Back to Scan',
          tone: 'green',
        })
        return
      }

      const created = await addScannedProduct({
        sku,
        barcode,
        name,
        category: newCategory.trim() || undefined,
        supplier: scanManufacturer.trim() || scanBrandName.trim() || newSupplier.trim() || undefined,
        zoneCode: newZoneCode,
        locationCode: newLocationCode || undefined,
        stockQty: enteredQty,
        reorderLevel,
        batchNumber: newBatchNumber.trim() || undefined,
        expiryDate,
        unitPriceLkr,
      })
      if (created) {
        const submittedAtIso = new Date().toISOString()
        const calcTotalPriceLkr = Math.round(unitPriceLkr * enteredQty * 100) / 100
        const matchedZoneInfo = availableZones.find((z) => z.code === newZoneCode)
        const selectedShelf = effectiveShelves.find((s) => s.locationCode === newLocationCode)
        saveScannedProductSpecs({
          sku: created.sku,
          barcode: created.barcode,
          name: created.name,
          brandName: scanBrandName.trim() || 'Aurevix Certified',
          manufacturer: scanManufacturer.trim() || scanBrandName.trim() || newSupplier.trim() || 'Scanned Inbound',
          netWeight: scanNetWeight.trim() || 'Standard Pack',
          variant: scanVariant.trim() || 'Standard Grade',
          countryOfRegistration: scanCountry.trim() || 'Sri Lanka',
          department: scanDepartment,
          category: created.category,
          unitPriceLkr,
          updatedAt: submittedAtIso,
        })
        notifyWarehouseInventoryUpdated()
        if (!isRealMode) {
          pushDemoScannedInventorySync({
            sku: created.sku,
            barcode: created.barcode,
            name: created.name,
            brandName: scanBrandName.trim() || 'Aurevix Certified',
            manufacturer: scanManufacturer.trim() || scanBrandName.trim() || newSupplier.trim() || 'Scanned Inbound',
            netWeight: scanNetWeight.trim() || 'Standard Pack',
            variant: scanVariant.trim() || 'Standard Grade',
            countryOfRegistration: scanCountry.trim() || 'Sri Lanka',
            department: scanDepartment,
            category: created.category,
            unitPriceLkr,
            zoneCode: newZoneCode,
            zoneName: matchedZoneInfo?.name || created.zone,
            rack: selectedShelf ? `Rack ${selectedShelf.rack}` : created.rack,
            bin: selectedShelf?.bin || created.bin,
            stockQty: created.stock,
            reorderLevel,
            batchNumber: created.batch,
            expiryDate,
            updatedAt: submittedAtIso,
            mode: 'add',
          })
          pushDemoProductHistoryEntry({
            sku: created.sku,
            barcode: created.barcode,
            productName: created.name,
            entryType: 'Scan Add',
            addedQty: enteredQty,
            stockBefore: 0,
            stockAfter: created.stock,
            unitPriceLkr,
            totalPriceLkr: calcTotalPriceLkr,
            expiryDate,
            zoneCode: newZoneCode,
            locationSummary: `${newZoneCode} · ${selectedShelf?.bin || created.bin}`,
            actor: 'Warehouse Staff',
            notes: `Initial scan intake (${created.stock} units @ LKR ${unitPriceLkr.toLocaleString()}).`,
            recordedAtUtc: submittedAtIso,
          })
        }
        choose(created)
        setScanAlertOpen(false)
        setFeedbackModal({
          title: 'Product added to inventory!',
          badgeText: 'SCANNED PRODUCT SAVED',
          description: isRealMode
            ? `${created.name} is now recorded in PostgreSQL and visible at the top of the Warehouse Inventory page.`
            : `${created.name} has been added to the top of Warehouse Inventory.`,
          summaryTitle: 'NEW INVENTORY RECORD',
          details: (
            <>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Product / Brand</span>
                <strong>{created.name} ({scanBrandName})</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>SKU / Barcode</span>
                <strong>{created.sku} · {created.barcode}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Department</span>
                <strong>{scanDepartment}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Initial Stock / Expiry</span>
                <strong>{created.stock} units · Exp {expiryDate}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Unit Price / Total Price</span>
                <strong>
                  LKR {unitPriceLkr.toLocaleString(undefined, { maximumFractionDigits: 2 })} · Total LKR{' '}
                  {calcTotalPriceLkr.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Added Date &amp; Time</span>
                <strong>{formatInventoryAddedDateTime(submittedAtIso)}</strong>
              </div>
              <div className="ws-modal-item-row">
                <span style={{ color: 'var(--ws-muted)' }}>Storage Location</span>
                <strong>{created.zoneEmoji} {created.zone} / {newLocationCode || created.bin}</strong>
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
    if (await updateStock(activeProduct.sku, qty, destBin || undefined, activeProduct.version, expiryInput.trim() || undefined) === false) return
    if (isRealMode) setSnapshot(undefined)
    setFeedbackModal({
      title: isRealMode ? 'Stock updated' : 'Stock received successfully!',
      badgeText: isRealMode ? 'STOCK UPDATE SAVED' : 'STOCK RECEIPT SAVED',
      description: isRealMode ? 'The recorded stock balance has been updated.' :
        'The inbound receipt has been recorded for Central Warehouse. Verify the destination bin before putaway.',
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
            <strong>
              {destBin || activeProduct.bin || '—'}
            </strong>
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
              isRealMode ? exceptions.filter((e) => e.status !== 'Resolved').length : exceptions.length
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
              onClick={() => {
                setErrorMessage('')
                setScannerMode('camera')
              }}
            >
              ▣ &nbsp; Camera Scan
            </button>
            <button
              type="button"
              className={scannerMode === 'barcode' ? 'active' : ''}
              onClick={() => {
                stopCamera()
                setErrorMessage('')
                setScannerMode('barcode')
                window.setTimeout(() => barcodeInputRef.current?.focus(), 0)
              }}
            >
              ⌕ &nbsp; Enter Barcode Number
            </button>
            <button
              type="button"
              className={scannerMode === 'name' ? 'active' : ''}
              onClick={() => {
                stopCamera()
                setErrorMessage('')
                setScannerMode('name')
                setNameSuggestOpen(true)
                window.setTimeout(() => nameInputRef.current?.focus(), 0)
              }}
            >
              ✎ &nbsp; Enter by Product Name
            </button>
          </div>

          {scannerMode === 'camera' ? (
            <>
              <div className={`ws-viewfinder-box ${cameraActive ? 'ws-camera-active' : ''}`}>
                {cameraActive && <video ref={videoRef} autoPlay playsInline muted className="ws-camera-video" />}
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
                  {cameraActive ? 'Scanning active... hold barcode steady' : 'Center the barcode inside the frame'}
                </span>
              </div>

              <div className="ws-scan-actions">
                <button
                  type="button"
                  className={cameraActive ? 'ws-btn-secondary' : 'ws-btn-primary'}
                  style={{ width: '100%' }}
                  onClick={() => { void toggleCamera() }}
                >
                  ▣ &nbsp; {cameraActive ? 'Stop Camera' : 'Start Camera'}
                </button>
              </div>

              <div className="ws-camera-footer-note">
                <span>Camera permission required for live scanning.</span>
              </div>
            </>
          ) : scannerMode === 'barcode' ? (
            <div className="ws-manual-barcode-box">
              <div className="ws-manual-barcode-icon">⌕</div>
              <strong>Enter Barcode Number</strong>
              <p>
                Type or scan a barcode number / SKU to open the product details popup with expiry date, quantity, and auto-assigned storage location.
              </p>
              <div className="ws-barcode-input-row" style={{ width: '100%', marginTop: '4px' }}>
                <input
                  ref={barcodeInputRef}
                  value={barcodeInput}
                  onChange={(e) => { setBarcodeInput(e.target.value); if (isRealMode) setSnapshot(undefined) }}
                  onKeyDown={(e) => e.key === 'Enter' && handleIdentify()}
                  placeholder="Enter barcode number (e.g. 4790123456796 or SKU-R25)"
                  aria-label="Enter barcode number"
                />
                <button type="button" className="ws-btn-primary" onClick={handleIdentify}>
                  Identify Product
                </button>
              </div>
            </div>
          ) : (
            <div className="ws-manual-barcode-box">
              <div className="ws-manual-barcode-icon">✎</div>
              <strong>Enter by Product Name</strong>
              <p>
                Type a product name to see inventory suggestions or add a new item using the same intake popup, storage placement, and expiry monitoring flow.
              </p>
              <div className="ws-barcode-input-row" style={{ width: '100%', marginTop: '4px', alignItems: 'flex-start' }}>
                <div className="ws-name-suggest-wrap">
                  <input
                    ref={nameInputRef}
                    value={productNameInput}
                    onFocus={() => setNameSuggestOpen(true)}
                    onBlur={() => window.setTimeout(() => setNameSuggestOpen(false), 140)}
                    onChange={(e) => {
                      setProductNameInput(e.target.value)
                      setNameSuggestOpen(true)
                      if (isRealMode) setSnapshot(undefined)
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && handleIdentifyByName()}
                    placeholder="Type product name (e.g. Keeri Samba Rice 5kg, Fresh Milk...)"
                    aria-label="Enter by product name"
                    style={{ width: '100%' }}
                  />
                  {nameSuggestOpen && nameSuggestions.length > 0 && (
                    <div className="ws-name-suggest-menu" role="listbox" aria-label="Product name suggestions">
                      {nameSuggestions.map((item) => (
                        <button
                          key={`${item.source}-${item.sku}-${item.name}`}
                          type="button"
                          role="option"
                          className="ws-name-suggest-item"
                          onMouseDown={(e) => {
                            e.preventDefault()
                            handleSelectNameSuggestion(item)
                          }}
                        >
                          <span>
                            <strong>{item.name}</strong>
                          </span>
                          <span className="ws-name-suggest-meta">
                            {item.sku} · {item.source === 'inventory' ? `${item.stock ?? 0} in stock` : item.category}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" className="ws-btn-primary" onClick={handleIdentifyByName}>
                  Identify Product
                </button>
              </div>
            </div>
          )}

          {cameraStatus && (
            <p role="status" style={{ fontSize: '12px', color: 'var(--ws-muted)', marginTop: '8px', marginBottom: 0 }}>
              {cameraStatus}
            </p>
          )}

          {errorMessage && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginTop: '8px' }}>
              <p role="alert" style={{ color: 'var(--ws-red)', margin: 0 }}>{errorMessage}</p>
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
          {!activeProduct ? <p>{products.length ? 'Identify a product to see its stock and location.' : 'No stock records available.'}</p> : <>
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
          {activeProfileMeta && (
            <>
              <div className="ws-kv-row">
                <small>BRAND &amp; MANUFACTURER</small>
                <strong>{activeProfileMeta.brandName} · {activeProfileMeta.manufacturer}</strong>
              </div>
              <div className="ws-kv-row">
                <small>NET WEIGHT &amp; VARIANT (රසය / වර්ගය)</small>
                <strong>{activeProfileMeta.netWeight} · {activeProfileMeta.variant}</strong>
              </div>
              <div className="ws-kv-row">
                <small>COUNTRY OF REGISTRATION &amp; PRICE</small>
                <strong>{activeProfileMeta.countryOfRegistration} · {activeProduct.price}</strong>
              </div>
              <div className="ws-kv-row">
                <small>ASSIGNED DEPARTMENT</small>
                <strong>{activeProfileMeta.department}</strong>
              </div>
            </>
          )}
          <div className="ws-kv-row">
            <small>CURRENT STOCK</small>
            <strong>{activeProduct.stock} units</strong>
          </div>
          <div className="ws-kv-row">
            <small>EXPIRY DATE</small>
            <strong>{activeProduct.expiry || 'Not set'}</strong>
          </div>
          <div className="ws-kv-row">
            <small>ASSIGNED STORAGE ZONE &amp; BIN</small>
            <strong>
              {activeProduct.zoneEmoji} {activeProduct.zone} / {activeProduct.rack} · {activeProduct.bin}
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
          </>}
        </WarehouseStaffPanel>
      </div>

      {newProductOpen && (
        <WarehouseStaffPanel
          title="Add scanned product to inventory"
          description="Register a newly scanned product directly into Warehouse Inventory and assign its storage zone."
          extra={(
            <button type="button" className="ws-btn-secondary" onClick={() => setNewProductOpen(false)}>
              Close
            </button>
          )}
        >
          <form className="ws-form-grid" onSubmit={(e) => { void handleAddScannedProduct(e) }}>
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
                  <option key={z.code} value={z.code}>{z.name}</option>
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
            <div className="ws-col-full" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '4px' }}>
              <button type="button" className="ws-btn-secondary" onClick={() => setNewProductOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="ws-btn-primary" disabled={savingScannedProduct}>
                {savingScannedProduct ? 'Adding Product…' : 'Add Product to Inventory'}
              </button>
            </div>
          </form>
        </WarehouseStaffPanel>
      )}

      {changed && <p role="alert">Stock changed. Identify the product again to review its new balance.</p>}
      {activeProduct && !changed && <div className="ws-grid-2">
        {/* Receive & Update Stock Form */}
        <WarehouseStaffPanel
          title={isRealMode ? 'Stock balance & putaway' : 'Receive & update warehouse stock'}
          description={isRealMode ? 'Enter the resulting balance. Record deliveries under Receive inbound goods.' : 'Confirm physical stock count after scanning the shipment.'}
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
                onChange={(e) => setExpiryInput(e.target.value)}
              />
            </label>
            <label className="ws-col-full">
              DESTINATION BIN
              <select value={destBin} onChange={(e) => setDestBin(e.target.value)}>
                {isRealMode && <option value="">Keep current location</option>}
                {isRealMode ? (
                  shelfLocations.filter(s => s.status !== 'Unavailable / Maintenance').map((s) => (
                    <option key={s.id} value={s.locationCode}>
                      {s.zoneName} / Rack {s.rack} / {s.bin} ({s.locationCode} · {s.status})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="Bin A01">Zone A / Rack 01 / Bin A01 (Fruits & Vegetables – Fresh Produce)</option>
                    <option value="Bin B01">Zone B / Rack 01 / Bin B01 (Meat & Seafood – Cold Storage)</option>
                    <option value="Bin C01">Zone C / Rack 01 / Bin C01 (Grocery & Dry Products – Dry Storage)</option>
                    <option value="Bin D02">Zone D / Rack 02 / Bin D02 (Dairy & Chilled Products – Chilled Storage)</option>
                    <option value="Bin E01">Zone E / Rack 01 / Bin E01 (Frozen Products – Freezer)</option>
                    <option value="Bin F01">Zone F / Rack 01 / Bin F01 (Bakery & Prepared Food – Bakery Storage)</option>
                    <option value="Bin G01">Zone G / Rack 01 / Bin G01 (Beverages – Dry / Chilled)</option>
                    <option value="Bin H01">Zone H / Rack 01 / Bin H01 (Personal Care & Health – General Storage)</option>
                    <option value="Bin I01">Zone I / Rack 01 / Bin I01 (Household Products – General Storage)</option>
                    <option value="Bin J01">Zone J / Rack 01 / Bin J01 (Other Products – General Storage)</option>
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
            disabled={isRealMode && (activeProduct.status === 'Quarantined' || !quantityInput.trim() || (!destBin && Number(quantityInput) === activeProduct.stock))}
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
          {isRealMode && <div className="ws-form-grid">
            <label>Affected units<input type="number" min="1" value={affected} onChange={e => setAffected(e.target.value)} /></label>
          </div>}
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
              <span className="ws-btn-secondary" style={{ padding: '6px 12px', fontSize: '11px' }}>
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
              <span className="ws-btn-secondary" style={{ padding: '6px 12px', fontSize: '11px' }}>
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
              <span className="ws-btn-secondary" style={{ padding: '6px 12px', fontSize: '11px' }}>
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
              <p>{isRealMode ? '3. Report the affected quantity for manager review.' : '3. Automatic alerts trigger if expiration is within critical window.'}</p>
            </div>
          </div>
        </WarehouseStaffPanel>
      </div>}
      {isRealMode && <>
        <AdjustmentPanel key={activeProduct?.sku} item={changed ? undefined : activeProduct} />
        <ReceivingPanel />
        <PickingPanel />
      </>}

      {/* Recent Scans Table */}
      <WarehouseStaffPanel
        title={isRealMode ? 'Warehouse activity' : 'Recent warehouse scans & movements'}
        description={isRealMode ? 'Your recent activity' : 'Latest scanned items at Central Warehouse'}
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
              {!activities.length && <tr><td colSpan={5}>No recorded movements.</td></tr>}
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
      {scanAlertOpen && (
        <div
          className="ws-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setScanAlertOpen(false)}
        >
          <div
            className="ws-modal-card ws-scan-alert-card"
            role="dialog"
            aria-modal="true"
            aria-label="Scanned Barcode Product Intake Alert"
          >
            <button
              type="button"
              className="ws-modal-close-btn"
              onClick={() => setScanAlertOpen(false)}
              aria-label="Close"
            >
              ×
            </button>

            <div className="ws-scan-alert-head">
              <div className="ws-scan-alert-icon">⎙</div>
              <div style={{ flex: 1 }}>
                <span className="ws-pill ws-pill--blue" style={{ marginBottom: '6px' }}>
                  {scanExistingProduct ? 'BARCODE SCANNED · EXISTING INVENTORY' : 'BARCODE SCANNED · NEW PRODUCT INTAKE'}
                </span>
                <h2 style={{ margin: '2px 0 4px', fontSize: '20px' }}>
                  {newName || 'Register Scanned Barcode Product'}
                </h2>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--ws-muted)' }}>
                  Verify product details, enter manual expiry date &amp; quantity, and confirm department, storage zone and available bin.
                </p>
              </div>
            </div>

            <div className="ws-scan-spec-grid">
              <div className="ws-scan-spec-item">
                <small>PRODUCT NAME</small>
                <strong>{newName || 'Enter name below'}</strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>BRAND NAME</small>
                <strong>{scanBrandName || '—'}</strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>MANUFACTURER</small>
                <strong>{scanManufacturer || '—'}</strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>NET WEIGHT</small>
                <strong>{scanNetWeight || '—'}</strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>VARIANT (රසය / වර්ගය)</small>
                <strong>{scanVariant || '—'}</strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>COUNTRY OF REGISTRATION</small>
                <strong>{scanCountry || '—'}</strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>UNIT PRICE (LKR)</small>
                <strong>
                  LKR {Math.max(0, Number(newUnitPrice || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>
                  TOTAL PRICE ({Math.max(0, Number(newStockQty) || 0)} × LKR{' '}
                  {Math.max(0, Number(newUnitPrice || 0)).toLocaleString(undefined, { maximumFractionDigits: 2 })})
                </small>
                <strong style={{ color: 'var(--ws-primary)' }}>
                  LKR{' '}
                  {(
                    Math.round(
                      Math.max(0, Number(newUnitPrice || 0)) *
                        Math.max(0, Number(newStockQty) || 0) *
                        100
                    ) / 100
                  ).toLocaleString(undefined, { maximumFractionDigits: 2 })}
                </strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>BARCODE / SKU</small>
                <strong>{newBarcode} · {newSku}</strong>
              </div>
              <div className="ws-scan-spec-item">
                <small>ADDED DATE &amp; TIME (AUTO)</small>
                <strong>{formatInventoryAddedDateTime(scanAddedAtIso)}</strong>
              </div>
            </div>

            <form className="ws-form-grid" onSubmit={(e) => { void handleAddScannedProduct(e) }}>
              {!scanExistingProduct && (
                <>
                  <label className="ws-col-full">
                    PRODUCT NAME *
                    <input
                      required
                      value={newName}
                      onChange={(e) => handleScanNameChange(e.target.value)}
                      placeholder="e.g. Highland Kalkiri Flavoured Milk 180ml"
                    />
                  </label>
                  <label>
                    BRAND NAME
                    <input
                      value={scanBrandName}
                      onChange={(e) => setScanBrandName(e.target.value)}
                      placeholder="e.g. Highland, Kotmale"
                    />
                  </label>
                  <label>
                    MANUFACTURER
                    <input
                      value={scanManufacturer}
                      onChange={(e) => {
                        setScanManufacturer(e.target.value)
                        setNewSupplier(e.target.value)
                      }}
                      placeholder="e.g. Milco (Pvt) Ltd"
                    />
                  </label>
                  <label>
                    NET WEIGHT
                    <input
                      value={scanNetWeight}
                      onChange={(e) => setScanNetWeight(e.target.value)}
                      placeholder="e.g. 500g, 1L, 180ml"
                    />
                  </label>
                  <label>
                    PRODUCT VARIANT (රසය / වර්ගය)
                    <input
                      value={scanVariant}
                      onChange={(e) => setScanVariant(e.target.value)}
                      placeholder="e.g. Vanilla, Keeri Samba, Whole Wheat"
                    />
                  </label>
                  <label>
                    COUNTRY OF REGISTRATION
                    <input
                      value={scanCountry}
                      onChange={(e) => setScanCountry(e.target.value)}
                      placeholder="e.g. Sri Lanka"
                    />
                  </label>
                </>
              )}

              <label>
                UNIT PRICE (LKR) *
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={newUnitPrice}
                  onChange={(e) => setNewUnitPrice(e.target.value)}
                />
              </label>

              <label>
                EXPIRY DATE (MANUAL ENTRY) *
                <input
                  type="date"
                  required
                  value={newExpiryDate}
                  onChange={(e) => setNewExpiryDate(e.target.value)}
                />
              </label>

              <label>
                {scanExistingProduct
                  ? `QUANTITY TO ADD * (Current: ${scanExistingProduct.stock} → ${scanExistingProduct.stock + (Number(newStockQty) || 0)})`
                  : 'QUANTITY *'}
                <input
                  type="number"
                  min={scanExistingProduct ? 1 : 0}
                  required
                  value={newStockQty}
                  onChange={(e) => setNewStockQty(e.target.value)}
                />
              </label>

              <label>
                ASSIGNED DEPARTMENT (AUTO · EDITABLE) *
                <select
                  value={scanDepartment}
                  onChange={(e) => handleScanDepartmentChange(e.target.value as WarehouseDepartment)}
                >
                  {WAREHOUSE_DEPARTMENTS.map((dept) => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </label>

              <label>
                STORAGE ZONE (AUTO · EDITABLE) *
                <select
                  value={newZoneCode}
                  onChange={(e) => handleScanZoneChange(e.target.value)}
                >
                  {availableZones.map((z) => (
                    <option key={z.code} value={z.code}>{z.name}</option>
                  ))}
                </select>
              </label>

              <label className="ws-col-full">
                RACK &amp; BIN / SHELF LOCATION (AUTO-SELECTED BY AVAILABILITY) *
                <select
                  value={newLocationCode}
                  onChange={(e) => setNewLocationCode(e.target.value)}
                >
                  <option value="">Receiving / Staging (Awaiting Putaway)</option>
                  {zoneShelves.map((s) => (
                    <option key={s.id} value={s.locationCode}>
                      {s.locationCode} · Rack {s.rack} · {s.bin} ({s.status})
                    </option>
                  ))}
                </select>
              </label>

              {scanPlacementAutoNote && (
                <div className="ws-col-full ws-scan-placement-banner">
                  ✓ {scanPlacementAutoNote} — change manually above if needed.
                </div>
              )}

              {scanAddError && (
                <p role="alert" className="ws-col-full" style={{ color: 'var(--ws-red)', margin: 0, fontWeight: 600 }}>
                  {scanAddError}
                </p>
              )}

              <div className="ws-col-full" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button
                  type="button"
                  className="ws-btn-secondary"
                  onClick={() => setScanAlertOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="ws-btn-primary" disabled={savingScannedProduct}>
                  {savingScannedProduct
                    ? 'Saving…'
                    : scanExistingProduct
                    ? '✓ Save Expiry, Qty & Location'
                    : '✓ Add Product to Inventory'}
                </button>
              </div>
            </form>
          </div>
        </div>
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
