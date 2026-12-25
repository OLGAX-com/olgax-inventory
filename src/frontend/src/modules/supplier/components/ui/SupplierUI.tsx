import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'
import '../../styles/supplier-remaining-pages.css'
import { PageIcon } from './PageIcon'

export type Tone = 'blue' | 'orange' | 'teal' | 'green' | 'red'

export function Tag({ tone = 'blue', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`srm-tag srm-${tone}`}>{children}</span>
}
export function Panel({
  title,
  subtitle,
  badge,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  badge?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={`srm-panel ${className}`}>
      <div className="srm-panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle && <p>{subtitle}</p>}
        </div>
        {badge}
      </div>
      {children}
    </section>
  )
}
export function Banner({
  title,
  subtitle,
  icon = 'info',
}: {
  title: string
  subtitle: string
  icon?: string
}) {
  return (
    <div className="srm-banner">
      <span className="srm-banner-icon">
        <PageIcon name={icon} size={23} />
      </span>
      <div>
        <strong>{title}</strong>
        <small>{subtitle}</small>
      </div>
    </div>
  )
}
export function Metrics({
  items,
}: {
  items: { label: string; value: string; detail: string; icon: string; tone: Tone }[]
}) {
  return (
    <div className="srm-metrics">
      {items.map((metric) => (
        <article className="srm-metric" key={metric.label}>
          <span>{metric.label}</span>
          <div className={`srm-metric-icon srm-${metric.tone}`}>
            <PageIcon name={metric.icon} size={21} />
          </div>
          <strong className={`srm-ink-${metric.tone}`}>{metric.value}</strong>
          <small>{metric.detail}</small>
        </article>
      ))}
    </div>
  )
}
export function Table({
  columns,
  children,
  className = '',
}: {
  columns: string[]
  children: ReactNode
  className?: string
}) {
  return (
    <div className="srm-table-clip">
      <div className={`srm-table ${className}`}>
        <div className="srm-table-head">
          {columns.map((column, i) => (
            <span key={i}>{column}</span>
          ))}
        </div>
        {children}
      </div>
    </div>
  )
}
export function TableRow({ items, children }: { items: ReactNode[]; children?: ReactNode }) {
  return (
    <div className="srm-table-row">
      {items.map((item, i) => (
        <div key={i}>{item}</div>
      ))}
      {children}
    </div>
  )
}
export function TableCell({ primary, secondary }: { primary: ReactNode; secondary?: ReactNode }) {
  return (
    <span className="srm-cell">
      <strong>{primary}</strong>
      {secondary && <small>{secondary}</small>}
    </span>
  )
}
export function RowAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return (
    <button type="button" className="srm-action" onClick={onClick}>
      {children}
      <PageIcon name="arrow" size={14} />
    </button>
  )
}
export function Modal({
  children,
  onClose,
  titleId = 'srm-modal-title',
  size = 'normal',
}: {
  children: ReactNode
  onClose: () => void
  titleId?: string
  size?: 'normal' | 'wide' | 'small'
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  const closeHandler = useRef(onClose)
  useEffect(() => {
    closeHandler.current = onClose
  }, [onClose])
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    function closeOnEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') closeHandler.current()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('keydown', closeOnEscape)
      previous?.focus()
    }
  }, [])
  return (
    <div
      className="srm-overlay"
      onMouseDown={(e) => {
        if (e.currentTarget === e.target) onClose()
      }}
    >
      <section
        className={`srm-modal srm-modal-${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <button
          ref={closeRef}
          type="button"
          className="srm-modal-close"
          aria-label="Close popup"
          onClick={onClose}
        >
          <PageIcon name="close" />
        </button>
        {children}
      </section>
    </div>
  )
}
export function ModalTitle({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow: string
  title: string
  subtitle?: string
}) {
  return (
    <div className="srm-modal-title">
      <div>{eyebrow}</div>
      <h2 id="srm-modal-title">{title}</h2>
      {subtitle && <p>{subtitle}</p>}
    </div>
  )
}
export function ModalButtons({
  main,
  alt,
  onMain,
  onAlt,
}: {
  main: string
  alt?: string
  onMain: () => void
  onAlt?: () => void
}) {
  return (
    <div className="srm-modal-buttons">
      <button type="button" className="srm-btn-primary" onClick={onMain}>
        {main}
      </button>
      {alt && onAlt && (
        <button className="srm-btn-soft" type="button" onClick={onAlt}>
          {alt}
        </button>
      )}
    </div>
  )
}
export function Note({ children, tone = 'blue' }: { children: ReactNode; tone?: Tone }) {
  return <div className={`srm-note srm-${tone}`}>{children}</div>
}

export type Facts = (readonly [label: string, value: ReactNode])[]

export function DetailsGrid({ items }: { items: Facts }) {
  return (
    <div className="srm-details-grid">
      {items.map(([label, value]) => (
        <div className="srm-detail" key={label}>
          <small>{label}</small>
          <strong>{value}</strong>
        </div>
      ))}
    </div>
  )
}

/** Numbered steps that explain who does what in a workflow. */
export function StepList({ steps }: { steps: (readonly [title: string, detail: string])[] }) {
  return (
    <div className="srm-step-list">
      {steps.map(([title, detail], i) => (
        <div className="srm-step" key={title}>
          <span className={`srm-step-num srm-step-${i}`}>0{i + 1}</span>
          <div>
            <strong>{title}</strong>
            <small>{detail}</small>
          </div>
        </div>
      ))}
    </div>
  )
}

/** One labelled text box. A "*" in the label marks a required field. */
export function TextField({
  label,
  value,
  onChange,
  ...input
}: {
  label: string
  value: string
  onChange: (value: string) => void
} & Omit<ComponentProps<'input'>, 'value' | 'onChange'>) {
  return (
    <label className="srm-field">
      <span>{label}</span>
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required={label.includes('*')}
        {...input}
      />
    </label>
  )
}
