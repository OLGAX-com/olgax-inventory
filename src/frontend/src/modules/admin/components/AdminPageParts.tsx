import type { ReactNode } from 'react'

export function LoadingMessage({ children }: { children: string }) {
  return (
    <p className="av-admin-load-state" role="status">
      {children}
    </p>
  )
}

export function LoadProblem({
  title,
  message,
  onRetry,
  children,
}: {
  title: string
  message: string
  onRetry: () => void
  children?: ReactNode
}) {
  return (
    <div className="av-admin-load-state" role="alert">
      <h2>{title}</h2>
      <p>{message}</p>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
      {children}
    </div>
  )
}

/** The result of the last action, shown until the user closes it. */
export function PageFeedback({
  message,
  closeLabel,
  onClose,
}: {
  message: string
  closeLabel: string
  onClose: () => void
}) {
  return (
    <div className="av-access-feedback" role="status" aria-live="polite">
      {message && (
        <>
          <span>{message}</span>
          <button type="button" aria-label={closeLabel} onClick={onClose}>
            ×
          </button>
        </>
      )}
    </div>
  )
}

/** The small line above the title: section and mode. */
export function PageEyebrow({ section, note }: { section: string; note: string }) {
  return (
    <div className="av-access-eyebrow-row">
      <p className="av-admin-eyebrow">{section}</p>
      <span className="av-access-demo-label">{note}</span>
    </div>
  )
}

export function DetailList({ rows }: { rows: [label: string, value: ReactNode][] }) {
  return (
    <dl>
      {rows.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}
