import { useEffect, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type {
  AdminProductService,
  CatalogProduct,
  CatalogSnapshot,
  ProductFilters as Filters,
} from '../types/productTypes'
import { catalogPage, emptyProductFilters, filterProducts } from '../utils/products'
import { AdminIcon } from '../components/AdminIcon'
import { ProductCatalogDetails, ProductCatalogList } from '../components/ProductCatalogPanels'
import { ProductForm } from '../components/ProductForm'
import { ProductFilters } from '../components/ProductFilters'
import '../styles/products.css'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: CatalogSnapshot }
export function AdminProductCatalog({
  service,
  theme,
  onReferences,
}: {
  service: AdminProductService
  theme: DashboardTheme
  onReferences: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' }),
    [attempt, setAttempt] = useState(0)
  const [search, setSearch] = useState(''),
    [filters, setFilters] = useState<Filters>({ ...emptyProductFilters })
  const [selectedId, setSelectedId] = useState<string | null>('coffee'),
    [requestedPage, setPage] = useState(1)
  const [filterOpen, setFilterOpen] = useState(false),
    [form, setForm] = useState<'add' | 'edit' | 'variants' | null>(null)
  const [message, setMessage] = useState('')
  useEffect(() => {
    let active = true
    service
      .getCatalog()
      .then((data) => {
        if (active) setState({ status: 'ready', data })
      })
      .catch((error) => {
        if (active)
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'Product Catalog is unavailable. No product changes were saved.',
          })
      })
    return () => {
      active = false
    }
  }, [service, attempt])
  const data = state.status === 'ready' ? state.data : null
  const filtered = data ? filterProducts(data.products, search, filters) : []
  const { rows, selected, page, pages } = catalogPage(filtered, requestedPage, selectedId)
  const appliedCount = Object.values(filters).filter(Boolean).length
  const saved = async (product: CatalogProduct) => {
    const snapshot = await service.getCatalog()
    setState({ status: 'ready', data: snapshot })
    setFilters({ ...emptyProductFilters })
    setSearch('')
    setSelectedId(product.id)
    setPage(Math.floor(snapshot.products.findIndex((item) => item.id === product.id) / 5) + 1)
    setMessage(
      service.mode === 'demo'
        ? 'Demo product saved in memory. No live catalog, stock or backend data was changed.'
        : 'Product and variants were saved to the live catalog.',
    )
  }
  return (
    <main
      className="av-admin-content av-product-content"
      id="admin-dashboard-content"
      tabIndex={-1}
    >
      <div className="av-access-eyebrow-row">
        <p className="av-admin-eyebrow">ADMINISTRATION / A07</p>
        <span className="av-access-demo-label">
          {state.status === 'ready'
            ? service.mode === 'real'
              ? 'REAL MODE · Live catalog records'
              : 'DEMO · Fictional data · Changes stay in memory'
            : 'PRODUCT CATALOG'}
        </span>
      </div>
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
          {service.mode !== 'real' && (
            <span className="av-dashboard-sr-only">
              {' '}
              Fictional demo catalog. Nothing changes real inventory.
            </span>
          )}
        </p>
      </div>
      {state.status === 'loading' && (
        <p className="av-admin-load-state" role="status">
          Loading Product Catalog…
        </p>
      )}
      {state.status === 'error' && (
        <div className="av-admin-load-state" role="alert">
          <h2>Product Catalog unavailable</h2>
          <p>{state.message}</p>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((value) => value + 1)
            }}
          >
            Retry
          </button>
        </div>
      )}
      {data && (
        <>
          <section className="av-product-search-panel" aria-labelledby="admin-product-search-title">
            <h2 id="admin-product-search-title">Search product catalog</h2>
            <div className="av-product-search-controls">
              <label className="av-product-search">
                <AdminIcon name="directorySearch" theme={theme} />
                <span className="av-dashboard-sr-only">
                  Search by product, variant, barcode or SKU
                </span>
                <input
                  type="search"
                  placeholder="Search by product, variant, barcode or SKU"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value)
                    setPage(1)
                  }}
                />
              </label>
              <p>
                {appliedCount
                  ? `${appliedCount} ${appliedCount === 1 ? 'filter' : 'filters'} applied`
                  : 'Filter by category, status or variants'}
              </p>
              <button
                type="button"
                className="av-product-filter"
                onClick={() => setFilterOpen(true)}
              >
                Filter
                <AdminIcon name="catalogFilterArrow" theme={theme} />
              </button>
            </div>
            {(search || appliedCount > 0) && (
              <button
                type="button"
                className="av-product-clear"
                onClick={() => {
                  setSearch('')
                  setFilters({ ...emptyProductFilters })
                  setPage(1)
                }}
              >
                Clear search and filters
              </button>
            )}
          </section>
          <div className="av-product-columns">
            <ProductCatalogList
              products={rows}
              selected={selected}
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
              onApply={(next) => {
                setFilters(next)
                setPage(1)
              }}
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
              onSaved={saved}
            />
          )}
        </>
      )}
      <div className="av-access-feedback" role="status" aria-live="polite">
        {message && (
          <>
            <span>{message}</span>
            <button
              type="button"
              aria-label="Dismiss catalog feedback"
              onClick={() => setMessage('')}
            >
              ×
            </button>
          </>
        )}
      </div>
    </main>
  )
}
