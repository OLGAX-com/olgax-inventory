import { matchesSearch } from '../../../utils/search'
import { useMemo, useState } from 'react'
import { MetricCard } from '../components/MetricCard'
import { PageBreadcrumb } from '../components/PageBreadcrumb'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { NewAdjustmentModal, WarehouseConfirmModal } from '../components/WarehousePopups'
import { useWarehouse } from '../data/warehouseStore'
import type { WarehousePage, WarehouseProduct } from '../types/warehouseTypes'
import { datedFileName, downloadWarehouseCsv } from '../utils/warehouseExport'
import { ProductDrawer } from '../components/inventory/ProductDrawer'
import { InventoryActions } from '../components/inventory/InventoryActions'
import { InventoryTable } from '../components/inventory/InventoryTable'
import { InventoryFilters } from '../components/inventory/InventoryFilters'

export function InventoryPage({ onNavigate }: { onNavigate?: (p: WarehousePage) => void }) {
  const { products, isRealMode, realSummary, refreshWarehouse, syncLoading, syncError } =
    useWarehouse()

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
    [products],
  )
  const zones = useMemo(
    () => ['All', ...Array.from(new Set(products.map((p) => p.zone)))],
    [products],
  )

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchSearch = matchesSearch(search, [p.sku, p.name, p.zone, p.batch])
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

      <PageBreadcrumb />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Inventory</h2>
          <p>
            Monitor and manage stock levels, product availability and storage locations across the
            Central Warehouse.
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
        <div
          className="wm-info-footnote"
          style={{ borderColor: '#fecaca', color: '#b91c1c' }}
          role="alert"
        >
          <WarehouseIcon name="alert" size={14} />
          <span>{syncError}</span>
        </div>
      )}

      <div className="wm-metrics-grid">
        <MetricCard
          tone="blue"
          title="Total Stock SKUs"
          value={isRealMode ? String(realSummary?.totalSkus ?? products.length) : '442'}
          foot="Product variants recorded in the warehouse"
          image="/figma-assets/warehouse/kpi-total-skus.svg"
        />

        <MetricCard
          tone="green"
          title="In Stock"
          value={
            isRealMode
              ? String(
                  realSummary?.inStockCount ??
                    products.filter((p) => p.status === 'In Stock').length,
                )
              : '411'
          }
          foot="SKUs with adequate stock"
          icon="box"
          iconSize={24}
        />

        <MetricCard
          tone="amber"
          title="Low Stock"
          value={
            isRealMode
              ? String(
                  realSummary?.lowStockCount ??
                    products.filter((p) => p.status === 'Low Stock').length,
                )
              : '26'
          }
          foot="Below reorder threshold"
          icon="exceptions"
          iconSize={24}
        />

        <MetricCard
          tone="red"
          title="Out of Stock"
          value={
            isRealMode
              ? String(
                  realSummary?.outOfStockCount ??
                    products.filter((p) => p.status === 'Out of Stock').length,
                ).padStart(2, '0')
              : '05'
          }
          foot="SKUs with zero available stock"
          image="/figma-assets/warehouse/kpi-out-stock.svg"
        />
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
                datedFileName('central-warehouse-inventory'),
                [
                  'SKU',
                  'Product',
                  'Category',
                  'Zone',
                  'Rack',
                  'Bin',
                  'Stock Qty',
                  'Reorder Level',
                  'Batch',
                  'Expiry',
                  'Unit Price',
                  'Status',
                ],
                filteredProducts.map((p) => [
                  p.sku,
                  p.name,
                  p.category,
                  p.zone,
                  p.rack,
                  p.bin,
                  p.stock,
                  p.reorder,
                  p.batch,
                  p.expiry,
                  p.unitPrice,
                  p.status,
                ]),
              )
              setExportNotice(true)
            }}
          >
            <WarehouseIcon name="download" size={14} />
            <span>Export CSV</span>
          </button>
        </div>

        <InventoryFilters
          search={search}
          setSearch={setSearch}
          setPageIdx={setPageIdx}
          selectedCategory={selectedCategory}
          setSelectedCategory={setSelectedCategory}
          categories={categories}
          selectedZone={selectedZone}
          setSelectedZone={setSelectedZone}
          zones={zones}
        />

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

        <InventoryTable pagedProducts={pagedProducts} setSelectedProduct={setSelectedProduct} />

        <div className="wm-pagination-bar">
          <span>
            Showing {filteredProducts.length === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
            {Math.min(safePage * rowsPerPage, filteredProducts.length)} of {filteredProducts.length}{' '}
            SKUs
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
              <option value={8}>8</option>
              <option value={12}>12</option>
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

      <InventoryActions onNavigate={onNavigate} setAdjustModalProduct={setAdjustModalProduct} />

      {selectedProduct && (
        <ProductDrawer
          setSelectedProduct={setSelectedProduct}
          selectedProduct={selectedProduct}
          setAdjustModalProduct={setAdjustModalProduct}
        />
      )}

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
