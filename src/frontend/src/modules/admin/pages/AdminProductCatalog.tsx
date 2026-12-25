import { useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AdminIcon } from '../components/AdminIcon'
import {
  LoadingMessage,
  LoadProblem,
  PageEyebrow,
  PageFeedback,
} from '../components/AdminPageParts'
import { ProductCatalogDetails, ProductCatalogList } from '../components/ProductCatalogPanels'
import { ProductFilters } from '../components/ProductFilters'
import { ProductForm } from '../components/ProductForm'
import { useAdminData } from '../hooks/useAdminData'
import type {
  AdminProductService,
  CatalogProduct,
  ProductFilters as Filters,
} from '../types/productTypes'
import {
  catalogPage,
  emptyProductFilters,
  filterProducts,
  productPageSize,
} from '../utils/products'
import '../styles/products.css'

/** The product list with search, filters, details and the product form. */
export function AdminProductCatalog({
  service,
  theme,
  onReferences,
}: {
  service: AdminProductService
  theme: DashboardTheme
  onReferences: () => void
}) {
  const { state, data, reload, retry } = useAdminData(
    service.getCatalog,
    'Product Catalog is unavailable. No product changes were saved.',
  )
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<Filters>({ ...emptyProductFilters })
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [requestedPage, setPage] = useState(1)
  const [filterOpen, setFilterOpen] = useState(false)
  const [form, setForm] = useState<'add' | 'edit' | 'variants' | null>(null)
  const [message, setMessage] = useState('')
  const demo = service.mode !== 'real'

  const filtered = data ? filterProducts(data.products, search, filters) : []
  const { rows, selected, page, pages } = catalogPage(filtered, requestedPage, selectedId)
  const narrow = (nextSearch: string, nextFilters: Filters) => {
    setSearch(nextSearch)
    setFilters(nextFilters)
    setPage(1)
  }

  const showSaved = async (product: CatalogProduct) => {
    const catalog = await reload()
    const position = catalog?.products.findIndex((item) => item.id === product.id) ?? 0
    narrow('', { ...emptyProductFilters })
    setSelectedId(product.id)
    setPage(Math.floor(Math.max(0, position) / productPageSize) + 1)
    setMessage(
      demo
        ? 'Demo product saved in memory. No live catalog, stock or backend data was changed.'
        : 'Product and variants were saved to the live catalog.',
    )
  }
  const modeNote = demo
    ? 'DEMO · Fictional data · Changes stay in memory'
    : 'REAL MODE · Live catalog records'

  return (
    <main
      className="av-admin-content av-product-content"
      id="admin-dashboard-content"
      tabIndex={-1}
    >
      <PageEyebrow section="ADMINISTRATION / A07" note={data ? modeNote : 'PRODUCT CATALOG'} />
      <div className="av-access-title-row">
        <div>
          <h1>Product Catalog</h1>
          <p>Maintain the centralized catalog and product variants</p>
        </div>
        <div className="av-access-heading-actions av-product-heading-actions">
          <button
            type="button"
            className="av-access-secondary av-product-taxonomy"
            onClick={onReferences}
          >
            Categories, Brands &amp; Units <span aria-hidden="true">→</span>
          </button>
          {data && (
            <button
              type="button"
              className="av-access-primary av-product-create"
              onClick={() => setForm('add')}
            >
              Add Product
              <AdminIcon name="forwardArrow" theme={theme} />
            </button>
          )}
        </div>
      </div>
      <div className="av-product-preview" role="note">
        <AdminIcon name="roleAdmin" theme={theme} />
        <p>
          Browse and manage product information.
          {demo && (
            <span className="av-dashboard-sr-only">
              {' '}
              Fictional demo catalog. Nothing changes real inventory.
            </span>
          )}
        </p>
      </div>
      {state.status === 'loading' && <LoadingMessage>Loading Product Catalog…</LoadingMessage>}
      {state.status === 'error' && (
        <LoadProblem title="Product Catalog unavailable" message={state.message} onRetry={retry} />
      )}
      {data && (
        <>
          <ProductSearch
            search={search}
            filters={filters}
            theme={theme}
            onSearch={(value) => narrow(value, filters)}
            onOpenFilters={() => setFilterOpen(true)}
            onClear={() => narrow('', { ...emptyProductFilters })}
          />
          <div className="av-product-columns">
            <ProductCatalogList
              products={rows}
              selected={selected}
              demo={demo}
              theme={theme}
              onSelect={setSelectedId}
              page={page}
              pages={pages}
              total={filtered.length}
              onPage={setPage}
            />
            <ProductCatalogDetails
              data={data}
              product={selected}
              onEdit={() => setForm('edit')}
              onVariants={() => setForm('variants')}
            />
          </div>
          {filterOpen && (
            <ProductFilters
              data={data}
              applied={filters}
              onApply={(next) => narrow(search, next)}
              onClose={() => setFilterOpen(false)}
            />
          )}
          {form && (form === 'add' || selected) && (
            <ProductForm
              key={form}
              data={data}
              product={form === 'add' ? undefined : selected!}
              variantsOnly={form === 'variants'}
              service={service}
              onClose={() => setForm(null)}
              onSaved={showSaved}
            />
          )}
        </>
      )}
      <PageFeedback
        message={message}
        closeLabel="Dismiss catalog feedback"
        onClose={() => setMessage('')}
      />
    </main>
  )
}

function ProductSearch({
  search,
  filters,
  theme,
  onSearch,
  onOpenFilters,
  onClear,
}: {
  search: string
  filters: Filters
  theme: DashboardTheme
  onSearch: (value: string) => void
  onOpenFilters: () => void
  onClear: () => void
}) {
  const filterCount = Object.values(filters).filter(Boolean).length
  return (
    <section className="av-product-search-panel" aria-labelledby="admin-product-search-title">
      <h2 id="admin-product-search-title">Search product catalog</h2>
      <div className="av-product-search-controls">
        <label className="av-product-search">
          <AdminIcon name="directorySearch" theme={theme} />
          <span className="av-dashboard-sr-only">Search by product, variant, barcode or SKU</span>
          <input
            type="search"
            placeholder="Search by product, variant, barcode or SKU"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
        </label>
        <p>
          {filterCount
            ? `${filterCount} ${filterCount === 1 ? 'filter' : 'filters'} applied`
            : 'Filter by category, status or variants'}
        </p>
        <button type="button" className="av-product-filter" onClick={onOpenFilters}>
          Filter
          <AdminIcon name="catalogFilterArrow" theme={theme} />
        </button>
      </div>
      {(search || filterCount > 0) && (
        <button type="button" className="av-product-clear" onClick={onClear}>
          Clear search and filters
        </button>
      )}
    </section>
  )
}
