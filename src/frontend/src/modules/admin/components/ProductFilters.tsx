import { useState, type FormEvent } from 'react'
import {
  productStatuses,
  type CatalogSnapshot,
  type ProductFilters as Filters,
} from '../types/productTypes'
import { emptyProductFilters } from '../utils/products'
import { AccessField, AdminDialog } from './AccessUI'

/** The filters change only after "Apply Filters". */
export function ProductFilters({
  data,
  applied,
  onApply,
  onClose,
}: {
  data: CatalogSnapshot
  applied: Filters
  onApply: (filters: Filters) => void
  onClose: () => void
}) {
  const [draft, setDraft] = useState({ ...applied })
  const submit = (event: FormEvent) => {
    event.preventDefault()
    onApply(draft)
    onClose()
  }
  return (
    <AdminDialog
      title="Filter Products"
      subtitle="Narrow the centralized product catalog."
      onClose={onClose}
      className="av-product-filter-dialog"
    >
      <form onSubmit={submit}>
        <div className="av-product-filter-fields">
          <AccessField
            label="Category"
            value={draft.categoryId}
            autoFocus
            onChange={(categoryId) => setDraft((previous) => ({ ...previous, categoryId }))}
          >
            <option value="">All Categories</option>
            {data.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </AccessField>
          <AccessField
            label="Product Status"
            value={draft.status}
            onChange={(status) => setDraft((previous) => ({ ...previous, status }))}
          >
            <option value="">All Statuses</option>
            {productStatuses.map((status) => (
              <option key={status}>{status}</option>
            ))}
          </AccessField>
          <AccessField
            label="Variants"
            value={draft.variants}
            onChange={(variants) =>
              setDraft((previous) => ({ ...previous, variants: variants as Filters['variants'] }))
            }
          >
            <option value="">All Products</option>
            <option value="with">With variants</option>
            <option value="without">Without variants</option>
            <option value="multiple">Multiple variants</option>
          </AccessField>
        </div>
        <footer className="av-access-dialog-actions">
          <button
            type="button"
            className="av-access-cancel"
            onClick={() => setDraft({ ...emptyProductFilters })}
          >
            Reset
          </button>
          <button type="submit" className="av-access-primary">
            Apply Filters
          </button>
        </footer>
      </form>
    </AdminDialog>
  )
}
