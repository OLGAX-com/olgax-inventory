import { orderStatuses, type OrderFilters as Filters, type SupplierSummary } from '../types/types'

export function OrderFilters({
  filters,
  suppliers,
  months,
  onChange,
  prefix,
  statuses = orderStatuses,
}: {
  filters: Filters
  suppliers: SupplierSummary[]
  months: string[]
  onChange: (filters: Filters) => void
  prefix: string
  statuses?: readonly string[]
}) {
  const update = (key: keyof Filters, value: string) => onChange({ ...filters, [key]: value })
  return (
    <div className="p01-filter-fields">
      <label className="p01-sr-only" htmlFor={`${prefix}-search`}>
        Search purchase orders
      </label>
      <input
        id={`${prefix}-search`}
        type="search"
        placeholder="Search PO / supplier..."
        value={filters.search}
        onChange={(e) => update('search', e.target.value)}
      />
      <label className="p01-sr-only" htmlFor={`${prefix}-status`}>
        Order status
      </label>
      <select
        id={`${prefix}-status`}
        value={filters.status}
        onChange={(e) => update('status', e.target.value)}
      >
        <option value="">Status: All</option>
        {statuses.map((status) => (
          <option key={status}>{status}</option>
        ))}
      </select>
      <label className="p01-sr-only" htmlFor={`${prefix}-supplier`}>
        Supplier
      </label>
      <select
        id={`${prefix}-supplier`}
        value={filters.supplierId}
        onChange={(e) => update('supplierId', e.target.value)}
      >
        <option value="">Supplier: All</option>
        {suppliers.map((supplier) => (
          <option key={supplier.id} value={supplier.id}>
            {supplier.name}
          </option>
        ))}
      </select>
      <label className="p01-sr-only" htmlFor={`${prefix}-month`}>
        Order month
      </label>
      <select
        id={`${prefix}-month`}
        value={filters.month}
        onChange={(e) => update('month', e.target.value)}
      >
        <option value="">Date range: All</option>
        {months.map((month) => (
          <option key={month} value={month}>
            {new Intl.DateTimeFormat('en-LK', {
              year: 'numeric',
              month: 'long',
              timeZone: 'UTC',
            }).format(new Date(`${month}-01T00:00:00Z`))}
          </option>
        ))}
      </select>
    </div>
  )
}
