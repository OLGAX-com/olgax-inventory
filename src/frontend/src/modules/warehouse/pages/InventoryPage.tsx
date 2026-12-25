import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehousePage, type WarehouseProduct } from '../data/warehouseStore'
import { WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import {
  evaluateProductExpiryMonitoring,
  formatInventoryAddedDateTime,
  loadDemoProductHistoryEntries,
  loadNearExpiryRules,
  parseUnitPriceNumber,
  resolveInventoryProductSpecs,
} from '../data/expiryRulesAndSpecs'
import type { WarehouseStockEntryApi } from '../../../services/api/warehouseService'

export function InventoryPage({ onNavigate }: { onNavigate?: (p: WarehousePage) => void }) {
  const { products, isRealMode, realSummary, refreshWarehouse, updateReorderLevel, fetchStockHistory, syncLoading, syncError } = useWarehouse()

  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedZone, setSelectedZone] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedProduct, setSelectedProduct] = useState<WarehouseProduct | null>(null)
  const [drawerTab, setDrawerTab] = useState<'details' | 'history'>('details')
  const [editingReorder, setEditingReorder] = useState(false)
  const [reorderInput, setReorderInput] = useState('')
  const [savingReorder, setSavingReorder] = useState(false)
  const [reorderError, setReorderError] = useState('')
  const [historyEntries, setHistoryEntries] = useState<WarehouseStockEntryApi[]>([])
  const [historyLoading, setHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [exportNotice, setExportNotice] = useState(false)
  const [rowsPerPage, setRowsPerPage] = useState(8)
  const [pageIdx, setPageIdx] = useState(1)
  const [cardRefreshing, setCardRefreshing] = useState(false)

  async function handleRefreshInventoryCard() {
    setCardRefreshing(true)
    try {
      await refreshWarehouse()
      setPageIdx(1)
    } finally {
      setCardRefreshing(false)
    }
  }

  const activeSelectedProduct = useMemo(
    () => (selectedProduct ? products.find((p) => p.sku === selectedProduct.sku) ?? selectedProduct : null),
    [products, selectedProduct]
  )

  function openProductDrawer(product: WarehouseProduct) {
    setSelectedProduct(product)
    setDrawerTab('details')
    setEditingReorder(false)
    setReorderInput(String(product.reorder))
    setReorderError('')
    setHistoryEntries([])
    setHistoryError('')
  }

  async function handleOpenHistoryTab(sku: string) {
    setDrawerTab('history')
    setHistoryLoading(true)
    setHistoryError('')
    try {
      if (fetchStockHistory) {
        const rows = await fetchStockHistory(sku)
        setHistoryEntries(rows)
      } else {
        const matched = products.find((p) => p.sku === sku)
        setHistoryEntries(
          loadDemoProductHistoryEntries(sku, matched ? {
            barcode: matched.barcode,
            name: matched.name,
            stock: matched.stock,
            unitPriceLkr: parseUnitPriceNumber(matched.unitPrice),
            expiry: matched.expiry,
            zone: matched.zone,
            bin: matched.bin,
            addedAt: matched.addedAt,
          } : undefined)
        )
      }
    } catch (err) {
      setHistoryError(err instanceof Error ? err.message : 'Unable to load product stock history.')
    } finally {
      setHistoryLoading(false)
    }
  }

  async function handleSaveReorderLevel() {
    if (!activeSelectedProduct || !updateReorderLevel) return
    const nextVal = Number(reorderInput)
    if (!Number.isInteger(nextVal) || nextVal < 0) {
      setReorderError('Enter a valid whole number (0 or greater).')
      return
    }
    setSavingReorder(true)
    setReorderError('')
    try {
      await updateReorderLevel(activeSelectedProduct.sku, nextVal, activeSelectedProduct.version)
      const nextStatus: WarehouseProduct['status'] =
        activeSelectedProduct.stock <= 0
          ? 'Out of Stock'
          : activeSelectedProduct.stock <= nextVal
          ? 'Low Stock'
          : 'In Stock'
      setSelectedProduct({ ...activeSelectedProduct, reorder: nextVal, status: nextStatus })
      setEditingReorder(false)
    } catch (err) {
      setReorderError(err instanceof Error ? err.message : 'Unable to update reorder level.')
    } finally {
      setSavingReorder(false)
    }
  }

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.category)))],
    [products]
  )
  const zones = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.zone)))],
    [products]
  )

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchSearch =
        search === '' ||
        p.sku.toLowerCase().includes(search.toLowerCase()) ||
        (p.barcode || '').toLowerCase().includes(search.toLowerCase()) ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.zone.toLowerCase().includes(search.toLowerCase()) ||
        p.batch.toLowerCase().includes(search.toLowerCase())
      const matchCat = selectedCategory === 'All' || p.category === selectedCategory
      const matchZone = selectedZone === 'All' || p.zone === selectedZone
      const matchStatus = statusFilter === 'All' || p.status === statusFilter
      return matchSearch && matchCat && matchZone && matchStatus
    })
  }, [products, search, selectedCategory, selectedZone, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / rowsPerPage))
  const safePage = Math.min(pageIdx, totalPages)
  const pagedProducts = filteredProducts.slice((safePage - 1) * rowsPerPage, safePage * rowsPerPage)

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-breadcrumb-bar">
        <span className="wm-breadcrumb-left">
          <WarehouseIcon name="inventory" size={14} />
          AUREVIX Central Warehouse
        </span>
        <span className="wm-breadcrumb-right">{isRealMode ? 'Warehouse operations' : 'Colombo, Sri Lanka'}</span>
      </div>

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Inventory</h2>
          <p>
            Monitor and manage stock levels, product availability and storage locations across the Central Warehouse.
          </p>
        </div>
        {isRealMode && (
          <div className="wm-page-header-actions">
            <button
              type="button"
              className="wm-btn wm-btn--outline"
              onClick={() => void refreshWarehouse()}
              disabled={syncLoading}
            >
              {syncLoading ? 'Syncing...' : '↻ Refresh Inventory'}
            </button>
          </div>
        )}
      </div>

      {isRealMode && syncError && (
        <div className="wm-info-footnote" style={{ borderColor: '#fecaca', color: '#b91c1c' }} role="alert">
          <WarehouseIcon name="alert" size={14} />
          <span>{syncError}</span>
        </div>
      )}

      {/* 4 KPI Summary Cards (Figma 685:10409) */}
      <div className="wm-metrics-grid">
        <div className="wm-metric-card wm-metric-card--blue">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Total Stock SKUs</span>
            <img src="/figma-assets/warehouse/kpi-total-skus.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? String(realSummary?.totalSkus ?? products.length) : '442'}
            </span>
          </div>
          <span className="wm-metric-foot">Product variants recorded in the warehouse</span>
        </div>

        <div className="wm-metric-card wm-metric-card--green">
          <div className="wm-metric-head">
            <span className="wm-metric-title">In Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--green">
              <WarehouseIcon name="box" size={24} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? String(realSummary?.inStockCount ?? products.filter((p) => p.status === 'In Stock').length) : '411'}
            </span>
          </div>
          <span className="wm-metric-foot">SKUs with adequate stock</span>
        </div>

        <div className="wm-metric-card wm-metric-card--amber">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Low Stock</span>
            <span className="wm-metric-svg-icon wm-metric-svg-icon--amber">
              <WarehouseIcon name="exceptions" size={24} />
            </span>
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode ? String(realSummary?.lowStockCount ?? products.filter((p) => p.status === 'Low Stock').length) : '26'}
            </span>
          </div>
          <span className="wm-metric-foot">Below reorder threshold</span>
        </div>

        <div className="wm-metric-card wm-metric-card--red">
          <div className="wm-metric-head">
            <span className="wm-metric-title">Out of Stock</span>
            <img src="/figma-assets/warehouse/kpi-out-stock.svg" alt="" className="wm-metric-figma-icon" />
          </div>
          <div className="wm-metric-val-row">
            <span className="wm-metric-val">
              {isRealMode
                ? String(realSummary?.outOfStockCount ?? products.filter((p) => p.status === 'Out of Stock').length).padStart(2, '0')
                : '05'}
            </span>
          </div>
          <span className="wm-metric-foot">SKUs with zero available stock</span>
        </div>
      </div>

      {/* Central Warehouse Inventory Card */}
      <section className="wm-card">
        <div className="wm-card-head">
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Central Warehouse Inventory</h3>
            <p>Real-time stock availability and storage information</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              onClick={() => void handleRefreshInventoryCard()}
              disabled={cardRefreshing || syncLoading}
              aria-label="Refresh inventory table"
            >
              <WarehouseIcon name="refresh" size={14} />
              <span>{cardRefreshing || syncLoading ? 'Refreshing…' : 'Refresh'}</span>
            </button>
            <button
              type="button"
              className="wm-btn wm-btn--outline wm-btn--sm"
              onClick={() => {
                downloadWarehouseCsv(
                  `central-warehouse-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
                  ['SKU', 'Product', 'Category', 'Zone', 'Rack', 'Bin', 'Stock Qty', 'Reorder Level', 'Batch', 'Expiry', 'Unit Price', 'Added Date & Time', 'Status'],
                  filteredProducts.map((p) => [p.sku, p.name, p.category, p.zone, p.rack, p.bin, p.stock, p.reorder, p.batch, p.expiry, p.unitPrice, resolveInventoryProductSpecs(p).addedAtFormatted, p.status])
                )
                setExportNotice(true)
              }}
            >
              <WarehouseIcon name="download" size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        <div className="wm-filter-grid">
          <div className="wm-filter-field">
            <label>Search inventory</label>
            <div className="wm-search-wrap">
              <WarehouseIcon name="search" size={15} className="wm-search-icon" />
              <input
                type="text"
                placeholder="Search product name, SKU or barcode…"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPageIdx(1)
                }}
              />
            </div>
          </div>

          <div className="wm-filter-field">
            <label>Category</label>
            <select
              className="wm-select"
              value={selectedCategory}
              onChange={(e) => {
                setSelectedCategory(e.target.value)
                setPageIdx(1)
              }}
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === 'All' ? 'All categories' : cat}
                </option>
              ))}
            </select>
          </div>

          <div className="wm-filter-field">
            <label>Storage Location</label>
            <select
              className="wm-select"
              value={selectedZone}
              onChange={(e) => {
                setSelectedZone(e.target.value)
                setPageIdx(1)
              }}
            >
              {zones.map((z) => (
                <option key={z} value={z}>
                  {z === 'All' ? 'All storage locations' : z}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="wm-status-strip">
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <span className="wm-strip-note">Stock Status</span>
            <div className="wm-pill-tabs">
              {['All', 'In Stock', 'Low Stock', 'Out of Stock'].map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`wm-pill-tab ${statusFilter === st ? 'active' : ''}`}
                  onClick={() => {
                    setStatusFilter(st)
                    setPageIdx(1)
                  }}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
          <span className="wm-strip-note">Central Warehouse stock only</span>
        </div>

        <div className="wm-table-wrap">
          <table className="wm-table">
            <thead>
              <tr>
                <th>Product / Category</th>
                <th>SKU</th>
                <th>Storage Location</th>
                <th>Available Stock</th>
                <th>Reorder Level</th>
                <th>Stock Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {isRealMode && pagedProducts.length === 0 && <tr><td className="wm-empty-cell" colSpan={7}>No inventory items match this view.</td></tr>}
              {pagedProducts.map((p) => (
                <tr key={p.sku}>
                  <td>
                    <strong>{p.name}</strong>
                    <small className="wm-d-block wm-td-muted">{p.category}</small>
                  </td>
                  <td className="wm-td-muted">{p.sku}</td>
                  <td>
                    <span className="wm-td-muted" style={{ fontSize: '12px' }}>
                      {p.zone.split('·')[0].trim()} / {p.rack}
                    </span>
                  </td>
                  <td>
                    <strong
                      className={
                        p.stock === 0 ? 'wm-text-red' : p.stock <= p.reorder ? 'wm-text-amber' : ''
                      }
                    >
                      {p.stock} units
                    </strong>
                  </td>
                  <td className="wm-td-muted">{p.reorder} units</td>
                  <td>
                    <span
                      className={`wm-status-pill ${
                        p.status === 'In Stock'
                          ? 'wm-status-pill--in-stock'
                          : p.status === 'Low Stock'
                          ? 'wm-status-pill--low-stock'
                          : 'wm-status-pill--out-of-stock'
                      }`}
                    >
                      <span className="wm-status-dot" />
                      {p.status}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="wm-eye-btn"
                      onClick={() => openProductDrawer(p)}
                      aria-label={`Inspect ${p.name}`}
                      title="View Product Details"
                    >
                      <WarehouseIcon name="details" size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="wm-pagination-bar">
          <span>
            Showing {filteredProducts.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
            {Math.min(safePage * rowsPerPage, filteredProducts.length)} of {filteredProducts.length} SKUs
          </span>
          <div className="wm-pagination-controls">
            <span>Rows per page</span>
            <select
              className="wm-select"
              style={{ width: '64px', height: '30px' }}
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

        <div className="wm-info-footnote">
          <WarehouseIcon name="alert" size={14} />
          <span>
            {isRealMode
              ? `Live PostgreSQL inventory · showing ${products.length} recorded warehouse SKUs.`
              : 'Representative warehouse catalog sample · summary counts cover 442 warehouse SKUs.'}
          </span>
        </div>
      </section>

      {/* Warehouse Operations Strip (Figma 685:10409 Bottom) */}
      <section className="wm-ops-section">
        <h3>Warehouse Operations</h3>
        <div className="wm-ops-grid">
          <button
            type="button"
            className="wm-ops-card"
            onClick={() => onNavigate?.('requests')}
          >
            <div className="wm-ops-icon wm-ops-icon--teal">
              <WarehouseIcon name="request" size={18} />
            </div>
            <div className="wm-ops-copy">
              <strong>Request Stock</strong>
              <small>Request products from Purchasing Manager</small>
            </div>
            <span className="wm-td-muted">›</span>
          </button>

          <button
            type="button"
            className="wm-ops-card"
            onClick={() => onNavigate?.('adjustments')}
          >
            <div className="wm-ops-icon wm-ops-icon--teal">
              <WarehouseIcon name="adjustments" size={18} />
            </div>
            <div className="wm-ops-copy">
              <strong>Stock Adjustments</strong>
              <small>Review adjustment requests & counts</small>
            </div>
            <span className="wm-td-muted">›</span>
          </button>

          <button
            type="button"
            className="wm-ops-card"
            onClick={() => onNavigate?.('locations')}
          >
            <div className="wm-ops-icon wm-ops-icon--teal">
              <WarehouseIcon name="locations" size={18} />
            </div>
            <div className="wm-ops-copy">
              <strong>Storage Locations</strong>
              <small>View and manage product locations</small>
            </div>
            <span className="wm-td-muted">›</span>
          </button>

          <button
            type="button"
            className="wm-ops-card"
            onClick={() => onNavigate?.('history')}
          >
            <div className="wm-ops-icon wm-ops-icon--teal">
              <WarehouseIcon name="history" size={18} />
            </div>
            <div className="wm-ops-copy">
              <strong>Stock Movement History</strong>
              <small>Review inventory transactions</small>
            </div>
            <span className="wm-td-muted">›</span>
          </button>
        </div>
      </section>

      {/* Product Details Slide-Over Drawer (Figma 685:10760) */}
      {activeSelectedProduct && (() => {
        const specs = resolveInventoryProductSpecs(activeSelectedProduct)
        const expiryEval = evaluateProductExpiryMonitoring(activeSelectedProduct, loadNearExpiryRules())
        return (
        <div
          className="wm-drawer-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedProduct(null)}
        >
          <aside className="wm-drawer" role="dialog" aria-label="Product Details">
            <div className="wm-drawer-head">
              <div>
                <h3>{activeSelectedProduct.name}</h3>
                <small className="wm-td-muted">{activeSelectedProduct.sku} · {activeSelectedProduct.category}</small>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  className="wm-modal-close"
                  style={{ position: 'static' }}
                  onClick={() => setSelectedProduct(null)}
                  aria-label="Close details"
                >
                  ×
                </button>
              </div>
            </div>

            <div className="wm-drawer-body">
              {drawerTab === 'history' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div>
                      <strong style={{ fontSize: '14px' }}>Stock Entry &amp; Price History</strong>
                      <small className="wm-d-block wm-td-muted">
                        Staff scan intakes, restocks, damaged, expired &amp; stock corrections for {activeSelectedProduct.sku}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--sm"
                      onClick={() => void handleOpenHistoryTab(activeSelectedProduct.sku)}
                      disabled={historyLoading}
                    >
                      {historyLoading ? 'Loading…' : '↻ Refresh'}
                    </button>
                  </div>

                  {historyError && (
                    <p className="wm-text-red" style={{ fontSize: '12px', margin: 0 }} role="alert">
                      {historyError}
                    </p>
                  )}

                  {historyLoading ? (
                    <p className="wm-td-muted" style={{ fontSize: '12.5px' }}>Loading intake history…</p>
                  ) : historyEntries.length === 0 ? (
                    <p className="wm-td-muted" style={{ fontSize: '12.5px' }}>No stock intake entries recorded yet.</p>
                  ) : (
                    historyEntries.map((entry) => {
                      const isNegative = entry.addedQty < 0
                      const entryLower = entry.entryType.toLowerCase()
                      const isCorrection = entryLower.includes('correction')
                      const isDamagedOrExpired = entryLower.includes('damaged') || entryLower.includes('expired')
                      const isReviewAdjustment = isCorrection || isDamagedOrExpired
                      return (
                      <div key={entry.id} className="wm-callout-box" style={{ gap: '6px' }}>
                        <div className="wm-callout-row">
                          <span
                            className={`wm-status-pill ${
                              isNegative
                                ? 'wm-status-pill--rejected'
                                : isCorrection
                                ? 'wm-status-pill--approved'
                                : 'wm-pill wm-pill--blue'
                            }`}
                            style={{ fontSize: '11px' }}
                          >
                            {entry.entryType}
                          </span>
                          <strong>{formatInventoryAddedDateTime(entry.recordedAtUtc)}</strong>
                        </div>
                        <div className="wm-callout-row">
                          <span>{isReviewAdjustment || isNegative ? 'Stock Change' : 'Added Quantity'}</span>
                          <strong className={isNegative ? 'wm-text-red' : ''}>
                            {entry.addedQty > 0 ? `+${entry.addedQty}` : entry.addedQty} units (Stock: {entry.stockBefore} → {entry.stockAfter})
                          </strong>
                        </div>
                        <div className="wm-callout-row">
                          <span>Unit Price · {isNegative ? 'Adjustment Value' : 'Batch Total'}</span>
                          <strong>{entry.unitPriceFormatted} · Total {entry.totalPriceFormatted}</strong>
                        </div>
                        <div className="wm-callout-row">
                          <span>Expiry · Location</span>
                          <strong>{entry.expiryDate || 'N/A'} · {entry.locationSummary}</strong>
                        </div>
                        {entry.notes && (
                          <div className="wm-callout-row">
                            <span>Reason / Details</span>
                            <strong>{entry.notes}</strong>
                          </div>
                        )}
                        <div className="wm-callout-row">
                          <span>{isReviewAdjustment ? 'Checked & Approved By' : 'Entered By'}</span>
                          <span>{entry.actor}</span>
                        </div>
                      </div>
                      )
                    })
                  )}
                  <div style={{ display: 'flex', justifyContent: 'flex-start', paddingTop: '6px' }}>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--sm"
                      onClick={() => setDrawerTab('details')}
                    >
                      ← Back
                    </button>
                  </div>
                </div>
              ) : (
                <>
              <div className="wm-callout-box">
                <div className="wm-callout-row">
                  <span>Stock Status</span>
                  <span
                    className={`wm-status-pill ${
                      activeSelectedProduct.status === 'In Stock'
                        ? 'wm-status-pill--in-stock'
                        : activeSelectedProduct.status === 'Low Stock'
                        ? 'wm-status-pill--low-stock'
                        : 'wm-status-pill--out-of-stock'
                    }`}
                  >
                    {activeSelectedProduct.status}
                  </span>
                </div>
                <div className="wm-callout-row">
                  <span>Product Name</span>
                  <strong>{activeSelectedProduct.name}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>SKU / Barcode</span>
                  <strong>{activeSelectedProduct.sku} · {specs.barcode}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Brand Name</span>
                  <strong>{specs.brandName}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Manufacturer</span>
                  <strong>{specs.manufacturer}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Net Weight</span>
                  <strong>{specs.netWeight}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Product Variant (රසය / වර්ගය)</span>
                  <strong>{specs.variant}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Country of Registration</span>
                  <strong>{specs.countryOfRegistration}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Assigned Department</span>
                  <strong>{specs.department}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Available Stock</span>
                  <strong>{activeSelectedProduct.stock} units</strong>
                </div>
                <div className="wm-callout-row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  <span>Reorder Threshold</span>
                  {editingReorder ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <input
                        type="number"
                        min={0}
                        value={reorderInput}
                        onChange={(e) => setReorderInput(e.target.value)}
                        aria-label="Reorder threshold units"
                        style={{
                          width: '76px',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid var(--wm-border)',
                          background: 'var(--wm-surface)',
                          color: 'var(--wm-text)',
                          fontSize: '12px',
                        }}
                      />
                      <button
                        type="button"
                        className="wm-btn wm-btn--primary wm-btn--sm"
                        onClick={() => void handleSaveReorderLevel()}
                        disabled={savingReorder}
                      >
                        {savingReorder ? 'Saving…' : 'Save'}
                      </button>
                      <button
                        type="button"
                        className="wm-btn wm-btn--outline wm-btn--sm"
                        onClick={() => {
                          setEditingReorder(false)
                          setReorderError('')
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <strong>{activeSelectedProduct.reorder} units</strong>
                      <button
                        type="button"
                        className="wm-btn wm-btn--outline wm-btn--sm"
                        style={{ padding: '2px 8px', fontSize: '11px', height: '24px' }}
                        onClick={() => {
                          setReorderInput(String(activeSelectedProduct.reorder))
                          setReorderError('')
                          setEditingReorder(true)
                        }}
                      >
                        Change
                      </button>
                    </div>
                  )}
                </div>
                {reorderError && (
                  <p className="wm-text-red" style={{ fontSize: '11.5px', margin: 0 }} role="alert">
                    {reorderError}
                  </p>
                )}
                <div className="wm-callout-row">
                  <span>Storage Location</span>
                  <strong>
                    {activeSelectedProduct.zone} · {activeSelectedProduct.rack} · {activeSelectedProduct.bin}
                  </strong>
                </div>
                <div className="wm-callout-row">
                  <span>Batch Number</span>
                  <strong>{activeSelectedProduct.batch}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Expiry Date</span>
                  <strong>{activeSelectedProduct.expiry}</strong>
                </div>
                {expiryEval.alertStartDate !== 'N/A' && (
                  <div className="wm-callout-row">
                    <span>Near-Expiry Window</span>
                    <strong>
                      {expiryEval.alertStartDate} → {expiryEval.expiryDate} ({expiryEval.thresholdLabel})
                    </strong>
                  </div>
                )}
                <div className="wm-callout-row">
                  <span>Price per Unit</span>
                  <strong>{specs.pricePerUnitFormatted}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Unit Valuation (Total Stock Value)</span>
                  <strong>{specs.totalValuationFormatted}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Added Date &amp; Time</span>
                  <strong>{specs.addedAtFormatted}</strong>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="wm-btn wm-btn--outline"
                  onClick={() => setSelectedProduct(null)}
                >
                  ← Back
                </button>
                <button
                  type="button"
                  className="wm-btn wm-btn--primary"
                  style={{ flex: 1 }}
                  onClick={() => void handleOpenHistoryTab(activeSelectedProduct.sku)}
                >
                  <WarehouseIcon name="history" size={16} />
                  <span>History</span>
                </button>
              </div>
                </>
              )}
            </div>
          </aside>
        </div>
        )
      })()}

      {exportNotice && (
        <WarehouseConfirmModal
          title="Inventory CSV Exported"
          description="Central Warehouse inventory stock levels and bin locations have been exported to CSV."
          badgeText="Export Ready"
          backLabel="Done"
          onClose={() => setExportNotice(false)}
        />
      )}
    </div>
  )
}
