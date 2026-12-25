import { useId, useRef } from 'react'
import { PortalIcon } from './PortalIcon'

export function SharedSupport({ role, onContact }: { role: string; onContact?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const title = useId()
  const restoreFocus = () => {
    if (trigger.current?.getClientRects().length) trigger.current.focus()
    else document.querySelector<HTMLButtonElement>('.portal-open-nav')?.focus()
  }
  return (
    <>
      <div className="portal-support">
        <strong>
          <PortalIcon name="help" size={18} /> Need Help?
        </strong>
        <p>Get help with your account or workspace.</p>
        <button
          ref={trigger}
          type="button"
          onClick={() => {
            ref.current?.showModal()
          }}
        >
          Get Support
        </button>
      </div>
      <dialog
        className="portal-support-dialog"
        ref={ref}
        aria-labelledby={title}
        onClose={restoreFocus}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            const b = event.currentTarget.getBoundingClientRect()
            if (
              event.clientX < b.left ||
              event.clientX > b.right ||
              event.clientY < b.top ||
              event.clientY > b.bottom
            )
              ref.current?.close()
          }
        }}
      >
        <div className="portal-support-dialog-head">
          <span className="portal-support-symbol">
            <PortalIcon name="help" size={24} />
          </span>
          <button type="button" aria-label="Close support" onClick={() => ref.current?.close()}>
            <PortalIcon name="close" size={20} />
          </button>
        </div>
        <h2 id={title}>Support &amp; Documentation</h2>
        <p className="portal-support-role">{role}</p>
        <p>
          For login, permissions or inventory questions, contact your administrator or the
          appropriate team member{onContact ? ' through Chat' : ''}.
        </p>
        <p>
          Describe the issue and the affected page. Never send passwords, verification codes or
          database credentials.
        </p>
        <div className="portal-support-dialog-actions">
          <button type="button" onClick={() => ref.current?.close()}>
            Close
          </button>
          {onContact && (
            <button
              type="button"
              className="portal-support-primary"
              onClick={() => {
                ref.current?.close()
                onContact()
              }}
            >
              <PortalIcon name="chat" size={17} /> Open Chat
            </button>
          )}
        </div>
      </dialog>
    </>
  )
}
