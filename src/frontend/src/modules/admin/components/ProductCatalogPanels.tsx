import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { CatalogProduct, CatalogSnapshot } from '../types/productTypes'
import { AccessBadge } from './AccessUI'
import { AdminIcon } from './AdminIcon'

export function ProductCatalogList({
  products,
  selected,
  theme,
  onSelect,
  page,
  pages,
  total,
  onPage,
}: {
  products: CatalogProduct[]
  selected: CatalogProduct | null
  theme: DashboardTheme
  onSelect: (id: string) => void
  page: number
  pages: number
  total: number
  onPage: (page: number) => void
}) {
  return (
    <section className="av-product-list" aria-labelledby="admin-products-title">
      <div className="av-product-list-heading">
        <h2 id="admin-products-title">Products &amp; variants</h2>
        <span>{total} DEMO PRODUCTS</span>
      </div>
      <div className="av-product-column-headings" aria-hidden="true">
        <span>PRODUCT</span>
        <span>SKU / VARIANTS</span>
        <span>STATUS</span>
      </div>
      <ul
        className="av-product-rows"
        aria-label="Select a product to view details"
        onKeyDown={(event) => {
          if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return
          const buttons = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('button')]
          const at = buttons.indexOf(document.activeElement as HTMLButtonElement)
          const next =
            event.key === 'Home'
              ? 0
              : event.key === 'End'
                ? buttons.length - 1
                : Math.min(
                    buttons.length - 1,
                    Math.max(0, at + (event.key === 'ArrowDown' ? 1 : -1)),
                  )
          if (buttons[next]) {
            event.preventDefault()
            buttons[next].focus()
            onSelect(products[next].id)
          }
        }}
      >
        {products.map((product) => (
          <li key={product.id}>
            <button
              type="button"
              aria-pressed={selected?.id === product.id}
              onClick={() => onSelect(product.id)}
            >
              <span className="av-product-name">
                <span className="av-product-tile">
                  <AdminIcon name="catalogPackage" theme={theme} />
                </span>
                <strong>{product.name}</strong>
              </span>
              <span className="av-product-sku">
                {product.sku} · {product.variants.length}{' '}
                {product.variants.length === 1 ? 'variant' : 'variants'}
              </span>
              <AccessBadge value={product.status} />
            </button>
          </li>
        ))}
      </ul>
      {!products.length && (
        <p className="av-product-empty" role="status">
          No products match this search and filters.
        </p>
      )}
      <footer className="av-product-pagination">
        <p>
          Showing {total ? (page - 1) * 5 + 1 : 0}–{Math.min(page * 5, total)} of {total} sample
          products
        </p>
        <nav aria-label="Product catalog pages">
          <button
            type="button"
            aria-label="Previous product page"
            disabled={page === 1}
            onClick={() => onPage(page - 1)}
          >
            ‹
          </button>
          <span>
            Page {page} of {pages}
          </span>
          <button
            type="button"
            aria-label="Next product page"
            disabled={page === pages}
            onClick={() => onPage(page + 1)}
          >
            ›
          </button>
        </nav>
      </footer>
    </section>
  )
}

export function ProductCatalogDetails({
  product,
  data,
  onEdit,
  onVariants,
}: {
  product: CatalogProduct | null
  data: CatalogSnapshot
  onEdit: () => void
  onVariants: () => void
}) {
  const name = (options: { id: string; name: string }[], id: string) =>
    options.find((option) => option.id === id)?.name ?? 'Not specified'
  return (
    <aside
      className="av-product-details"
      aria-labelledby="admin-product-details-title"
      aria-live="polite"
    >
      <h2 id="admin-product-details-title">Product details</h2>
      {product ? (
        <>
          <h3>{product.name}</h3>
          <div className="av-product-details-identity">
            <p>{product.sku}</p>
            <AccessBadge value={product.status} />
          </div>
          <dl>
            {[
              ['Category', name(data.categories, product.categoryId)],
              ['Brand', name(data.brands, product.brandId)],
              ['Supplier', name(data.suppliers, product.supplierId)],
              ['Packaging', product.packaging || 'Not specified'],
              ['Variant count', String(product.variants.length)],
            ].map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h4>AVAILABLE VARIANTS</h4>
          <ul className="av-product-variant-cards">
            {product.variants.map((variant) => (
              <li key={variant.sku}>
                <strong>{variant.size}</strong>
                <span>{variant.sku}</span>
              </li>
            ))}
          </ul>
          {!product.variants.length && (
            <p className="av-product-no-variants">
              No variants configured. Base unit: {name(data.units, product.baseUnitId)}.
            </p>
          )}
          <div className="av-product-details-actions">
            <button type="button" className="av-access-primary" onClick={onEdit}>
              Edit Product
            </button>
            <button type="button" className="av-access-secondary" onClick={onVariants}>
              Manage Variants
            </button>
          </div>
          <p className="av-product-details-hint">
            Edit product details or its individual variants.
          </p>
        </>
      ) : (
        <p className="av-product-empty">
          No matching product selected. Clear search or reset filters to view details.
        </p>
      )}
    </aside>
  )
}
