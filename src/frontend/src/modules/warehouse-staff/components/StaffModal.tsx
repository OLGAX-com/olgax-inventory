import { useEffect, type CSSProperties, type ReactNode } from 'react'

type Props = {
  label: string
  onClose: () => void
  className?: string
  style?: CSSProperties
  children: ReactNode
}

/** Window shown over the page. It closes with ×, Escape or a click outside the card. */
export function StaffModal({ label, onClose, className = '', style, children }: Props) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  return (
    <div
      className="ws-modal-scrim"
      role="presentation"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        className={`ws-modal-card ${className}`.trim()}
        style={style}
        role="dialog"
        aria-modal="true"
        aria-label={label}
      >
        <button type="button" className="ws-modal-close-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
        {children}
      </div>
    </div>
  )
}
