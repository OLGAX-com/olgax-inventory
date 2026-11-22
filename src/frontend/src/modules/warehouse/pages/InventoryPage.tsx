import { useState, useMemo } from 'react'
import { WarehouseBanner } from '../components/WarehouseBanner'
import { WarehouseIcon } from '../components/WarehouseIcons'
import { useWarehouse, type WarehouseProduct } from '../data/warehouseDemo'
import { NewAdjustmentModal } from '../components/WarehousePopups'

export function InventoryPage() {
  const { products } = useWarehouse()

  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [statusFilter, setStatusFilter] = useState('All')
  const [selectedProduct, setSelectedProduct] = useState<WarehouseProduct | null>(null)
  const [adjustModalProduct, setAdjustModalProduct] = useState<WarehouseProduct | null>(null)

  const categories = ['All', 'Grains & Staples', 'Dairy & Chilled', 'Meat & Seafood', 'Fruits & Veg', 'Beverages', 'Household']

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchSearch =
        search === '' ||
        p.sku.toLowerCase().includes(search.toLowerCase()) ||
        p.name.toLowerCase().includes(search.toLowerCase()) ||
        p.zone.toLowerCase().includes(search.toLowerCase()) ||
        p.batch.toLowerCase().includes(search.toLowerCase())

      const matchCat =
        selectedCategory === 'All' || p.category.toLowerCase().includes(selectedCategory.toLowerCase())

      const matchStatus =
        statusFilter === 'All' ||
        (statusFilter === 'In Stock' && p.status === 'In Stock') ||
        (statusFilter === 'Low Stock' && p.status === 'Low Stock') ||
        (statusFilter === 'Out of Stock' && p.status === 'Out of Stock')

      return matchSearch && matchCat && matchStatus
    })
  }, [products, search, selectedCategory, statusFilter])

  return (
    <div className="wm-page wm-fade-in">
      <WarehouseBanner />

      <div className="wm-page-header">
        <div>
          <h2>Warehouse Inventory Catalog</h2>
          <p>Real-time bin balances, batch tracking and storage allocations across Central Warehouse.</p>
        </div>
        <div className="wm-page-header-actions">
          <button
            type="button"
            className="wm-btn wm-btn--primary"
            onClick={() => setAdjustModalProduct(products[0])}
          >
            <WarehouseIcon name="adjustments" size={16} />
            <span>New Stock Adjustment</span>
          </button>
        </div>
      </div>

      {/* Filter bar */}
      <div className="wm-filter-card">
        <div className="wm-filter-row-top">
          <div className="wm-search-wrap">
            <WarehouseIcon name="search" size={16} className="wm-search-icon" />
            <input
              type="text"
              placeholder="Search by SKU, product name, batch or storage zone…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="wm-input wm-input--search"
            />
          </div>

          <div className="wm-status-filter-pills">
            {['All', 'In Stock', 'Low Stock', 'Out of Stock'].map((st) => (
              <button
                key={st}
                type="button"
                className={`wm-pill-btn ${statusFilter === st ? 'active' : ''}`}
                onClick={() => setStatusFilter(st)}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {/* Categories tabs */}
        <div className="wm-category-tabs">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              className={`wm-cat-tab ${selectedCategory === cat ? 'active' : ''}`}
              onClick={() => setSelectedCategory(cat)}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Products Table */}
      <div className="wm-table-wrap">
        <table className="wm-table">
          <thead>
            <tr>
              <th>SKU / CODE</th>
              <th>PRODUCT NAME</th>
              <th>CATEGORY</th>
              <th>STORAGE LOCATION</th>
              <th>AVAILABLE STOCK</th>
              <th>REORDER LEVEL</th>
              <th>BATCH & EXPIRY</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.map((p) => (
              <tr key={p.sku}>
                <td>
                  <span className="wm-sku-badge">{p.sku}</span>
                </td>
                <td>
                  <strong>{p.name}</strong>
                  <small className="wm-d-block wm-td-muted">{p.unitPrice} per unit</small>
                </td>
                <td>{p.category}</td>
                <td>
                  <span className="wm-location-chip">
                    <WarehouseIcon name="locations" size={13} />
                    {p.zone} ({p.bin})
                  </span>
                </td>
                <td>
                  <strong className={p.stock === 0 ? 'wm-text-red' : p.stock <= p.reorder ? 'wm-text-amber' : ''}>
                    {p.stock} units
                  </strong>
                </td>
                <td className="wm-td-muted">{p.reorder} units</td>
                <td>
                  <small className="wm-d-block">Batch: {p.batch}</small>
                  <small className="wm-td-muted">Exp: {p.expiry}</small>
                </td>
                <td>
                  <span
                    className={`wm-status-pill ${
                      p.status === 'In Stock'
                        ? 'wm-status-pill--active'
                        : p.status === 'Low Stock'
                        ? 'wm-status-pill--warning'
                        : 'wm-status-pill--error'
                    }`}
                  >
                    {p.status}
                  </span>
                </td>
                <td>
                  <div className="wm-table-actions">
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => setSelectedProduct(p)}
                    >
                      Details →
                    </button>
                    <button
                      type="button"
                      className="wm-btn wm-btn--outline wm-btn--xs"
                      onClick={() => setAdjustModalProduct(p)}
                      title="Adjust stock count"
                    >
                      Adjust
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Side Sheet Drawer: Product Details (Figma 685:10760 / 717:3245) */}
      {selectedProduct && (
        <div
          className="wm-drawer-backdrop wm-fade-in"
          role="presentation"
          onClick={() => setSelectedProduct(null)}
        >
          <aside
            className="wm-drawer wm-slide-in"
            role="dialog"
            aria-label="Product Details"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="wm-drawer-header">
              <div>
                <span className="wm-sku-badge">{selectedProduct.sku}</span>
                <h3>{selectedProduct.name}</h3>
                <small>{selectedProduct.category}</small>
              </div>
              <button
                type="button"
                className="wm-modal-close"
                onClick={() => setSelectedProduct(null)}
                aria-label="Close drawer"
              >
                ×
              </button>
            </div>

            <div className="wm-drawer-body">
              {/* Big Stock Counter Card */}
              <div className="wm-drawer-stat-box">
                <span>Current Warehouse Stock</span>
                <strong>{selectedProduct.stock}</strong>
                <small>Physical Units Available</small>
                <div
                  className={`wm-status-pill wm-mt-2 ${
                    selectedProduct.status === 'In Stock'
                      ? 'wm-status-pill--active'
                      : selectedProduct.status === 'Low Stock'
                      ? 'wm-status-pill--warning'
                      : 'wm-status-pill--error'
                  }`}
                >
                  {selectedProduct.status}
                </div>
              </div>

              {/* Location Card */}
              <div className="wm-drawer-card">
                <h4>Storage Placement</h4>
                <div className="wm-drawer-row">
                  <span>Zone:</span>
                  <strong>{selectedProduct.zone}</strong>
                </div>
                <div className="wm-drawer-row">
                  <span>Rack:</span>
                  <strong>{selectedProduct.rack}</strong>
                </div>
                <div className="wm-drawer-row">
                  <span>Bin:</span>
                  <strong>{selectedProduct.bin}</strong>
                </div>
              </div>

              {/* Batch & Inventory Control */}
              <div className="wm-drawer-card">
                <h4>Batch & Expiry Controls</h4>
                <div className="wm-drawer-row">
                  <span>Batch Code:</span>
                  <strong>{selectedProduct.batch}</strong>
                </div>
                <div className="wm-drawer-row">
                  <span>Expiry Date:</span>
                  <strong>{selectedProduct.expiry}</strong>
                </div>
                <div className="wm-drawer-row">
                  <span>Unit Price:</span>
                  <strong>{selectedProduct.unitPrice}</strong>
                </div>
                <div className="wm-drawer-row">
                  <span>Reorder Point:</span>
                  <strong>{selectedProduct.reorder} units</strong>
                </div>
              </div>

              <div className="wm-drawer-actions">
                <button
                  type="button"
                  className="wm-btn wm-btn--primary"
                  onClick={() => {
                    const target = selectedProduct
                    setSelectedProduct(null)
                    setAdjustModalProduct(target)
                  }}
                >
                  <WarehouseIcon name="adjustments" size={16} />
                  <span>Log Stock Adjustment</span>
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Adjust Modal */}
      {adjustModalProduct && (
        <NewAdjustmentModal
          initialProduct={adjustModalProduct}
          onClose={() => setAdjustModalProduct(null)}
        />
      )}
    </div>
  )
}
