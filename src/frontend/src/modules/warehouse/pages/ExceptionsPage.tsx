import { useMemo, useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import {
  buildAutoExpiryAlerts,
  computeDiscountedUnitPrice,
  evaluateProductExpiryMonitoring,
  formatThresholdWindowLabel,
  loadExceptionDispositions,
  loadNearExpiryRules,
  NEAR_EXPIRY_PRESETS,
  parseIsoDateOnly,
  QUICK_DEAL_DISCOUNTS,
  resolveInventoryProductSpecs,
  saveExceptionDispositions,
  saveNearExpiryRules,
  type AutoExpiryAlertRecord,
  type ExceptionDispositionsStore,
  type NearExpiryRuleConfig,
  type QuickDealDiscount,
} from '../data/expiryRulesAndSpecs'
import type { WarehouseException } from '../data/warehouseStore'

type UnifiedExceptionRow =
  | AutoExpiryAlertRecord
  | (WarehouseException & { isAutoExpiry?: false })

function isAutoExpiryCase(row: UnifiedExceptionRow): row is AutoExpiryAlertRecord {
  return 'isAutoExpiry' in row && row.isAutoExpiry === true
}

const BRANCH_OPTIONS = [
  'All Branches',
  'Moratuwa Branch (BR-001)',
  'Kandy City Branch (BR-002)',
  'Galle Fort Branch (BR-003)',
  'Kurunegala Branch (BR-004)',
  'Negombo Coastal Branch (BR-005)',
] as const

const QUICK_DEAL_REASONS = [
  'Lots of nearly expiry',
  'Fast clearance before expiry',
  'High batch stock volume',
  'Other',
] as const

const RETURN_REASONS = [
  'Already expired stock return',
  'Near-expiry return before cutoff',
  'Damaged / packaging defect',
  'Supplier credit replacement claim',
  'Other',
] as const

const CHARITY_ORGANIZATIONS = [
  'Colombo Food Bank',
  'Lanka Community Kitchen',
  'Sarvodaya Elder Care',
  'Other',
] as const

export function ExceptionsPage() {
  const {
    exceptions,
    products,
    zones,
    expiryRules: backendExpiryRules = [],
    exceptionDispositions: backendDispositions = [],
    saveProductExpiryRule,
    createExceptionDisposition,
    createManagerInstruction,
    isRealMode,
  } = useWarehouse()

  const [localExpiryRules, setLocalExpiryRules] = useState<NearExpiryRuleConfig>(() => loadNearExpiryRules())
  const [savingRule, setSavingRule] = useState(false)
  const [savingDisposition, setSavingDisposition] = useState(false)
  const [ruleSku, setRuleSku] = useState<string>(() => products[0]?.sku || '')
  const [productSearchText, setProductSearchText] = useState<string>(() =>
    products[0] ? `${products[0].name} (${products[0].sku})` : ''
  )
  const [productDropdownOpen, setProductDropdownOpen] = useState(false)
  const [productFilterActive, setProductFilterActive] = useState(false)
  const [rulePreset, setRulePreset] = useState<string>(() => {
    const initialSku = products[0]?.sku || ''
    const days = initialSku ? loadNearExpiryRules().productDays[initialSku] ?? loadNearExpiryRules().defaultDays : 30
    return NEAR_EXPIRY_PRESETS.some((p) => p.days === days) ? String(days) : 'custom'
  })
  const [ruleCustomDays, setRuleCustomDays] = useState<string>(() => {
    const initialSku = products[0]?.sku || ''
    const days = initialSku ? loadNearExpiryRules().productDays[initialSku] ?? loadNearExpiryRules().defaultDays : 30
    return String(days)
  })

  const [localDispositions, setLocalDispositions] = useState<ExceptionDispositionsStore>(() =>
    loadExceptionDispositions()
  )

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [rowsPerPage, setRowsPerPage] = useState(8)
  const [pageIdx, setPageIdx] = useState(1)
  const [instructionOpen, setInstructionOpen] = useState(false)
  const [instTitle, setInstTitle] = useState('')
  const [instProduct, setInstProduct] = useState('')
  const [instDetail, setInstDetail] = useState('')
  const [instTone, setInstTone] = useState<'amber' | 'red' | 'blue'>('amber')
  const [savingInstruction, setSavingInstruction] = useState(false)
  const [instructionError, setInstructionError] = useState('')
  const [notice, setNotice] = useState<{ title: string; desc: string } | null>(null)

  // Exception Action Alert Modal (Quick Deal / Return / Charity)
  const [actionModalExc, setActionModalExc] = useState<UnifiedExceptionRow | null>(null)
  const [dispositionMode, setDispositionMode] = useState<'quick_deal' | 'return' | 'charity'>('quick_deal')
  const [dealDiscount, setDealDiscount] = useState<QuickDealDiscount>(30)
  const [dealBranch, setDealBranch] = useState<string>(BRANCH_OPTIONS[0])
  const [dealQty, setDealQty] = useState<string>('1')
  const [dealReason, setDealReason] = useState<string>(QUICK_DEAL_REASONS[0])
  const [dealCustomReason, setDealCustomReason] = useState<string>('')

  const [returnQty, setReturnQty] = useState<string>('1')
  const [returnReason, setReturnReason] = useState<string>(RETURN_REASONS[0])
  const [returnCustomReason, setReturnCustomReason] = useState<string>('')
  const [returnNotes, setReturnNotes] = useState<string>('')

  const [charityOrg, setCharityOrg] = useState<string>(CHARITY_ORGANIZATIONS[0])
  const [charityCustomOrg, setCharityCustomOrg] = useState<string>('')
  const [charityQty, setCharityQty] = useState<string>('1')
  const [charityNotes, setCharityNotes] = useState<string>('')
  const [actionModalError, setActionModalError] = useState<string>('')

  const effectiveRuleSku = ruleSku || products[0]?.sku || ''

  const ruleDropdownProducts = useMemo(() => {
    const q = productFilterActive ? productSearchText.trim().toLowerCase() : ''
    if (!q) return products
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q)
    )
  }, [products, productSearchText, productFilterActive])

  const effectiveExpiryRules = useMemo<NearExpiryRuleConfig>(() => {
    if (!isRealMode) return localExpiryRules
    const mergedDays = { ...localExpiryRules.productDays }
    for (const r of backendExpiryRules) {
      mergedDays[r.sku] = r.thresholdDays
    }
    return { ...localExpiryRules, productDays: mergedDays }
  }, [isRealMode, localExpiryRules, backendExpiryRules])

  const effectiveDispositions = useMemo<ExceptionDispositionsStore>(() => {
    if (!isRealMode) return localDispositions
    return {
      quickDeals: backendDispositions
        .filter((d) => d.dispositionType === 'QuickDeal')
        .map((d) => ({
          id: d.id,
          exceptionId: d.exceptionId,
          sku: d.sku,
          productName: d.productName,
          qty: d.qty,
          originalUnitPriceLkr: d.originalUnitPriceLkr,
          discountPercent: d.discountPercent as QuickDealDiscount,
          discountedUnitPriceLkr: d.discountedUnitPriceLkr,
          targetBranch: d.targetOrOrganization,
          reason: d.reason,
          expiryDate: d.expiryDate,
          createdAt: d.createdAt,
          status: 'Sent to Branches' as const,
        })),
      returns: backendDispositions
        .filter((d) => d.dispositionType === 'Return')
        .map((d) => ({
          id: d.id,
          exceptionId: d.exceptionId,
          sku: d.sku,
          productName: d.productName,
          qty: d.qty,
          purchasingManager: d.targetOrOrganization,
          reason: d.reason,
          notes: d.notes,
          expiryDate: d.expiryDate,
          createdAt: d.createdAt,
          status: 'Sent to Purchasing Manager' as const,
        })),
      charities: backendDispositions
        .filter((d) => d.dispositionType === 'Charity')
        .map((d) => ({
          id: d.id,
          exceptionId: d.exceptionId,
          sku: d.sku,
          productName: d.productName,
          qty: d.qty,
          organization: d.targetOrOrganization,
          notes: d.notes,
          expiryDate: d.expiryDate,
          createdAt: d.createdAt,
          status: 'Allocated to Charity' as const,
        })),
    }
  }, [isRealMode, localDispositions, backendDispositions])

  const autoExpiryAlerts = useMemo(
    () => buildAutoExpiryAlerts(products, effectiveExpiryRules),
    [products, effectiveExpiryRules]
  )

  const disposedKeys = useMemo(() => {
    const ids = new Set<string>()
    const skus = new Set<string>()
    for (const d of effectiveDispositions.quickDeals) {
      if (d.exceptionId) ids.add(d.exceptionId)
      if (d.sku) skus.add(d.sku.toUpperCase())
    }
    for (const r of effectiveDispositions.returns) {
      if (r.exceptionId) ids.add(r.exceptionId)
      if (r.sku) skus.add(r.sku.toUpperCase())
    }
    for (const c of effectiveDispositions.charities) {
      if (c.exceptionId) ids.add(c.exceptionId)
      if (c.sku) skus.add(c.sku.toUpperCase())
    }
    return { ids, skus }
  }, [effectiveDispositions])

  const combinedExceptions = useMemo<UnifiedExceptionRow[]>(
    () =>
      [...autoExpiryAlerts, ...exceptions.map((e) => ({ ...e, isAutoExpiry: false as const }))].filter(
        (e) => !disposedKeys.ids.has(e.id) && !disposedKeys.skus.has(e.sku.toUpperCase())
      ),
    [autoExpiryAlerts, exceptions, disposedKeys]
  )

  const zoneOptions = useMemo(() => {
    const list = new Set<string>()
    for (const z of zones) {
      if (z.name) list.add(z.name)
    }
    for (const row of combinedExceptions) {
      if (row.zone) list.add(row.zone)
    }
    return ['All', ...Array.from(list)]
  }, [zones, combinedExceptions])

  const filtered = useMemo(() => {
    return combinedExceptions.filter((e) => {
      const mSearch =
        search === '' ||
        e.id.toLowerCase().includes(search.toLowerCase()) ||
        e.product.toLowerCase().includes(search.toLowerCase()) ||
        e.sku.toLowerCase().includes(search.toLowerCase()) ||
        e.reportedBy.toLowerCase().includes(search.toLowerCase())
      const mType = typeFilter === 'All' || e.type === typeFilter
      const zonePrefix = zoneFilter.split('·')[0].trim().toLowerCase()
      const mZone =
        zoneFilter === 'All' ||
        e.zone.toLowerCase() === zoneFilter.toLowerCase() ||
        e.zone.toLowerCase().includes(zonePrefix)
      return mSearch && mType && mZone
    })
  }, [combinedExceptions, search, typeFilter, zoneFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / rowsPerPage))
  const safePage = Math.min(Math.max(1, pageIdx), totalPages)
  const pagedExceptions = filtered.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage)

  const openCount = combinedExceptions.filter((e) => e.status !== 'Resolved').length
  const criticalCount = combinedExceptions.filter((e) => e.severity === 'High' && e.status !== 'Resolved').length
  const resolvedCount = combinedExceptions.filter((e) => e.status === 'Resolved').length
  const nearExpiryCount = combinedExceptions.filter((a) => a.type === 'Near Expiry' && a.status !== 'Resolved').length
  const expiredCount = combinedExceptions.filter((a) => a.type === 'Already Expired' && a.status !== 'Resolved').length

  const updateRules = (updater: (prev: NearExpiryRuleConfig) => NearExpiryRuleConfig) => {
    setLocalExpiryRules((prev) => {
      const next = updater(prev)
      saveNearExpiryRules(next)
      return next
    })
  }

  const updateDispositions = (
    updater: (prev: ExceptionDispositionsStore) => ExceptionDispositionsStore
  ) => {
    setLocalDispositions((prev) => {
      const next = updater(prev)
      saveExceptionDispositions(next)
      return next
    })
  }

  const handleSelectRuleProduct = (sku: string) => {
    const prod = products.find((p) => p.sku === sku)
    setRuleSku(sku)
    setProductSearchText(prod ? `${prod.name} (${prod.sku})` : sku)
    setProductFilterActive(false)
    setProductDropdownOpen(false)
    const existingDays = effectiveExpiryRules.productDays[sku] ?? effectiveExpiryRules.defaultDays
    const presetMatch = NEAR_EXPIRY_PRESETS.find((p) => p.days === existingDays)
    setRulePreset(presetMatch ? presetMatch.value : 'custom')
    setRuleCustomDays(String(existingDays))
  }

  const handleSaveProductRule = async () => {
    const typedTarget = products.find(
      (p) =>
        `${p.name} (${p.sku})`.toLowerCase() === productSearchText.trim().toLowerCase() ||
        p.name.toLowerCase() === productSearchText.trim().toLowerCase() ||
        p.sku.toLowerCase() === productSearchText.trim().toLowerCase()
    )
    const targetSku = typedTarget?.sku || effectiveRuleSku
    if (!targetSku) return

    const days = rulePreset === 'custom' ? Number(ruleCustomDays) : Number(rulePreset)
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      setNotice({
        title: 'Invalid Days Threshold',
        desc: 'Enter a valid number of days between 1 and 3650.',
      })
      return
    }
    const rounded = Math.round(days)
    const prod = products.find((p) => p.sku === targetSku)

    setSavingRule(true)
    try {
      if (isRealMode && saveProductExpiryRule) {
        await saveProductExpiryRule(targetSku, rounded)
      }
      const nextRules: NearExpiryRuleConfig = {
        ...effectiveExpiryRules,
        productDays: {
          ...effectiveExpiryRules.productDays,
          [targetSku]: rounded,
        },
      }
      updateRules(() => nextRules)

      const evaluation = prod ? evaluateProductExpiryMonitoring(prod, nextRules) : null
      const registerOutcome = !evaluation
        ? 'Exception Register has been updated.'
        : evaluation.monitoringStatus === 'Near Expiry'
        ? `Now listed in Exception Register as Near Expiry (Due in ${evaluation.daysRemaining} day${evaluation.daysRemaining === 1 ? '' : 's'}, Expiry ${evaluation.expiryDate}).`
        : evaluation.monitoringStatus === 'Already Expired'
        ? `Listed in Exception Register as Already Expired (Expiry ${evaluation.expiryDate}).`
        : `Removed from active Near Expiry list because its expiry date (${evaluation.expiryDate}) is ${evaluation.daysRemaining} days away — it will auto-appear on ${evaluation.alertStartDate}.`

      setNotice({
        title: 'Near-Expiry Setting Saved',
        desc: `${prod?.name || targetSku} set to ${formatThresholdWindowLabel(rounded)}. ${registerOutcome}`,
      })
    } catch (err) {
      setNotice({
        title: 'Unable to Save Near-Expiry Setting',
        desc: err instanceof Error ? err.message : 'Failed to save near-expiry threshold to server.',
      })
    } finally {
      setSavingRule(false)
    }
  }

  const resolveProductUnitPrice = (sku: string, productName: string): number => {
    const matched = products.find((p) => p.sku === sku)
    const specs = resolveInventoryProductSpecs(
      matched || {
        sku,
        name: productName,
        category: '',
        stock: 0,
        unitPrice: 'LKR 0',
      }
    )
    return specs.pricePerUnitLkr
  }

  const getRowExpiryInfo = (exc: UnifiedExceptionRow): { expiryDate: string; dueText: string; isOverdue: boolean; isNear: boolean } => {
    if (isAutoExpiryCase(exc)) {
      if (exc.daysRemaining < 0) {
        const overDays = Math.abs(exc.daysRemaining)
        return {
          expiryDate: exc.expiryDate,
          dueText: `Overdue: ${overDays} day${overDays === 1 ? '' : 's'}`,
          isOverdue: true,
          isNear: false,
        }
      }
      return {
        expiryDate: exc.expiryDate,
        dueText: exc.daysRemaining === 0 ? 'Due today' : `Due in ${exc.daysRemaining} day${exc.daysRemaining === 1 ? '' : 's'}`,
        isOverdue: false,
        isNear: true,
      }
    }

    const matched = products.find((p) => p.sku === exc.sku)
    const rawExpiry = matched?.expiry || ''
    const parsed = parseIsoDateOnly(rawExpiry)
    if (!parsed) {
      return { expiryDate: exc.reportedDate || '—', dueText: '—', isOverdue: false, isNear: false }
    }
    const today = new Date()
    const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate())
    const diffDays = Math.round((parsed.getTime() - todayOnly.getTime()) / 86_400_000)
    if (diffDays < 0) {
      const overDays = Math.abs(diffDays)
      return {
        expiryDate: rawExpiry,
        dueText: `Overdue: ${overDays} day${overDays === 1 ? '' : 's'}`,
        isOverdue: true,
        isNear: false,
      }
    }
    return {
      expiryDate: rawExpiry,
      dueText: diffDays === 0 ? 'Due today' : `Due in ${diffDays} day${diffDays === 1 ? '' : 's'}`,
      isOverdue: false,
      isNear: true,
    }
  }

  const openActionModalForException = (exc: UnifiedExceptionRow) => {
    setActionModalExc(exc)
    setActionModalError('')
    const qtyStr = String(Math.max(1, exc.qty))
    setDealQty(qtyStr)
    setReturnQty(qtyStr)
    setCharityQty(qtyStr)

    const typeStr = String(exc.type)
    if (typeStr === 'Already Expired' || typeStr === 'Expired') {
      setDispositionMode('return')
      setReturnReason(RETURN_REASONS[0])
    } else {
      setDispositionMode('quick_deal')
      setDealDiscount(30)
      setDealReason(QUICK_DEAL_REASONS[0])
    }
    setDealCustomReason('')
    setReturnCustomReason('')
    setReturnNotes('')
    setCharityOrg(CHARITY_ORGANIZATIONS[0])
    setCharityCustomOrg('')
    setCharityNotes('')
  }

  const handleSubmitDisposition = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!actionModalExc) return
    const { expiryDate } = getRowExpiryInfo(actionModalExc)
    const nowLabel = new Date().toLocaleDateString('en-CA')

    if (dispositionMode === 'quick_deal') {
      const qtyNum = Number(dealQty)
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setActionModalError('Enter a valid quantity (1 or more).')
        return
      }
      const finalReason = dealReason === 'Other' ? dealCustomReason.trim() : dealReason
      if (!finalReason) {
        setActionModalError('Enter the reason for this Quick Deal.')
        return
      }
      const origPrice = resolveProductUnitPrice(actionModalExc.sku, actionModalExc.product)
      const dealPrice = computeDiscountedUnitPrice(origPrice, dealDiscount)
      setSavingDisposition(true)
      try {
        if (isRealMode && createExceptionDisposition) {
          await createExceptionDisposition({
            dispositionType: 'QuickDeal',
            exceptionId: actionModalExc.id,
            sku: actionModalExc.sku,
            productName: actionModalExc.product,
            qty: qtyNum,
            originalUnitPriceLkr: origPrice,
            discountPercent: dealDiscount,
            targetOrOrganization: dealBranch,
            reason: finalReason,
            expiryDate,
          })
        } else {
          updateDispositions((prev) => ({
            ...prev,
            quickDeals: [
              {
                id: `QD-${Date.now().toString().slice(-4)}`,
                exceptionId: actionModalExc.id,
                sku: actionModalExc.sku,
                productName: actionModalExc.product,
                qty: qtyNum,
                originalUnitPriceLkr: origPrice,
                discountPercent: dealDiscount,
                discountedUnitPriceLkr: dealPrice,
                targetBranch: dealBranch,
                reason: finalReason,
                expiryDate,
                createdAt: nowLabel,
                status: 'Sent to Branches' as const,
              },
              ...prev.quickDeals,
            ],
          }))
        }
        setActionModalExc(null)
        setNotice({
          title: 'Quick Deal Sent to Branches',
          desc: `${actionModalExc.product} (${qtyNum} units) sent to ${dealBranch} at ${dealDiscount}% discount (LKR ${dealPrice.toLocaleString()}/unit) — Reason: ${finalReason}.`,
        })
      } catch (err) {
        setActionModalError(err instanceof Error ? err.message : 'Unable to save Quick Deal.')
      } finally {
        setSavingDisposition(false)
      }
      return
    }

    if (dispositionMode === 'return') {
      const qtyNum = Number(returnQty)
      if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
        setActionModalError('Enter a valid return quantity (1 or more).')
        return
      }
      const finalReason = returnReason === 'Other' ? returnCustomReason.trim() : returnReason
      if (!finalReason) {
        setActionModalError('Enter the reason for returning to Purchasing Manager.')
        return
      }
      const finalNotes = returnNotes.trim() || 'Awaiting Purchasing Manager pickup / supplier credit confirmation.'
      setSavingDisposition(true)
      try {
        if (isRealMode && createExceptionDisposition) {
          await createExceptionDisposition({
            dispositionType: 'Return',
            exceptionId: actionModalExc.id,
            sku: actionModalExc.sku,
            productName: actionModalExc.product,
            qty: qtyNum,
            originalUnitPriceLkr: 0,
            discountPercent: 0,
            targetOrOrganization: 'Sakith Wijesinghe',
            reason: finalReason,
            notes: finalNotes,
            expiryDate,
          })
        } else {
          updateDispositions((prev) => ({
            ...prev,
            returns: [
              {
                id: `RET-${Date.now().toString().slice(-4)}`,
                exceptionId: actionModalExc.id,
                sku: actionModalExc.sku,
                productName: actionModalExc.product,
                qty: qtyNum,
                purchasingManager: 'Sakith Wijesinghe',
                reason: finalReason,
                notes: finalNotes,
                expiryDate,
                createdAt: nowLabel,
                status: 'Sent to Purchasing Manager' as const,
              },
              ...prev.returns,
            ],
          }))
        }
        setActionModalExc(null)
        setNotice({
          title: 'Return Sent to Purchasing Manager',
          desc: `${actionModalExc.product} (${qtyNum} units) logged for return to Purchasing Manager — Reason: ${finalReason}.`,
        })
      } catch (err) {
        setActionModalError(err instanceof Error ? err.message : 'Unable to send return.')
      } finally {
        setSavingDisposition(false)
      }
      return
    }

    const qtyNum = Number(charityQty)
    if (!Number.isInteger(qtyNum) || qtyNum <= 0) {
      setActionModalError('Enter a valid charity donation quantity (1 or more).')
      return
    }
    const finalOrg = charityOrg === 'Other' ? charityCustomOrg.trim() : charityOrg
    if (!finalOrg) {
      setActionModalError('Enter the charity organization name.')
      return
    }
    const finalCharityNotes = charityNotes.trim() || 'Cleared after warehouse quality screening for community donation.'
    setSavingDisposition(true)
    try {
      if (isRealMode && createExceptionDisposition) {
        await createExceptionDisposition({
          dispositionType: 'Charity',
          exceptionId: actionModalExc.id,
          sku: actionModalExc.sku,
          productName: actionModalExc.product,
          qty: qtyNum,
          originalUnitPriceLkr: 0,
          discountPercent: 0,
          targetOrOrganization: finalOrg,
          notes: finalCharityNotes,
          expiryDate,
        })
      } else {
        updateDispositions((prev) => ({
          ...prev,
          charities: [
            {
              id: `CHR-${Date.now().toString().slice(-4)}`,
              exceptionId: actionModalExc.id,
              sku: actionModalExc.sku,
              productName: actionModalExc.product,
              qty: qtyNum,
              organization: finalOrg,
              notes: finalCharityNotes,
              expiryDate,
              createdAt: nowLabel,
              status: 'Allocated to Charity' as const,
            },
            ...prev.charities,
          ],
        }))
      }
      setActionModalExc(null)
      setNotice({
        title: 'Charity Allocation Recorded',
        desc: `${actionModalExc.product} (${qtyNum} units) allocated to ${finalOrg}.`,
      })
    } catch (err) {
      setActionModalError(err instanceof Error ? err.message : 'Unable to record charity allocation.')
    } finally {
      setSavingDisposition(false)
    }
  }

  const resetFilters = () => {
    setSearch('')
    setTypeFilter('All')
    setZoneFilter('All')
    setPageIdx(1)
  }

  const handleIssueInstruction = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!instTitle.trim() || !instProduct.trim() || !instDetail.trim()) {
      setInstructionError('Title, product, and instruction details are required.')
      return
    }
    setInstructionError('')
    setSavingInstruction(true)
    try {
      await createManagerInstruction({
        title: instTitle.trim(),
        product: instProduct.trim(),
        detail: instDetail.trim(),
        tone: instTone,
      })
      setInstructionOpen(false)
      setInstTitle('')
      setInstDetail('')
      setNotice({
        title: 'Staff Instruction Issued',
        desc: `Sent operational directive "${instTitle.trim()}" to Warehouse Staff.`,
      })
    } catch (err) {
      setInstructionError(err instanceof Error ? err.message : 'Unable to issue instruction.')
    } finally {
      setSavingInstruction(false)
    }
  }

  const actionModalOrigPrice = actionModalExc
    ? resolveProductUnitPrice(actionModalExc.sku, actionModalExc.product)
    : 0
  const actionModalDealPrice = computeDiscountedUnitPrice(actionModalOrigPrice, dealDiscount)

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow">CENTRAL WAREHOUSE / EXCEPTIONS</span>
          <h2>Warehouse Exceptions</h2>
          <p>Monitor near-expiry &amp; expired inventory, configure near-expiry thresholds by product, and dispatch Quick Deal, Return, or Charity actions.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            onClick={() => {
              setInstructionError('')
              setInstProduct(filtered[0]?.product || products[0]?.name || '')
              setInstructionOpen(true)
            }}
          >
            Issue Staff Instruction
          </button>
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `warehouse-exceptions-${new Date().toISOString().slice(0, 10)}.csv`,
                ['ID', 'Product', 'SKU', 'Issue Status', 'Due / Overdue', 'Zone', 'Alert Window / Source', 'Expiry Date', 'Qty'],
                filtered.map((e) => {
                  const info = getRowExpiryInfo(e)
                  return [e.id, e.product, e.sku, e.type, info.dueText, e.zone, e.reportedDate, info.expiryDate, e.qty]
                })
              )
              setNotice({ title: 'Exception Records Exported', desc: 'Exception register exported to CSV.' })
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export Records</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards (Figma 782:32028) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Exceptions</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--blue">
              <WarehouseIcon name="exceptions" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{isRealMode ? combinedExceptions.length : combinedExceptions.length + 34}</span></div>
          <span className="wm-metric-foot">{nearExpiryCount} near expiry · {expiredCount} expired · {exceptions.length} reported</span>
        </div>
        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Open Issues</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="clock" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{(isRealMode ? openCount : openCount + 9)}</span></div>
          <span className="wm-metric-foot">Pending manager review or action</span>
        </div>
        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Critical / Expired</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--red">
              <WarehouseIcon name="alert" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{String((isRealMode ? criticalCount : criticalCount + 2)).padStart(2, '0')}</span></div>
          <span className="wm-metric-foot">{expiredCount} overdue past expiry</span>
        </div>
        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Dispositions &amp; Resolved</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="check" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {effectiveDispositions.quickDeals.length + effectiveDispositions.returns.length + effectiveDispositions.charities.length + (isRealMode ? resolvedCount : resolvedCount + 25)}
            </span>
          </div>
          <span className="wm-metric-foot">
            {effectiveDispositions.quickDeals.length} quick deals · {effectiveDispositions.returns.length} returns · {effectiveDispositions.charities.length} charity
          </span>
        </div>
      </div>

      {/* Simple Product Near-Expiry Date Rule Section */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Near-Expiry Alert Threshold by Product</h3>
          <p>Type or select a product, choose when near-expiry alerts start, and save to update the Exception Register below.</p>
        </div>

        <div className="wm-simple-expiry-row">
          <div
            className="wm-product-combo"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setProductDropdownOpen(false)
              }
            }}
          >
            <label className="wm-label">PRODUCT NAME</label>
            <div className="wm-product-combo-input-wrap">
              <input
                type="text"
                className="wm-input"
                value={productSearchText}
                placeholder="Type product name or click to select..."
                onFocus={() => setProductDropdownOpen(true)}
                onChange={(e) => {
                  setProductSearchText(e.target.value)
                  setProductFilterActive(true)
                  setProductDropdownOpen(true)
                }}
              />
              <button
                type="button"
                className="wm-product-combo-toggle"
                aria-label="Toggle product list"
                onMouseDown={(ev) => ev.preventDefault()}
                onClick={() => {
                  setProductFilterActive(false)
                  setProductDropdownOpen((prev) => !prev)
                }}
              >
                ▾
              </button>
            </div>
            {productDropdownOpen && (
              <div className="wm-product-combo-menu" role="listbox" aria-label="Select product">
                {ruleDropdownProducts.length === 0 ? (
                  <div className="wm-product-combo-empty">No matching products found.</div>
                ) : (
                  ruleDropdownProducts.map((p) => (
                    <button
                      key={p.sku}
                      type="button"
                      className={`wm-product-combo-option ${p.sku === effectiveRuleSku ? 'active' : ''}`}
                      onMouseDown={(ev) => {
                        ev.preventDefault()
                        handleSelectRuleProduct(p.sku)
                      }}
                    >
                      <span>{p.name}</span>
                      <small>{p.sku} · Exp {p.expiry || 'N/A'}</small>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="wm-field">
            <label>NEAR-EXPIRY PERIOD</label>
            <select
              className="wm-select"
              value={rulePreset}
              onChange={(e) => {
                const val = e.target.value
                setRulePreset(val)
                if (val !== 'custom') setRuleCustomDays(val)
              }}
            >
              {NEAR_EXPIRY_PRESETS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
              <option value="custom">Custom days...</option>
            </select>
          </div>

          {rulePreset === 'custom' && (
            <div className="wm-field" style={{ maxWidth: '130px' }}>
              <label>CUSTOM DAYS</label>
              <input
                type="number"
                min={1}
                max={3650}
                className="wm-input"
                value={ruleCustomDays}
                onChange={(e) => setRuleCustomDays(e.target.value)}
                placeholder="Days"
              />
            </div>
          )}

          <div className="wm-field" style={{ alignSelf: 'end' }}>
            <button
              type="button"
              className="wm-btn wm-btn--primary"
              style={{ height: '38px' }}
              onClick={() => { void handleSaveProductRule() }}
              disabled={!effectiveRuleSku || savingRule}
            >
              {savingRule ? 'Saving…' : 'Save'}
            </button>
          </div>
        </div>
      </section>

      {/* Exception Register & Filters */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Exception Register</h3>
          <p>Review product, issue status, due / overdue countdown, zone, expiry date, and click Action to launch Quick Deal, Return, or Charity.</p>
        </div>

        <div className="wm-filter-grid--4 wm-filter-grid">
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search ID, product, SKU, reporter…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPageIdx(1)
              }}
            />
          </div>
          <select
            className="wm-select"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value)
              setPageIdx(1)
            }}
          >
            <option value="All">All Issue Statuses</option>
            <option value="Near Expiry">Near Expiry</option>
            <option value="Already Expired">Already Expired</option>
            <option value="Damaged in transit">Damaged in transit</option>
            <option value="Expiry within 48h">Expiry within 48h</option>
            <option value="Temperature break">Temperature break</option>
            <option value="Damaged">Damaged</option>
            <option value="Expired">Expired</option>
          </select>
          <select
            className="wm-select"
            value={zoneFilter}
            onChange={(e) => {
              setZoneFilter(e.target.value)
              setPageIdx(1)
            }}
            aria-label="Filter by zone"
          >
            {zoneOptions.map((z) => (
              <option key={z} value={z}>
                {z === 'All' ? 'All Zones' : z}
              </option>
            ))}
          </select>
          <button type="button" className="wm-btn wm-btn--tint" onClick={resetFilters}>
            Reset Filters
          </button>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Product</th>
                <th>Issue Status</th>
                <th>Due / Overdue</th>
                <th>Zone / Alert Window</th>
                <th>Expiry Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {pagedExceptions.length === 0 && (
                <tr><td className="wm-empty-cell" colSpan={7}>No exceptions match this view.</td></tr>
              )}
              {pagedExceptions.map((exc) => {
                const isAuto = isAutoExpiryCase(exc)
                const expiryInfo = getRowExpiryInfo(exc)
                return (
                  <tr key={exc.id}>
                    <td><strong className="wm-text-primary">{exc.id}</strong></td>
                    <td>
                      <strong>{exc.product}</strong>
                      <small className="wm-d-block wm-td-muted">
                        {exc.sku} · {exc.qty} units
                        {isAuto ? ` · ${exc.thresholdLabel}` : ''}
                      </small>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          String(exc.type) === 'Already Expired' || String(exc.type) === 'Expired'
                            ? 'wm-status-pill--error'
                            : exc.type === 'Near Expiry' || exc.type === 'Expiry within 48h'
                            ? 'wm-status-pill--pending'
                            : 'wm-status-pill--blue'
                        }`}
                      >
                        {exc.type}
                      </span>
                    </td>
                    <td>
                      <span
                        className={
                          expiryInfo.isOverdue
                            ? 'wm-text-red'
                            : expiryInfo.isNear
                            ? 'wm-text-amber'
                            : 'wm-td-muted'
                        }
                        style={{ fontWeight: 700, fontSize: '12px' }}
                      >
                        {expiryInfo.dueText}
                      </span>
                    </td>
                    <td>
                      <strong>{exc.zone}</strong>
                      <small className="wm-d-block wm-td-muted">
                        {isAuto ? `${exc.alertStartDate} → ${exc.expiryDate}` : exc.reportedBy}
                      </small>
                    </td>
                    <td className="wm-td-muted">
                      <strong>{expiryInfo.expiryDate}</strong>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="wm-eye-btn"
                        aria-label={`Open action modal for ${exc.product}`}
                        title="Quick Deal / Return / Charity Action"
                        onClick={() => openActionModalForException(exc)}
                      >
                        <WarehouseIcon name="adjustments" size={16} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
            {Math.min(safePage * rowsPerPage, filtered.length)} of {filtered.length} exceptions
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              aria-label="Rows per page for exceptions"
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value))
                setPageIdx(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage <= 1}
              onClick={() => setPageIdx((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safePage}</span>
            <span>of {totalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage >= totalPages}
              onClick={() => setPageIdx((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Separate Disposition Sections Below: Quick Deal, Return (Purchasing Manager), Charity */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Quick Deals Sent to Branches</h3>
            <p>Discounted branch clearance deals created from near-expiry or exception stock (0% – 100% price reduction).</p>
          </div>
          <span className="wm-status-pill wm-status-pill--pending">{effectiveDispositions.quickDeals.length} Quick Deals</span>
        </div>
        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Deal ID</th>
                <th>Product / SKU</th>
                <th>Target Branch</th>
                <th>Quantity</th>
                <th>Discount &amp; Price</th>
                <th>Reason</th>
                <th>Expiry Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {effectiveDispositions.quickDeals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="wm-empty-cell">
                    No quick deals recorded yet. Click an Action icon in the Exception Register above to create one.
                  </td>
                </tr>
              ) : (
                effectiveDispositions.quickDeals.map((qd) => (
                  <tr key={qd.id}>
                    <td><strong className="wm-text-primary">{qd.id}</strong></td>
                    <td>
                      <strong>{qd.productName}</strong>
                      <small className="wm-d-block wm-td-muted">{qd.sku} · {qd.createdAt}</small>
                    </td>
                    <td>{qd.targetBranch}</td>
                    <td><strong>{qd.qty} units</strong></td>
                    <td>
                      <strong>{qd.discountPercent}% off · LKR {qd.discountedUnitPriceLkr.toLocaleString()}/unit</strong>
                      <small className="wm-d-block wm-td-muted">Original: LKR {qd.originalUnitPriceLkr.toLocaleString()}</small>
                    </td>
                    <td>{qd.reason}</td>
                    <td className="wm-td-muted">{qd.expiryDate}</td>
                    <td><span className="wm-status-pill wm-status-pill--resolved">{qd.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
            {Math.min(safePage * rowsPerPage, filtered.length)} of {filtered.length} exceptions
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              aria-label="Rows per page for exceptions"
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value))
                setPageIdx(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage <= 1}
              onClick={() => setPageIdx((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safePage}</span>
            <span>of {totalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage >= totalPages}
              onClick={() => setPageIdx((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Returns Sent to Purchasing Manager</h3>
            <p>Expired, damaged, or rejected exception batches routed back to Purchasing Manager for supplier credit or replacement.</p>
          </div>
          <span className="wm-status-pill wm-status-pill--error">{effectiveDispositions.returns.length} Returns</span>
        </div>
        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Return ID</th>
                <th>Product / SKU</th>
                <th>Purchasing Manager</th>
                <th>Quantity</th>
                <th>Return Reason</th>
                <th>Notes</th>
                <th>Expiry Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {effectiveDispositions.returns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="wm-empty-cell">
                    No returns sent to Purchasing Manager yet.
                  </td>
                </tr>
              ) : (
                effectiveDispositions.returns.map((ret) => (
                  <tr key={ret.id}>
                    <td><strong className="wm-text-primary">{ret.id}</strong></td>
                    <td>
                      <strong>{ret.productName}</strong>
                      <small className="wm-d-block wm-td-muted">{ret.sku} · {ret.createdAt}</small>
                    </td>
                    <td>{ret.purchasingManager}</td>
                    <td><strong>{ret.qty} units</strong></td>
                    <td>{ret.reason}</td>
                    <td className="wm-td-muted">{ret.notes}</td>
                    <td className="wm-td-muted">{ret.expiryDate}</td>
                    <td><span className="wm-status-pill wm-status-pill--blue">{ret.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
            {Math.min(safePage * rowsPerPage, filtered.length)} of {filtered.length} exceptions
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              aria-label="Rows per page for exceptions"
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value))
                setPageIdx(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage <= 1}
              onClick={() => setPageIdx((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safePage}</span>
            <span>of {totalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage >= totalPages}
              onClick={() => setPageIdx((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Charity Allocations</h3>
            <p>Usable stock not routed to branch Quick Deals or Purchasing Returns, donated to partner charity organizations.</p>
          </div>
          <span className="wm-status-pill wm-status-pill--blue">{effectiveDispositions.charities.length} Charity Records</span>
        </div>
        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Charity ID</th>
                <th>Product / SKU</th>
                <th>Organization</th>
                <th>Quantity</th>
                <th>Notes</th>
                <th>Expiry Date</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {effectiveDispositions.charities.length === 0 ? (
                <tr>
                  <td colSpan={7} className="wm-empty-cell">
                    No charity allocations recorded yet.
                  </td>
                </tr>
              ) : (
                effectiveDispositions.charities.map((ch) => (
                  <tr key={ch.id}>
                    <td><strong className="wm-text-primary">{ch.id}</strong></td>
                    <td>
                      <strong>{ch.productName}</strong>
                      <small className="wm-d-block wm-td-muted">{ch.sku} · {ch.createdAt}</small>
                    </td>
                    <td><strong>{ch.organization}</strong></td>
                    <td><strong>{ch.qty} units</strong></td>
                    <td className="wm-td-muted">{ch.notes}</td>
                    <td className="wm-td-muted">{ch.expiryDate}</td>
                    <td><span className="wm-status-pill wm-status-pill--resolved">{ch.status}</span></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filtered.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
            {Math.min(safePage * rowsPerPage, filtered.length)} of {filtered.length} exceptions
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
              aria-label="Rows per page for exceptions"
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value))
                setPageIdx(1)
              }}
            >
              <option value={4}>4</option>
              <option value={8}>8</option>
              <option value={12}>12</option>
              <option value={20}>20</option>
            </select>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage <= 1}
              onClick={() => setPageIdx((p) => Math.max(1, p - 1))}
            >
              Previous
            </button>
            <span className="wm-page-num">{safePage}</span>
            <span>of {totalPages}</span>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              disabled={safePage >= totalPages}
              onClick={() => setPageIdx((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Exception Handling Workflow Bar */}
      <section className="wm-card" style={{ padding: '16px 20px' }}>
        <strong style={{ fontSize: '14px' }}>Exception handling workflow</strong>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '12px', color: 'var(--wm-text-secondary)' }}>
          <span>Detected / Reported &nbsp;→&nbsp; Quick Deal / Return / Charity &nbsp;→&nbsp; Resolved</span>
          <span className="wm-td-muted">Keep decisions and notes in the audit history.</span>
        </div>
      </section>

      {/* Action Alert Modal: Quick Deal / Return / Charity */}
      {actionModalExc && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setActionModalExc(null)}
        >
          <div className="wm-modal-card wm-action-alert-modal" role="dialog" aria-modal="true" aria-label="Exception Action Dispatch">
            <button
              type="button"
              className="wm-modal-close"
              onClick={() => setActionModalExc(null)}
              aria-label="Close"
            >
              ×
            </button>

            <span className="wm-eyebrow">EXCEPTION DISPOSITION ACTION</span>
            <h2 style={{ marginBottom: '4px' }}>{actionModalExc.product}</h2>
            <p style={{ marginTop: 0, fontSize: '12.5px', color: 'var(--wm-text-muted)' }}>
              {actionModalExc.sku} · {actionModalExc.type} · {getRowExpiryInfo(actionModalExc).dueText} · Expiry: {getRowExpiryInfo(actionModalExc).expiryDate} · Available: {actionModalExc.qty} units
            </p>

            <div className="wm-disposition-tabs" role="tablist" aria-label="Select exception action type">
              <button
                type="button"
                role="tab"
                aria-selected={dispositionMode === 'quick_deal'}
                className={`wm-disposition-tab ${dispositionMode === 'quick_deal' ? 'active' : ''}`}
                onClick={() => {
                  setDispositionMode('quick_deal')
                  setActionModalError('')
                }}
              >
                Quick Deal (Branches)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dispositionMode === 'return'}
                className={`wm-disposition-tab ${dispositionMode === 'return' ? 'active' : ''}`}
                onClick={() => {
                  setDispositionMode('return')
                  setActionModalError('')
                }}
              >
                Return (Purchasing Manager)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dispositionMode === 'charity'}
                className={`wm-disposition-tab ${dispositionMode === 'charity' ? 'active' : ''}`}
                onClick={() => {
                  setDispositionMode('charity')
                  setActionModalError('')
                }}
              >
                Charity (Donation)
              </button>
            </div>

            <form onSubmit={(e) => { void handleSubmitDisposition(e) }} className="wm-form-vertical" style={{ marginTop: '14px' }}>
              {dispositionMode === 'quick_deal' && (
                <>
                  <div className="wm-field">
                    <label>SELECT PRICE REDUCTION PERCENTAGE FOR BRANCHES *</label>
                    <div className="wm-discount-grid">
                      {QUICK_DEAL_DISCOUNTS.map((pct) => (
                        <button
                          key={pct}
                          type="button"
                          className={`wm-discount-btn ${dealDiscount === pct ? 'active' : ''}`}
                          onClick={() => setDealDiscount(pct)}
                        >
                          {pct}% Off
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="wm-deal-price-preview">
                    <div>
                      <span>Original Price / Unit</span>
                      <strong>LKR {actionModalOrigPrice.toLocaleString()}</strong>
                    </div>
                    <div>
                      <span>Quick Deal Price ({dealDiscount}% Off)</span>
                      <strong className="wm-text-primary">
                        {dealDiscount === 100 ? 'LKR 0 (100% Off)' : `LKR ${actionModalDealPrice.toLocaleString()} / unit`}
                      </strong>
                    </div>
                    <div>
                      <span>Total Deal Value ({Number(dealQty) || 0} units)</span>
                      <strong>LKR {(actionModalDealPrice * Math.max(0, Number(dealQty) || 0)).toLocaleString()}</strong>
                    </div>
                  </div>

                  <div className="wm-form-grid-2">
                    <div className="wm-field">
                      <label>TARGET BRANCH *</label>
                      <select
                        className="wm-select"
                        value={dealBranch}
                        onChange={(e) => setDealBranch(e.target.value)}
                      >
                        {BRANCH_OPTIONS.map((b) => (
                          <option key={b} value={b}>{b}</option>
                        ))}
                      </select>
                    </div>
                    <div className="wm-field">
                      <label>QUANTITY TO SEND *</label>
                      <input
                        type="number"
                        min={1}
                        className="wm-input"
                        value={dealQty}
                        onChange={(e) => setDealQty(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  <div className="wm-field">
                    <label>QUICK DEAL REASON *</label>
                    <select
                      className="wm-select"
                      value={dealReason}
                      onChange={(e) => setDealReason(e.target.value)}
                    >
                      {QUICK_DEAL_REASONS.map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </div>

                  {dealReason === 'Other' && (
                    <div className="wm-field">
                      <label>TYPE CUSTOM REASON *</label>
                      <input
                        className="wm-input"
                        value={dealCustomReason}
                        onChange={(e) => setDealCustomReason(e.target.value)}
                        placeholder="Enter reason for this quick deal..."
                        required
                      />
                    </div>
                  )}
                </>
              )}

              {dispositionMode === 'return' && (
                <>
                  <div className="wm-deal-price-preview">
                    <div>
                      <span>Destination</span>
                      <strong>Purchasing Manager (Sakith Wijesinghe)</strong>
                    </div>
                    <div>
                      <span>Product / Expiry</span>
                      <strong>{actionModalExc.sku} · {getRowExpiryInfo(actionModalExc).expiryDate}</strong>
                    </div>
                  </div>

                  <div className="wm-form-grid-2">
                    <div className="wm-field">
                      <label>RETURN QUANTITY *</label>
                      <input
                        type="number"
                        min={1}
                        className="wm-input"
                        value={returnQty}
                        onChange={(e) => setReturnQty(e.target.value)}
                        required
                      />
                    </div>
                    <div className="wm-field">
                      <label>RETURN REASON *</label>
                      <select
                        className="wm-select"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                      >
                        {RETURN_REASONS.map((r) => (
                          <option key={r} value={r}>{r}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {returnReason === 'Other' && (
                    <div className="wm-field">
                      <label>TYPE CUSTOM RETURN REASON *</label>
                      <input
                        className="wm-input"
                        value={returnCustomReason}
                        onChange={(e) => setReturnCustomReason(e.target.value)}
                        placeholder="Enter return reason..."
                        required
                      />
                    </div>
                  )}

                  <div className="wm-field">
                    <label>NOTES FOR PURCHASING MANAGER</label>
                    <textarea
                      rows={3}
                      className="wm-textarea"
                      value={returnNotes}
                      onChange={(e) => setReturnNotes(e.target.value)}
                      placeholder="Optional credit note or pickup details..."
                    />
                  </div>
                </>
              )}

              {dispositionMode === 'charity' && (
                <>
                  <div className="wm-form-grid-2">
                    <div className="wm-field">
                      <label>CHARITY ORGANIZATION *</label>
                      <select
                        className="wm-select"
                        value={charityOrg}
                        onChange={(e) => setCharityOrg(e.target.value)}
                      >
                        {CHARITY_ORGANIZATIONS.map((org) => (
                          <option key={org} value={org}>{org}</option>
                        ))}
                      </select>
                    </div>
                    <div className="wm-field">
                      <label>QUANTITY TO DONATE *</label>
                      <input
                        type="number"
                        min={1}
                        className="wm-input"
                        value={charityQty}
                        onChange={(e) => setCharityQty(e.target.value)}
                        required
                      />
                    </div>
                  </div>

                  {charityOrg === 'Other' && (
                    <div className="wm-field">
                      <label>TYPE ORGANIZATION NAME *</label>
                      <input
                        className="wm-input"
                        value={charityCustomOrg}
                        onChange={(e) => setCharityCustomOrg(e.target.value)}
                        placeholder="Enter charity organization name..."
                        required
                      />
                    </div>
                  )}

                  <div className="wm-field">
                    <label>HANDLING &amp; VERIFICATION NOTES</label>
                    <textarea
                      rows={3}
                      className="wm-textarea"
                      value={charityNotes}
                      onChange={(e) => setCharityNotes(e.target.value)}
                      placeholder="Record quality screening / dispatch details..."
                    />
                  </div>
                </>
              )}

              {actionModalError && (
                <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
                  {actionModalError}
                </p>
              )}

              <div className="wm-modal-btn-row">
                <button type="button" className="wm-btn wm-btn--outline" onClick={() => setActionModalExc(null)}>
                  Cancel
                </button>
                <button type="submit" className="wm-btn wm-btn--primary" disabled={savingDisposition}>
                  {savingDisposition
                    ? 'Saving…'
                    : dispositionMode === 'quick_deal'
                    ? `Send ${dealDiscount}% Quick Deal to Branches`
                    : dispositionMode === 'return'
                    ? 'Send Return to Purchasing Manager'
                    : 'Confirm Charity Allocation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {instructionOpen && (
        <div
          className="wm-modal-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setInstructionOpen(false)}
        >
          <div className="wm-modal-card">
            <button type="button" className="wm-modal-close" onClick={() => setInstructionOpen(false)}>×</button>
            <h2>Issue Staff Instruction</h2>
            <form onSubmit={(e) => { void handleIssueInstruction(e) }} className="wm-form-vertical">
              <div className="wm-field">
                <label>Instruction Title</label>
                <input
                  className="wm-input"
                  placeholder="e.g. Quarantine expired batch or prioritize FEFO dispatch"
                  value={instTitle}
                  onChange={(e) => setInstTitle(e.target.value)}
                  required
                />
              </div>
              <div className="wm-form-grid-2">
                <div className="wm-field">
                  <label>Affected Product</label>
                  <input
                    className="wm-input"
                    value={instProduct}
                    onChange={(e) => setInstProduct(e.target.value)}
                    required
                  />
                </div>
                <div className="wm-field">
                  <label>Priority</label>
                  <select className="wm-select" value={instTone} onChange={(e) => setInstTone(e.target.value as 'amber' | 'red' | 'blue')}>
                    <option value="amber">Warning</option>
                    <option value="red">Critical</option>
                    <option value="blue">Standard</option>
                  </select>
                </div>
              </div>
              <div className="wm-field">
                <label>Instruction Details</label>
                <textarea
                  rows={3}
                  className="wm-textarea"
                  value={instDetail}
                  onChange={(e) => setInstDetail(e.target.value)}
                  required
                />
              </div>
              {instructionError && (
                <p className="wm-text-red" style={{ fontSize: '12.5px', margin: 0 }} role="alert">
                  {instructionError}
                </p>
              )}
              <div className="wm-modal-btn-row">
                <button type="button" className="wm-btn wm-btn--outline" onClick={() => setInstructionOpen(false)}>Cancel</button>
                <button type="submit" className="wm-btn wm-btn--primary" disabled={savingInstruction}>
                  {savingInstruction ? 'Sending...' : 'Send Instruction'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {notice && (
        <WarehouseConfirmModal
          title={notice.title}
          description={notice.desc}
          badgeText="Saved"
          backLabel="Done"
          onClose={() => setNotice(null)}
        />
      )}
    </div>
  )
}
