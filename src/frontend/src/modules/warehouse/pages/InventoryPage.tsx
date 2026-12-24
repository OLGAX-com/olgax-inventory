import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehousePage, type WarehouseProduct } from '../data/warehouseStore'
import { NewAdjustmentModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { downloadWarehouseCsv } from '../utils/warehouseExport'
import {
  evaluateProductExpiryMonitoring,
  loadNearExpiryRules,
  resolveInventoryProductSpecs,
} from '../data/expiryRulesAndSpecs'

export function InventoryPage({ onNavigate }: { onNavigate?: (p: WarehousePage) => void }) {
  const { products, isRealMode, realSummary, refreshWarehouse, syncLoading, syncError } = useWarehouse()

  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedZone, setSelectedZone] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedProduct, setSelectedProduct] = useState<WarehouseProduct | null>(null)
  const [adjustModalProduct, setAdjustModalProduct] = useState<WarehouseProduct | null>(null)
  const [exportNotice, setExportNotice] = useState(false)
  const [rowsPerPage, setRowsPerPage] = useState(8)
  const [pageIdx, setPageIdx] = useState(1)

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
          <button
            type="button"
            className="wm-btn wm-btn--outline wm-btn--sm"
            onClick={() => {
              downloadWarehouseCsv(
                `central-warehouse-inventory-${new Date().toISOString().slice(0, 10)}.csv`,
                ['SKU', 'Product', 'Category', 'Zone', 'Rack', 'Bin', 'Stock Qty', 'Reorder Level', 'Batch', 'Expiry', 'Unit Price', 'Status'],
                filteredProducts.map((p) => [p.sku, p.name, p.category, p.zone, p.rack, p.bin, p.stock, p.reorder, p.batch, p.expiry, p.unitPrice, p.status])
              )
              setExportNotice(true)
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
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
                      onClick={() => setSelectedProduct(p)}
                      aria-label={`Inspect ${p.name}`}
                      title="View Product Details"
                    >
                      <WarehouseIcon name="eye" size={16} />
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
            onClick={() => (onNavigate ? onNavigate('adjustments') : setAdjustModalProduct(products[0]))}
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
      {selectedProduct && (() => {
        const specs = resolveInventoryProductSpecs(selectedProduct)
        const expiryEval = evaluateProductExpiryMonitoring(selectedProduct, loadNearExpiryRules())
        return (
        <div
          className="wm-drawer-scrim"
          role="presentation"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedProduct(null)}
        >
          <aside className="wm-drawer" role="dialog" aria-label="Product Details">
            <div className="wm-drawer-head">
              <div>
                <h3>{selectedProduct.name}</h3>
                <small className="wm-td-muted">{selectedProduct.sku} · {selectedProduct.category}</small>
              </div>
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

            <div className="wm-drawer-body">
              <div className="wm-callout-box">
                <div className="wm-callout-row">
                  <span>Stock Status</span>
                  <span
                    className={`wm-status-pill ${
                      selectedProduct.status === 'In Stock'
                        ? 'wm-status-pill--in-stock'
                        : selectedProduct.status === 'Low Stock'
                        ? 'wm-status-pill--low-stock'
                        : 'wm-status-pill--out-of-stock'
                    }`}
                  >
                    {selectedProduct.status}
                  </span>
                </div>
                <div className="wm-callout-row">
                  <span>Product Name</span>
                  <strong>{selectedProduct.name}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>SKU / Barcode</span>
                  <strong>{selectedProduct.sku} · {specs.barcode}</strong>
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
                  <strong>{selectedProduct.stock} units</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Reorder Threshold</span>
                  <strong>{selectedProduct.reorder} units</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Storage Location</span>
                  <strong>
                    {selectedProduct.zone} · {selectedProduct.rack} · {selectedProduct.bin}
                  </strong>
                </div>
                <div className="wm-callout-row">
                  <span>Batch Number</span>
                  <strong>{selectedProduct.batch}</strong>
                </div>
                <div className="wm-callout-row">
                  <span>Expiry Date</span>
                  <strong>{selectedProduct.expiry}</strong>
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
              </div>

              <button
                type="button"
                className="wm-btn wm-btn--primary"
                onClick={() => {
                  const prod = selectedProduct
                  setSelectedProduct(null)
                  setAdjustModalProduct(prod)
                }}
              >
                <WarehouseIcon name="adjustments" size={16} />
                <span>Log Stock Adjustment for SKU</span>
              </button>
            </div>
          </aside>
        </div>
        )
      })()}

      {adjustModalProduct && (
        <NewAdjustmentModal
          initialProduct={adjustModalProduct}
          onClose={() => setAdjustModalProduct(null)}
        />
      )}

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
