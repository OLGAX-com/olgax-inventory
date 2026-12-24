import { useMemo, useState } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseException } from '../data/warehouseStore'
import { ResolveExceptionModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import {
  buildAutoExpiryAlerts,
  evaluateProductExpiryMonitoring,
  formatThresholdWindowLabel,
  loadNearExpiryRules,
  NEAR_EXPIRY_PRESETS,
  saveNearExpiryRules,
  type AutoExpiryAlertRecord,
  type NearExpiryRuleConfig,
} from '../data/expiryRulesAndSpecs'

type UnifiedExceptionRow =
  | AutoExpiryAlertRecord
  | (WarehouseException & { isAutoExpiry?: false })

function isAutoExpiryCase(row: UnifiedExceptionRow): row is AutoExpiryAlertRecord {
  return 'isAutoExpiry' in row && row.isAutoExpiry === true
}

export function ExceptionsPage() {
  const { exceptions, products, addExceptionNote, createManagerInstruction, isRealMode } = useWarehouse()

  const [expiryRules, setExpiryRules] = useState<NearExpiryRuleConfig>(() => loadNearExpiryRules())
  const [defaultPreset, setDefaultPreset] = useState<string>(() => {
    const initial = loadNearExpiryRules().defaultDays
    return NEAR_EXPIRY_PRESETS.some((p) => p.days === initial) ? String(initial) : 'custom'
  })
  const [defaultCustomDays, setDefaultCustomDays] = useState<string>(() =>
    String(loadNearExpiryRules().defaultDays)
  )

  const [ruleSku, setRuleSku] = useState<string>(() => products[0]?.sku || '')
  const [rulePreset, setRulePreset] = useState<string>('7')
  const [ruleCustomDays, setRuleCustomDays] = useState<string>('7')

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [priorityFilter, setPriorityFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [zoneFilter, setZoneFilter] = useState('All')
  const [selectedId, setSelectedId] = useState<string>('')
  const [noteInput, setNoteInput] = useState('')
  const [statusOverrides, setStatusOverrides] = useState<Record<string, 'Open' | 'Investigating' | 'Resolved'>>({})
  const [actionOverrides, setActionOverrides] = useState<Record<string, string>>({})
  const [instructionOpen, setInstructionOpen] = useState(false)
  const [instTitle, setInstTitle] = useState('')
  const [instProduct, setInstProduct] = useState('')
  const [instDetail, setInstDetail] = useState('')
  const [instTone, setInstTone] = useState<'amber' | 'red' | 'blue'>('amber')
  const [savingInstruction, setSavingInstruction] = useState(false)
  const [instructionError, setInstructionError] = useState('')
  const [resolveModalExc, setResolveModalExc] = useState<WarehouseException | null>(null)
  const [notice, setNotice] = useState<{ title: string; desc: string } | null>(null)

  const effectiveRuleSku = ruleSku || products[0]?.sku || ''

  const autoExpiryAlerts = useMemo(
    () => buildAutoExpiryAlerts(products, expiryRules),
    [products, expiryRules]
  )

  const combinedExceptions = useMemo<UnifiedExceptionRow[]>(
    () => [...autoExpiryAlerts, ...exceptions.map((e) => ({ ...e, isAutoExpiry: false as const }))],
    [autoExpiryAlerts, exceptions]
  )

  const selectedProductForRule = useMemo(
    () => products.find((p) => p.sku === effectiveRuleSku),
    [products, effectiveRuleSku]
  )

  const previewDays = useMemo(() => {
    const raw = rulePreset === 'custom' ? Number(ruleCustomDays) : Number(rulePreset)
    return Number.isFinite(raw) && raw >= 1 ? Math.round(raw) : expiryRules.defaultDays
  }, [rulePreset, ruleCustomDays, expiryRules.defaultDays])

  const selectedProductRulePreview = useMemo(() => {
    if (!selectedProductForRule) return null
    const tempRules: NearExpiryRuleConfig = {
      ...expiryRules,
      productDays: {
        ...expiryRules.productDays,
        [selectedProductForRule.sku]: previewDays,
      },
    }
    return evaluateProductExpiryMonitoring(selectedProductForRule, tempRules)
  }, [selectedProductForRule, expiryRules, previewDays])

  const filtered = useMemo(() => {
    return combinedExceptions.filter((e) => {
      const mSearch =
        search === '' ||
        e.id.toLowerCase().includes(search.toLowerCase()) ||
        e.product.toLowerCase().includes(search.toLowerCase()) ||
        e.sku.toLowerCase().includes(search.toLowerCase()) ||
        e.reportedBy.toLowerCase().includes(search.toLowerCase())
      const mType = typeFilter === 'All' || e.type === typeFilter
      const mPri = priorityFilter === 'All' || e.severity === priorityFilter
      const mStat = statusFilter === 'All' || e.status === statusFilter
      const mZone = zoneFilter === 'All' || e.zone.includes(zoneFilter)
      return mSearch && mType && mPri && mStat && mZone
    })
  }, [combinedExceptions, search, typeFilter, priorityFilter, statusFilter, zoneFilter])

  const selectedExc = filtered.find((e) => e.id === selectedId) || filtered[0]

  const openCount = combinedExceptions.filter((e) => e.status !== 'Resolved').length
  const criticalCount = combinedExceptions.filter((e) => e.severity === 'High' && e.status !== 'Resolved').length
  const resolvedCount = combinedExceptions.filter((e) => e.status === 'Resolved').length
  const nearExpiryCount = autoExpiryAlerts.filter((a) => a.type === 'Near Expiry' && a.status !== 'Resolved').length
  const expiredCount = autoExpiryAlerts.filter((a) => a.type === 'Already Expired' && a.status !== 'Resolved').length

  const updateRules = (updater: (prev: NearExpiryRuleConfig) => NearExpiryRuleConfig) => {
    setExpiryRules((prev) => {
      const next = updater(prev)
      saveNearExpiryRules(next)
      return next
    })
  }

  const handleApplyDefaultWindow = () => {
    const days = defaultPreset === 'custom' ? Number(defaultCustomDays) : Number(defaultPreset)
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      setNotice({
        title: 'Invalid Days Threshold',
        desc: 'Enter a valid number of days between 1 and 3650 for the default near-expiry window.',
      })
      return
    }
    const rounded = Math.round(days)
    updateRules((prev) => ({ ...prev, defaultDays: rounded }))
    setNotice({
      title: 'Default Near-Expiry Window Updated',
      desc: `Inventory expiry monitor now flags products entering ${formatThresholdWindowLabel(rounded)}.`,
    })
  }

  const handleSaveProductRule = () => {
    if (!effectiveRuleSku) return
    const days = rulePreset === 'custom' ? Number(ruleCustomDays) : Number(rulePreset)
    if (!Number.isFinite(days) || days < 1 || days > 3650) {
      setNotice({
        title: 'Invalid Product Threshold',
        desc: 'Enter a valid number of days between 1 and 3650 for this product rule.',
      })
      return
    }
    const rounded = Math.round(days)
    const prod = products.find((p) => p.sku === effectiveRuleSku)
    updateRules((prev) => ({
      ...prev,
      productDays: {
        ...prev.productDays,
        [effectiveRuleSku]: rounded,
      },
    }))
    setNotice({
      title: 'Product Near-Expiry Rule Saved',
      desc: `${prod?.name || effectiveRuleSku} will auto-flag ${formatThresholdWindowLabel(rounded)}.`,
    })
  }

  const handleRemoveProductRule = (sku: string) => {
    updateRules((prev) => {
      const nextProductDays = { ...prev.productDays }
      delete nextProductDays[sku]
      return { ...prev, productDays: nextProductDays }
    })
  }

  const resetFilters = () => {
    setSearch('')
    setTypeFilter('All')
    setPriorityFilter('All')
    setStatusFilter('All')
    setZoneFilter('All')
  }

  const handleSaveNotes = async () => {
    if (!selectedExc) return
    const text = noteInput.trim() || (isRealMode && !isAutoExpiryCase(selectedExc) ? '' : selectedExc.notes)
    if (!text) return
    const chosenStatus = statusOverrides[selectedExc.id] ?? selectedExc.status
    const chosenAction = actionOverrides[selectedExc.id] ?? selectedExc.actionRequired

    if (isAutoExpiryCase(selectedExc)) {
      updateRules((prev) => ({
        ...prev,
        autoCaseOverrides: {
          ...prev.autoCaseOverrides,
          [selectedExc.id]: {
            status: chosenStatus,
            notes: text,
            actionRequired: chosenAction,
          },
        },
      }))
      setNoteInput('')
      setNotice({
        title: 'Expiry Case Updated',
        desc: `Updated investigation notes & status (${chosenStatus}) for ${selectedExc.product}.`,
      })
      return
    }

    if (await addExceptionNote(selectedExc.id, text, chosenStatus, chosenAction) === false) return
    setNoteInput('')
    setNotice({
      title: 'Investigation Notes Saved',
      desc: isRealMode ? 'Investigation notes and case status were saved.' : `Updated investigation notes and next action ("${chosenAction}") for ${selectedExc.id}.`,
    })
  }

  const handleMarkAutoResolved = () => {
    if (!selectedExc || !isAutoExpiryCase(selectedExc)) return
    const nextNote = noteInput.trim() || selectedExc.notes
    const nextAction = actionOverrides[selectedExc.id] ?? selectedExc.actionRequired
    updateRules((prev) => ({
      ...prev,
      autoCaseOverrides: {
        ...prev.autoCaseOverrides,
        [selectedExc.id]: {
          status: 'Resolved',
          notes: nextNote,
          actionRequired: nextAction,
        },
      },
    }))
    setNoteInput('')
    setNotice({
      title: 'Expiry Exception Marked Resolved',
      desc: `${selectedExc.product} (${selectedExc.sku}) has been marked Resolved.`,
    })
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

  const customRuleEntries = Object.entries(expiryRules.productDays)

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <span className="wm-eyebrow">CENTRAL WAREHOUSE / EXCEPTIONS</span>
          <h2>Warehouse Exceptions</h2>
          <p>Monitor reported issues, auto-detected near-expiry &amp; expired inventory, and custom product expiry thresholds.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary wm-btn--sm"
            onClick={() => {
              setInstructionError('')
              setInstProduct(selectedExc?.product || products[0]?.name || '')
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
                ['ID', 'SKU', 'Product', 'Zone', 'Type', 'Severity', 'Qty', 'Reported By', 'Date / Window', 'Status', 'Notes'],
                filtered.map((e) => [e.id, e.sku, e.product, e.zone, e.type, e.severity, e.qty, e.reportedBy, e.reportedDate, e.status, e.notes])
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
          <span className="wm-metric-foot">{expiredCount} past expiry · urgent attention</span>
        </div>
        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Resolved</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="check" size={22} />
            </span>
          </div>
          <div className="wm-metric-val-row"><span className="wm-metric-val">{(isRealMode ? resolvedCount : resolvedCount + 25)}</span></div>
          <span className="wm-metric-foot">Closed &amp; approved investigations</span>
        </div>
      </div>

      {/* Near-Expiry Threshold & Product Rule Configuration */}
      <section className="wm-card wm-expiry-rules-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Near-Expiry Alert Schedule &amp; Product Rules</h3>
            <p>
              Automatically flags inventory items (including products scanned by Warehouse Staff) when their expiry date falls inside the configured window. Customize globally or per product.
            </p>
          </div>
          <span className="wm-status-pill wm-status-pill--blue">
            Default: {formatThresholdWindowLabel(expiryRules.defaultDays)}
          </span>
        </div>

        <div className="wm-expiry-rules-grid">
          <div className="wm-expiry-rule-block">
            <label className="wm-label">DEFAULT NEAR-EXPIRY WINDOW (ALL PRODUCTS)</label>
            <div className="wm-expiry-rule-row">
              <select
                className="wm-select"
                value={defaultPreset}
                onChange={(e) => {
                  const val = e.target.value
                  setDefaultPreset(val)
                  if (val !== 'custom') setDefaultCustomDays(val)
                }}
              >
                {NEAR_EXPIRY_PRESETS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
                <option value="custom">Custom days...</option>
              </select>
              {defaultPreset === 'custom' && (
                <input
                  type="number"
                  min={1}
                  max={3650}
                  className="wm-input"
                  style={{ width: '110px' }}
                  value={defaultCustomDays}
                  onChange={(e) => setDefaultCustomDays(e.target.value)}
                  placeholder="Days"
                />
              )}
              <button
                type="button"
                className="wm-btn wm-btn--outline wm-btn--sm"
                onClick={handleApplyDefaultWindow}
              >
                Apply Default
              </button>
            </div>
          </div>

          <div className="wm-expiry-rule-block">
            <label className="wm-label">SET CUSTOM NEAR-EXPIRY DATE WINDOW BY PRODUCT</label>
            <div className="wm-expiry-rule-row">
              <select
                className="wm-select"
                value={effectiveRuleSku}
                onChange={(e) => {
                  const nextSku = e.target.value
                  setRuleSku(nextSku)
                  const existingDays = expiryRules.productDays[nextSku] ?? expiryRules.defaultDays
                  const presetMatch = NEAR_EXPIRY_PRESETS.find((p) => p.days === existingDays)
                  setRulePreset(presetMatch ? presetMatch.value : 'custom')
                  setRuleCustomDays(String(existingDays))
                }}
              >
                {products.map((p) => (
                  <option key={p.sku} value={p.sku}>
                    {p.name} ({p.sku} · Exp {p.expiry || 'N/A'})
                  </option>
                ))}
              </select>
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
              {rulePreset === 'custom' && (
                <input
                  type="number"
                  min={1}
                  max={3650}
                  className="wm-input"
                  style={{ width: '100px' }}
                  value={ruleCustomDays}
                  onChange={(e) => setRuleCustomDays(e.target.value)}
                  placeholder="Days"
                />
              )}
              <button
                type="button"
                className="wm-btn wm-btn--primary wm-btn--sm"
                onClick={handleSaveProductRule}
                disabled={!effectiveRuleSku}
              >
                Save Product Rule
              </button>
            </div>
          </div>
        </div>

        {selectedProductRulePreview && (
          <div className="wm-expiry-rule-preview">
            <div>
              <strong>{selectedProductRulePreview.productName} ({selectedProductRulePreview.sku})</strong>
              <span className="wm-td-muted" style={{ marginLeft: '10px', fontSize: '12px' }}>
                Expiry Date: <strong>{selectedProductRulePreview.expiryDate}</strong>
                {selectedProductRulePreview.alertStartDate !== 'N/A' && (
                  <>
                    {' '}· Near-Expiry Alert Window:{' '}
                    <strong>
                      From {selectedProductRulePreview.alertStartDate} to {selectedProductRulePreview.expiryDate}
                    </strong>{' '}
                    ({selectedProductRulePreview.thresholdLabel})
                  </>
                )}
              </span>
            </div>
            <span
              className={`wm-status-pill ${
                selectedProductRulePreview.monitoringStatus === 'Already Expired'
                  ? 'wm-status-pill--error'
                  : selectedProductRulePreview.monitoringStatus === 'Near Expiry'
                  ? 'wm-status-pill--pending'
                  : 'wm-status-pill--resolved'
              }`}
            >
              {selectedProductRulePreview.monitoringStatus === 'Safe'
                ? `Safe · Alert begins ${selectedProductRulePreview.alertStartDate}`
                : selectedProductRulePreview.monitoringStatus}
            </span>
          </div>
        )}

        {customRuleEntries.length > 0 && (
          <div className="wm-expiry-chips">
            <span className="wm-td-muted" style={{ fontSize: '11.5px', fontWeight: 600 }}>
              Custom Product Rules:
            </span>
            {customRuleEntries.map(([sku, days]) => {
              const prod = products.find((p) => p.sku === sku)
              const ev = prod ? evaluateProductExpiryMonitoring(prod, expiryRules) : null
              return (
                <span key={sku} className="wm-expiry-chip">
                  <button
                    type="button"
                    className="wm-expiry-chip-btn"
                    onClick={() => {
                      setRuleSku(sku)
                      const presetMatch = NEAR_EXPIRY_PRESETS.find((p) => p.days === days)
                      setRulePreset(presetMatch ? presetMatch.value : 'custom')
                      setRuleCustomDays(String(days))
                    }}
                    title="Click to edit product rule"
                  >
                    <strong>{prod?.name || sku}</strong> · {formatThresholdWindowLabel(days)}
                    {ev && ev.alertStartDate !== 'N/A' ? ` (${ev.alertStartDate} → ${ev.expiryDate})` : ''}
                  </button>
                  <button
                    type="button"
                    className="wm-expiry-chip-remove"
                    onClick={() => handleRemoveProductRule(sku)}
                    aria-label={`Reset ${sku} to default`}
                    title="Reset to default threshold"
                  >
                    ×
                  </button>
                </span>
              )
            })}
          </div>
        )}
      </section>

      {/* Exception Register & Filters */}
      <section className="wm-card">
        <div>
          <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Exception Register</h3>
          <p>Select a case to inspect its details, expiry monitoring dates, and investigation notes below.</p>
        </div>

        <div className="wm-filter-grid--5 wm-filter-grid">
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={14} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search ID, product, SKU, reporter…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select className="wm-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="All">All Types</option>
            <option value="Near Expiry">Near Expiry</option>
            <option value="Already Expired">Already Expired</option>
            <option value="Damaged in transit">Damaged in transit</option>
            <option value="Expiry within 48h">Expiry within 48h</option>
            <option value="Temperature break">Temperature break</option>
            <option value="Damaged">Damaged</option>
            <option value="Expired">Expired</option>
          </select>
          <select className="wm-select" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="All">Priority</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>
          <select className="wm-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="All">Status</option>
            <option value="Open">Open</option>
            <option value="Investigating">Investigating</option>
            <option value="Resolved">Resolved</option>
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
                <th>Issue / Product</th>
                <th>Reported From / Alert Window</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr><td className="wm-empty-cell" colSpan={7}>No exceptions match this view.</td></tr>
              )}
              {filtered.map((exc) => {
                const isAuto = isAutoExpiryCase(exc)
                return (
                  <tr
                    key={exc.id}
                    className={selectedExc?.id === exc.id ? 'wm-row--selected' : ''}
                    onClick={() => {
                      setSelectedId(exc.id)
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <td><strong className="wm-text-primary">{exc.id}</strong></td>
                    <td>
                      <strong>
                        {isAuto
                          ? `${exc.type} (${exc.daysRemaining < 0 ? `${Math.abs(exc.daysRemaining)}d overdue` : `${exc.daysRemaining}d left`}) · ${exc.product}`
                          : `${exc.type} · ${exc.product}`}
                      </strong>
                      {isAuto && (
                        <small className="wm-d-block wm-td-muted">
                          {exc.sku} · {exc.qty} units · {exc.thresholdLabel}
                        </small>
                      )}
                    </td>
                    <td className="wm-td-muted">
                      {isAuto ? `${exc.alertStartDate} → ${exc.expiryDate}` : exc.reportedBy}
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          exc.severity === 'High'
                            ? 'wm-status-pill--error'
                            : exc.severity === 'Medium'
                            ? 'wm-status-pill--pending'
                            : 'wm-status-pill--blue'
                        }`}
                      >
                        {exc.severity}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`wm-status-pill ${
                          exc.status === 'Resolved'
                            ? 'wm-status-pill--resolved'
                            : exc.status === 'Investigating'
                            ? 'wm-status-pill--blue'
                            : 'wm-status-pill--pending'
                        }`}
                      >
                        {exc.status}
                      </span>
                    </td>
                    <td className="wm-td-muted">{isAuto ? exc.expiryDate : exc.reportedDate}</td>
                    <td>
                      <span className="wm-link-btn" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                        <WarehouseIcon name="eye" size={14} /> View
                      </span>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Inline Selected Exception Details + Investigation & Resolution (Figma 782:32028) */}
      {selectedExc && (
        <div className="wm-two-col">
          <section className="wm-card">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Selected Exception Details</h3>
              <strong className="wm-text-primary wm-d-block" style={{ marginTop: '8px', fontSize: '14px' }}>
                {selectedExc.id} • {selectedExc.type}
              </strong>
              <small className="wm-text-amber wm-d-block" style={{ fontWeight: 600, marginTop: '2px' }}>
                {selectedExc.status} • {selectedExc.severity} Priority
              </small>
            </div>

            <div className="wm-kv-table">
              <div className="wm-kv-row"><span>Source</span><strong>{selectedExc.reportedBy}</strong></div>
              <div className="wm-kv-row">
                <span>Storage Location</span>
                <strong>
                  Central Warehouse — {selectedExc.zone}
                  {isAutoExpiryCase(selectedExc) ? ` · ${selectedExc.rack} · ${selectedExc.bin}` : ''}
                </strong>
              </div>
              {isAutoExpiryCase(selectedExc) ? (
                <>
                  <div className="wm-kv-row"><span>Expiry Date</span><strong>{selectedExc.expiryDate}</strong></div>
                  <div className="wm-kv-row">
                    <span>Alert Monitoring Window</span>
                    <strong>From {selectedExc.alertStartDate} to {selectedExc.expiryDate}</strong>
                  </div>
                  <div className="wm-kv-row">
                    <span>Threshold Rule</span>
                    <strong>
                      {selectedExc.thresholdLabel} ({selectedExc.isCustomProductRule ? 'Custom Product Rule' : 'Default Rule'})
                    </strong>
                  </div>
                </>
              ) : (
                <div className="wm-kv-row"><span>Reported Date</span><strong>{selectedExc.reportedDate}</strong></div>
              )}
              <div className="wm-kv-row"><span>Product / SKU</span><strong>{selectedExc.product} • {selectedExc.sku}</strong></div>
              <div className="wm-kv-row"><span>Affected Quantity</span><strong>{selectedExc.qty} units</strong></div>
              <div className="wm-kv-row"><span>Action Required</span><strong>{selectedExc.actionRequired}</strong></div>
            </div>

            {isAutoExpiryCase(selectedExc) && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginTop: '6px' }}>
                <span className="wm-td-muted" style={{ fontSize: '12px' }}>Quick change window for {selectedExc.sku}:</span>
                <select
                  className="wm-select"
                  style={{ height: '32px', maxWidth: '210px' }}
                  value={NEAR_EXPIRY_PRESETS.some((p) => p.days === selectedExc.thresholdDays) ? String(selectedExc.thresholdDays) : 'custom'}
                  onChange={(e) => {
                    const val = e.target.value
                    if (val === 'custom') return
                    const days = Number(val)
                    updateRules((prev) => ({
                      ...prev,
                      productDays: { ...prev.productDays, [selectedExc.sku]: days },
                    }))
                  }}
                >
                  {NEAR_EXPIRY_PRESETS.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                  {!NEAR_EXPIRY_PRESETS.some((p) => p.days === selectedExc.thresholdDays) && (
                    <option value="custom">{selectedExc.thresholdLabel}</option>
                  )}
                </select>
              </div>
            )}

            <span className="wm-td-muted" style={{ marginTop: 'auto' }}>
              Read-only case information. No direct stock editing.
            </span>
          </section>

          <section className="wm-card">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Investigation &amp; Resolution</h3>
              <p>Record findings and follow-ups without opening another screen.</p>
            </div>

            <div className="wm-field">
              <label>INVESTIGATION NOTES</label>
              <textarea
                rows={3}
                className="wm-textarea"
                placeholder={selectedExc.notes}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
              />
            </div>

            <div className="wm-form-grid-2">
              <div className="wm-field">
                <label>CASE STATUS</label>
                <select
                  className="wm-select"
                  disabled={selectedExc.status === 'Resolved'}
                  value={statusOverrides[selectedExc.id] ?? selectedExc.status}
                  onChange={(e) => {
                    const val = e.target.value as 'Open' | 'Investigating' | 'Resolved'
                    setStatusOverrides((prev) => ({ ...prev, [selectedExc.id]: val }))
                  }}
                >
                  <option value="Investigating">Investigating</option>
                  <option value="Open">Open</option>
                  {selectedExc.status === 'Resolved' && <option value="Resolved">Resolved</option>}
                </select>
              </div>
              <div className="wm-field">
                <label>NEXT ACTION</label>
                <input
                  className="wm-input"
                  readOnly={selectedExc.status === 'Resolved'}
                  value={actionOverrides[selectedExc.id] ?? selectedExc.actionRequired}
                  onChange={(e) => {
                    const val = e.target.value
                    setActionOverrides((prev) => ({ ...prev, [selectedExc.id]: val }))
                  }}
                />
              </div>
            </div>

            <span className="wm-td-muted">Inventory corrections require approved stock adjustments.</span>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: 'auto', flexWrap: 'wrap' }}>
              {selectedExc.status !== 'Resolved' && (
                <button
                  type="button"
                  className="wm-btn wm-btn--outline"
                  onClick={() => {
                    if (isAutoExpiryCase(selectedExc)) {
                      handleMarkAutoResolved()
                    } else {
                      setResolveModalExc(selectedExc)
                    }
                  }}
                >
                  Mark Resolved
                </button>
              )}
              <button
                type="button"
                className="wm-btn wm-btn--tint"
                onClick={handleSaveNotes}
              >
                Save Notes
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Bottom Exception Handling Workflow Bar */}
      <section className="wm-card" style={{ padding: '16px 20px' }}>
        <strong style={{ fontSize: '14px' }}>Exception handling workflow</strong>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px', fontSize: '12px', color: 'var(--wm-text-secondary)' }}>
          <span>Reported / Auto-Detected &nbsp;→&nbsp; Investigating &nbsp;→&nbsp; Follow-up &nbsp;→&nbsp; Resolved</span>
          <span className="wm-td-muted">Keep decisions and notes in the audit history.</span>
        </div>
      </section>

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

      {resolveModalExc && (
        <ResolveExceptionModal
          exception={resolveModalExc}
          onClose={() => setResolveModalExc(null)}
        />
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
