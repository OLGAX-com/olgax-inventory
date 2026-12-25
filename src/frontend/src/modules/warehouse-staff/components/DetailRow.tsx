import type { ReactNode } from 'react'

/** One label and value line inside a confirmation window. */
export function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ws-modal-item-row">
      <span style={{ color: 'var(--ws-muted)' }}>{label}</span>
      <strong>{children}</strong>
    </div>
  )
}
