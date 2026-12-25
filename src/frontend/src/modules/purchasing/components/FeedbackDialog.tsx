import { useEffect, useId, useRef, type ReactNode } from 'react'

export type DialogContent = {
  title: string
  label?: string
  message: ReactNode
  kind?: 'success' | 'notice' | 'error'
  primary?: { label: string; run: () => void }
  secondary?: { label: string; run: () => void }
}
const dialogIcons = { error: '!', success: '\u2713', notice: 'i' }

export function FeedbackDialog({
  content,
  onClose,
}: {
  content: DialogContent
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={`p-dialog p-dialog-${content.kind ?? 'notice'}`}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          const box = event.currentTarget.getBoundingClientRect()
          if (
            event.clientX < box.left ||
            event.clientX > box.right ||
            event.clientY < box.top ||
            event.clientY > box.bottom
          )
            onClose()
        }
      }}
    >
      <button type="button" className="p-dialog-close" aria-label="Close dialog" onClick={onClose}>
        x
      </button>
      <div className="p-dialog-icon" aria-hidden="true">
        {dialogIcons[content.kind ?? 'notice']}
      </div>
      <p className="p-dialog-label">{content.label ?? 'PURCHASING DEMO'}</p>
      <h2 id={titleId}>{content.title}</h2>
      <div className="p-dialog-message">{content.message}</div>
      <div className="p-dialog-actions">
        {content.secondary && (
          <button onClick={content.secondary.run}>{content.secondary.label}</button>
        )}
        <button className="p01-primary" onClick={content.primary?.run ?? onClose}>
          {content.primary?.label ?? 'Close preview'}
        </button>
      </div>
    </dialog>
  )
}
