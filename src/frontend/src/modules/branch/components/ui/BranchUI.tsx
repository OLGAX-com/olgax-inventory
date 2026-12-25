import type { ReactNode } from 'react'
import type { Workspace } from '../../real/branchApi'
import { BranchOverview } from '../BranchOverview'

export function PageFrame({
  title,
  subtitle,
  children,
  tag,
  workspace,
}: {
  /** The live branch. Demo pages leave it out and show the sample branch. */
  workspace?: Workspace
  title: string
  subtitle: string
  children: ReactNode
  tag: string
}) {
  return (
    <div className="bm-home bm-pages">
      <BranchOverview workspace={workspace} summary={false} />
      <div className="bp-title">
        <div>
          <h1>{title}</h1>
          <p>{subtitle}</p>
        </div>
        <span className="bp-title-tag">{tag}</span>
      </div>
      {children}
    </div>
  )
}

export function Panel({
  title,
  subtitle,
  children,
  action,
  className = '',
}: {
  title: string
  subtitle?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <section className={`bp-panel ${className}`}>
      <div className="bp-panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

export function StatCard({
  label,
  value,
  caption,
  tone = 'blue',
}: {
  label: string
  value: string
  caption: string
  tone?: string
}) {
  return (
    <article className="bp-stat">
      <span>{label}</span>
      <strong className={`bp-color-${tone}`}>{value}</strong>
      <small>{caption}</small>
    </article>
  )
}

export function Status({ status }: { status: string }) {
  return (
    <span className={`bp-status bp-status--${status.toLowerCase().replace(/\s+/g, '-')}`}>
      ● {status}
    </span>
  )
}

/** Shows one label and value line in a details panel. */
export function Detail({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="bp-detail">
      <small>{label}</small>
      <strong>{value}</strong>
    </div>
  )
}

export function BranchTable({ columns, children }: { columns: string[]; children: ReactNode }) {
  return (
    <table className="bp-native-table">
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column}>{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  )
}

export function Pager({
  page,
  pages,
  label,
  onChange,
}: {
  page: number
  pages: number
  label: string
  onChange: (page: number) => void
}) {
  return (
    <div className="bp-table-footer">
      <span>{label}</span>
      <div>
        <button disabled={page === 1} onClick={() => onChange(page - 1)}>
          Previous
        </button>
        <button disabled={page === pages} onClick={() => onChange(page + 1)}>
          Next
        </button>
      </div>
    </div>
  )
}
