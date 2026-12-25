import { useEffect, useRef, type ReactNode } from 'react'

export function ManagerDialog({
  title,
  onClose,
  children,
}: {
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="bm-pages bp-modal bm-item-dialog"
      onCancel={onClose}
    >
      <div className="bp-panel-head">
        <h2>{title}</h2>
        <button type="button" className="bp-secondary" onClick={onClose}>
          Close
        </button>
      </div>
      {children}
    </dialog>
  )
}
