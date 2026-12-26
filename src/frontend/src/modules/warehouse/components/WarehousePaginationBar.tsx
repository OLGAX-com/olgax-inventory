import { PAGINATION_ROW_OPTIONS } from '../data/warehouseConstants'

type WarehousePaginationBarProps = {
  /** Total count of filtered records across all pages. */
  total: number
  /** Current 1-based page number. */
  page: number
  /** Active number of rows shown per page. */
  rowsPerPage: number
  /** Plural noun displayed after total count (e.g. "activities", "corrections"). */
  label: string
  /** Optional custom page size options list (defaults to PAGINATION_ROW_OPTIONS). */
  pageSizeOptions?: readonly number[]
  /** Callback invoked when navigating to a different page. */
  onPageChange: (next: number) => void
  /** Callback invoked when the user changes rows-per-page selection. */
  onRowsPerPageChange: (next: number) => void
}

/**
 * Shared table pagination bar with selectable rows-per-page and Previous/Next controls.
 */
export function WarehousePaginationBar({
  total,
  page,
  rowsPerPage,
  label,
  pageSizeOptions = PAGINATION_ROW_OPTIONS,
  onPageChange,
  onRowsPerPageChange,
}: WarehousePaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(total / rowsPerPage))
  const safePage = Math.min(page, totalPages)

  return (
    <div className="wm-pagination-bar">
      <span>
        Showing {total === 0 ? 0 : (safePage - 1) * rowsPerPage + 1}–
        {Math.min(safePage * rowsPerPage, total)} of {total} {label}
      </span>
      <div className="wm-pagination-controls">
        <span>Rows per page</span>
        <select
          aria-label={`Rows per page for ${label}`}
          className="wm-select wm-select--rows"
          value={rowsPerPage}
          onChange={(e) => onRowsPerPageChange(Number(e.target.value))}
        >
          {pageSizeOptions.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="wm-btn wm-btn--outline wm-btn--sm"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
        >
          Previous
        </button>
        <span className="wm-page-num">{safePage}</span>
        <span>of {totalPages}</span>
        <button
          type="button"
          className="wm-btn wm-btn--outline wm-btn--sm"
          disabled={safePage >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
        >
          Next
        </button>
      </div>
    </div>
  )
}
