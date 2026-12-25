import { useId, type ReactNode } from 'react'
import './dashboard-ui.css'

export type DashboardTone = 'blue' | 'teal' | 'warning'

export function DashboardPanel({
  title,
  subtitle,
  children,
  accessory,
  className = '',
}: {
  title: string
  subtitle?: string
  children: ReactNode
  accessory?: ReactNode
  className?: string
}) {
  const headingId = useId()
  return (
    <section className={`av-dashboard-panel ${className}`} aria-labelledby={headingId}>
      <div className="av-dashboard-panel-heading">
        <div>
          <h2 id={headingId}>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {accessory}
      </div>
      {children}
    </section>
  )
}

export function SummaryCard({
  label,
  value,
  note,
  icon,
  tone = 'blue',
}: {
  label: string
  value: string | number
  note: string
  icon: ReactNode
  tone?: DashboardTone
}) {
  return (
    <article
      className={`av-summary-card av-summary-card--${tone}`}
      aria-label={`${label}: ${value}`}
    >
      <h2>{label}</h2>
      <span className={`av-dashboard-icon-tile av-dashboard-icon-tile--${tone}`}>{icon}</span>
      <strong data-admin-kpi={label}>
        {typeof value === 'number' ? value.toLocaleString('en-LK') : value}
      </strong>
      <p>{note}</p>
    </article>
  )
}

export function SummaryMeter({
  label,
  value,
  max,
  displayValue,
  tone = 'teal',
}: {
  label: string
  value: number
  max: number
  displayValue: string
  tone?: DashboardTone
}) {
  const width = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className={`av-summary-meter av-summary-meter--${tone}`}>
      <div className="av-summary-meter-label">
        <span>{label}</span>
        <span>{displayValue}</span>
      </div>
      <div
        className="av-summary-meter-track"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={displayValue}
      >
        <span style={{ width: `${width}%` }} />
      </div>
    </div>
  )
}
