import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import '../styles/branch-popups.css'

import { POPUP_EVENT } from './branchPopupEvents'
import type { BranchPopup } from './branchPopupTypes'

export type { BranchPopup } from './branchPopupTypes'

function Summary({
  title,
  badge,
  children,
  footer,
}: {
  title: string
  badge?: string
  children: ReactNode
  footer?: string
}) {
  return (
    <div className="bm-popup-summary">
      <div className="bm-popup-summary-head">
        <span>{title}</span>
        {badge && <span className="bm-popup-pending">{badge}</span>}
      </div>
      <div className="bm-popup-summary-content">{children}</div>
      {footer && <p className="bm-popup-summary-footer">{footer}</p>}
    </div>
  )
}
function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="bm-popup-detail">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

export function BranchPopupHost() {
  const [popup, setPopup] = useState<BranchPopup | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const receive = (event: Event) => {
      previousFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      setPopup((event as CustomEvent<BranchPopup>).detail)
    }
    window.addEventListener(POPUP_EVENT, receive)
    return () => window.removeEventListener(POPUP_EVENT, receive)
  }, [])

  useEffect(() => {
    if (!popup) return
    closeRef.current?.focus()
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPopup(null)
      if (event.key === 'Tab') {
        const panel = document.querySelector<HTMLElement>('.bm-popup-card')
        if (!panel) return
        const buttons = [...panel.querySelectorAll<HTMLButtonElement>('button:not([disabled])')]
        if (!buttons.length) return
        if (event.shiftKey && document.activeElement === buttons[0]) {
          event.preventDefault()
          buttons[buttons.length - 1].focus()
        } else if (!event.shiftKey && document.activeElement === buttons[buttons.length - 1]) {
          event.preventDefault()
          buttons[0].focus()
        }
      }
    }
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('keydown', escape)
      previousFocus.current?.focus()
    }
  }, [popup])

  if (!popup) return null
  const close = () => setPopup(null)
  const isWarning = popup.kind === 'warning'
  let badge = 'CONFIRMATION',
    title = '',
    description = '',
    button = 'Back',
    footnote = 'Demo interface · No backend action was performed.'
  let content: ReactNode

  switch (popup.kind) {
    case 'request': {
      const sum = popup.items.reduce((n, item) => n + item.quantity, 0)
      badge = 'REQUEST SAVED'
      title = 'Request saved successfully!'
      description = 'Your stock request has been added to the local demo history.'
      button = 'Back to Requests'
      footnote = `Track ${popup.id} under Sent requests · No warehouse request was transmitted.`
      content = (
        <Summary
          title="REQUEST SUMMARY"
          badge="Pending review"
          footer={`To: Warehouse   •   ${popup.items.length} items   •   ${sum} units total`}
        >
          {popup.items.map((item, i) => (
            <Detail key={`${item.sku}-${i}`} label={item.name} value={`${item.quantity} units`} />
          ))}
        </Summary>
      )
      break
    }
    case 'staff-offer':
    case 'staff-removal': {
      const offer = popup.kind === 'staff-offer'
      badge = offer ? 'OFFER MESSAGE PREPARED' : 'REMOVAL NOTICE PREPARED'
      title = 'Staff message prepared!'
      description = offer
        ? 'Your priority-sale instructions were added to the local staff message history.'
        : 'Your stop-sale and removal instructions were added to the local staff message history.'
      button = 'Back to Exceptions'
      footnote = offer
        ? 'Demo only — no message was delivered; an offer still requires approval.'
        : 'Demo only — no message was delivered; staff must still request removal.'
      content = (
        <Summary
          title="MESSAGE SUMMARY"
          badge="Saved locally"
          footer={
            offer
              ? 'Priority sale • Unexpired batch only'
              : 'Stop sale • Isolate items • Request removal'
          }
        >
          <Detail
            label={offer ? 'Fresh milk • M-2710' : 'Fresh cream • C-1910'}
            value={offer ? '24 units • Near expiry' : '8 units • Expired'}
          />
          <Detail label="Recipients" value={popup.recipient} />
        </Summary>
      )
      break
    }
    case 'password': {
      badge = 'PASSWORD FORMAT VALID'
      title = 'Password update preview!'
      description =
        'Your new password meets the requirements. No real account password has been changed.'
      button = 'Back to Settings'
      footnote = 'Demo only — your current login password remains unchanged.'
      content = (
        <Summary title="ACCOUNT SECURITY">
          <div className="bm-popup-security">
            <span aria-hidden="true" className="bm-popup-lock">
              <img
                src="/figma/branch/popups/account-lock.svg"
                alt=""
                onError={(e) => {
                  e.currentTarget.style.display = 'none'
                  e.currentTarget.nextElementSibling?.removeAttribute('hidden')
                }}
              />
              <span hidden>🔒</span>
            </span>
            <p>
              Keep passwords private. Real password updates require secure backend verification and
              storage.
            </p>
          </div>
        </Summary>
      )
      break
    }
    case 'profile': {
      badge = 'PROFILE SAVED'
      title = 'Profile changes saved!'
      description = 'Your updates were saved in this browser for the demo.'
      button = 'Back to Profile'
      footnote = 'Demo only — profile changes were not submitted to the server.'
      content = (
        <Summary title="UPDATED PROFILE">
          <Detail label="Display name" value={popup.name} />
        </Summary>
      )
      break
    }
    case 'report': {
      badge = 'REPORT DOWNLOADED'
      title = 'Your report is ready!'
      description = 'A sample report was generated and downloaded to your device.'
      button = 'Back to Reports'
      footnote = 'The downloaded report contains illustrative data only.'
      content = (
        <Summary title="REPORT SUMMARY">
          <Detail label="File" value={popup.filename} />
          <Detail label="Branch" value="Moratuwa Branch" />
        </Summary>
      )
      break
    }
    case 'warning': {
      badge = 'ACTION NEEDED'
      title = popup.title
      description = popup.description
      button = 'Back'
      footnote = 'Review the fields and try again.'
      content = (
        <Summary title="CHECK DETAILS">
          <div className="bm-popup-warning-text">
            The information entered could not be validated.
          </div>
        </Summary>
      )
      break
    }
  }

  return (
    <div
      className="bm-popup-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <section
        className={`bm-popup-card ${isWarning ? 'bm-popup-card--warning' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button
          ref={closeRef}
          className="bm-popup-close"
          type="button"
          onClick={close}
          aria-label="Close dialog"
        >
          ×
        </button>
        <div className="bm-popup-halo" aria-hidden="true">
          {isWarning ? (
            <span className="bm-popup-warning-mark">!</span>
          ) : (
            <img
              src="/figma/branch/popups/success-check.svg"
              onError={(e) => {
                e.currentTarget.style.display = 'none'
                e.currentTarget.nextElementSibling?.removeAttribute('hidden')
              }}
              alt=""
            />
          )}
          {!isWarning && (
            <span hidden className="bm-popup-check-fallback">
              ✓
            </span>
          )}
        </div>
        <span className="bm-popup-badge">{badge}</span>
        <h2>{title}</h2>
        <p className="bm-popup-description">{description}</p>
        {content}
        <button className="bm-popup-action" type="button" onClick={close}>
          ← &nbsp; {button}
        </button>
        <p className="bm-popup-footnote">{footnote}</p>
      </section>
    </div>
  )
}
