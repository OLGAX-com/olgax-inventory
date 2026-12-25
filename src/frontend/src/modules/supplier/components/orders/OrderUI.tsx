import { useEffect, type ReactNode } from 'react'
import '../../styles/supplier-purchase-orders.css'

/** Icons of the Purchase Orders page. An unknown name shows the clipboard. */
export function OrderIcon({ name, size = 21 }: { name: string; size?: number }) {
  const paths: Record<string, ReactNode> = {
    warehouse: (
      <>
        <path d="M3 21V8l9-5 9 5v13M3 10l9-5 9 5M7 21v-8h10v8M7 17h10M10 13v8M14 13v8" />
      </>
    ),
    clipboard: (
      <>
        <rect x="5" y="5" width="14" height="16" rx="2" />
        <rect x="9" y="2" width="6" height="5" rx="1" />
        <path d="M9 12h6M9 16h6" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
    truck: (
      <>
        <path d="M3 5h11v12H3zM14 9h4l3 4v4h-7" />
        <circle cx="7" cy="19" r="2" />
        <circle cx="18" cy="19" r="2" />
      </>
    ),
    return: (
      <>
        <path d="M3 11a9 9 0 1 1 3 7M3 16v-5h5M12 7v5l-3 3" />
      </>
    ),
    info: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 11v5M12 8h.01" />
      </>
    ),
    close: <path d="M6 6l12 12M18 6 6 18" />,
    chevron: <path d="m9 6 6 6-6 6" />,
    arrow: <path d="M4 12h16m-6-6 6 6-6 6" />,
    check: <path d="m4 12 5 5L20 6" />,
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] ?? paths.clipboard}
    </svg>
  )
}

export function Pill({
  children,
  tone,
}: {
  children: ReactNode
  tone: 'blue' | 'green' | 'orange' | 'red'
}) {
  return <span className={`spo-pill spo-${tone}`}>{children}</span>
}
export function DetailPair({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="spo-modal-field">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}
export function OrderModal({
  children,
  titleId,
  onClose,
  width,
}: {
  children: ReactNode
  titleId: string
  onClose: () => void
  width?: 'wide' | 'confirm'
}) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])
  return (
    <div
      className="spo-modal-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.currentTarget === event.target) onClose()
      }}
    >
      <section
        className={`spo-modal ${width === 'wide' ? 'spo-modal-wide' : width === 'confirm' ? 'spo-modal-confirm' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button type="button" className="spo-modal-x" onClick={onClose} aria-label="Close popup">
          <OrderIcon name="close" size={18} />
        </button>
        {children}
      </section>
    </div>
  )
}

export function CardHeading({
  title,
  subtitle,
  badge,
}: {
  title: string
  subtitle: ReactNode
  badge?: ReactNode
}) {
  return (
    <div className="spo-card-heading">
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      {badge}
    </div>
  )
}

/** The table body and head are grids of div elements, so every table needs its own CSS class. */
export function OrderTable({
  className,
  columns,
  children,
}: {
  className: string
  columns: string[]
  children: ReactNode
}) {
  return (
    <div className="spo-table-scroll">
      <div className={`spo-table ${className}`}>
        <div className="spo-table-head">
          {columns.map((column) => (
            <span key={column}>{column}</span>
          ))}
        </div>
        {children}
      </div>
    </div>
  )
}

export const EmptyRows = ({ children }: { children: ReactNode }) => (
  <p className="spo-empty-rows" role="status">
    {children}
  </p>
)

export function RowButton({ children, onClick }: { children: string; onClick: () => void }) {
  return (
    <button type="button" className="spo-action" onClick={onClick}>
      {children} <OrderIcon name="arrow" size={14} />
    </button>
  )
}
