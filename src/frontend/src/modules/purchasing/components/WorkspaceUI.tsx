import { useId, useState, type ReactNode } from 'react'

export function Metrics({ items }: { items: { label: string; value: ReactNode; note: string }[] }) {
  return (
    <section className="p01-metrics p-metrics" aria-label="Page summary">
      {items.map((item) => (
        <article className="p01-metric" key={item.label}>
          <h2>{item.label}</h2>
          <strong>{item.value}</strong>
          <p>{item.note}</p>
        </article>
      ))}
    </section>
  )
}
export function Panel({
  title,
  subtitle,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`p01-panel p-panel ${className}`}>
      <h2>{title}</h2>
      {subtitle && <p className="p01-muted">{subtitle}</p>}
      {children}
    </section>
  )
}
export function Information({ title, children }: { title: string; children: ReactNode }) {
  return (
    <aside className="p-information">
      <h3>{title}</h3>
      <div>{children}</div>
    </aside>
  )
}
export function Badge({ children }: { children: string }) {
  return (
    <span className={`p-badge p-badge-${children.toLowerCase().replaceAll(' ', '-')}`}>
      {children}
    </span>
  )
}
export function SearchField({
  value,
  onChange,
  label = 'Search',
  placeholder,
}: {
  value: string
  onChange: (value: string) => void
  label?: string
  placeholder?: string
}) {
  const id = useId()
  return (
    <label className="p-filter-field" htmlFor={id}>
      <span className="p01-sr-only">{label}</span>
      <input
        id={id}
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder ?? label}
      />
    </label>
  )
}
export function SelectField({
  label,
  value,
  options,
  onChange,
  all = 'All',
}: {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  all?: string
}) {
  const id = useId()
  return (
    <label className="p-filter-field" htmlFor={id}>
      <span className="p01-sr-only">{label}</span>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">
          {label}: {all}
        </option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  )
}
export function RecordList<T extends { id: string }>({
  records,
  render,
  empty = 'No records match these filters.',
}: {
  records: T[]
  render: (record: T) => ReactNode
  empty?: string
}) {
  const size = 4
  const [page, setPage] = useState(0)
  const current = Math.min(page, Math.max(0, Math.ceil(records.length / size) - 1))
  if (!records.length)
    return (
      <p className="p01-empty" role="status">
        {empty}
      </p>
    )
  return (
    <>
      <ul className="p-record-list">
        {records.slice(current * size, (current + 1) * size).map((record) => (
          <li key={record.id}>{render(record)}</li>
        ))}
      </ul>
      <nav className="p01-pagination" aria-label="Record pagination">
        <span aria-live="polite">
          {current * size + 1}-{Math.min((current + 1) * size, records.length)} of {records.length}
        </span>
        <button disabled={!current} onClick={() => setPage(current - 1)}>
          Previous
        </button>
        <button
          disabled={(current + 1) * size >= records.length}
          onClick={() => setPage(current + 1)}
        >
          Next
        </button>
      </nav>
    </>
  )
}
export function RecordButton({
  selected,
  title,
  note,
  status,
  onClick,
}: {
  selected: boolean
  title: string
  note: string
  status?: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      className={`p-record ${selected ? 'p-record-selected' : ''}`}
      aria-pressed={selected}
      onClick={onClick}
    >
      <span>
        <strong>{title}</strong>
        <small>{note}</small>
      </span>
      {status && <Badge>{status}</Badge>}
    </button>
  )
}
export function DefinitionList({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="p-definitions">
      {items.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
export function ActionBar({
  title,
  note,
  children,
}: {
  title: string
  note: string
  children: ReactNode
}) {
  return (
    <footer className="p01-panel p01-action-bar">
      <div>
        <h2>{title}</h2>
        <p>{note}</p>
      </div>
      <div className="p01-action-buttons">{children}</div>
    </footer>
  )
}
export function RestrictedActions() {
  return (
    <div className="p-restricted">
      <p>
        Approval authority and state transitions require team decisions and backend authorization
        (TBD-03/05/06). These actions are unavailable.
      </p>
      <div>
        <button disabled>Request approval</button>
        <button disabled>Approve order</button>
        <button disabled>Issue to supplier</button>
        <button disabled>Close order</button>
      </div>
    </div>
  )
}
