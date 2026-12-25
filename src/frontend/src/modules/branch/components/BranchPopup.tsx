import { keepFocusInside } from '../../../utils/focus'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode, SyntheticEvent } from 'react'
import '../styles/branch-popups.css'
import { POPUP_EVENT } from './branchPopupEvents'
import type { BranchPopup } from './branchPopupTypes'

type PopupText = {
  badge: string
  title: string
  description: string
  back: string
  footnote: string
  summary: ReactNode
}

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

function SummaryLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="bm-popup-detail">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function requestText({ id, items }: Extract<BranchPopup, { kind: 'request' }>): PopupText {
  const units = items.reduce((sum, item) => sum + item.quantity, 0)
  return {
    badge: 'REQUEST SAVED',
    title: 'Request saved successfully!',
    description: 'Your stock request has been added to the local demo history.',
    back: 'Back to Requests',
    footnote: `Track ${id} under Sent requests · No warehouse request was transmitted.`,
    summary: (
      <Summary
        title="REQUEST SUMMARY"
        badge="Pending review"
        footer={`To: Warehouse   •   ${items.length} items   •   ${units} units total`}
      >
        {items.map((item) => (
          <SummaryLine key={item.sku} label={item.name} value={`${item.quantity} units`} />
        ))}
      </Summary>
    ),
  }
}

const offerText = (recipient: string): PopupText => ({
  badge: 'OFFER MESSAGE PREPARED',
  title: 'Staff message prepared!',
  description: 'Your priority-sale instructions were added to the local staff message history.',
  back: 'Back to Exceptions',
  footnote: 'Demo only — no message was delivered; an offer still requires approval.',
  summary: (
    <Summary
      title="MESSAGE SUMMARY"
      badge="Saved locally"
      footer="Priority sale • Unexpired batch only"
    >
      <SummaryLine label="Fresh milk • M-2710" value="24 units • Near expiry" />
      <SummaryLine label="Recipients" value={recipient} />
    </Summary>
  ),
})

const removalText = (recipient: string): PopupText => ({
  badge: 'REMOVAL NOTICE PREPARED',
  title: 'Staff message prepared!',
  description:
    'Your stop-sale and removal instructions were added to the local staff message history.',
  back: 'Back to Exceptions',
  footnote: 'Demo only — no message was delivered; staff must still request removal.',
  summary: (
    <Summary
      title="MESSAGE SUMMARY"
      badge="Saved locally"
      footer="Stop sale • Isolate items • Request removal"
    >
      <SummaryLine label="Fresh cream • C-1910" value="8 units • Expired" />
      <SummaryLine label="Recipients" value={recipient} />
    </Summary>
  ),
})

const profileText = (name: string): PopupText => ({
  badge: 'PROFILE SAVED',
  title: 'Profile changes saved!',
  description: 'Your updates were saved in this browser for the demo.',
  back: 'Back to Profile',
  footnote: 'Demo only — profile changes were not submitted to the server.',
  summary: (
    <Summary title="UPDATED PROFILE">
      <SummaryLine label="Display name" value={name} />
    </Summary>
  ),
})

const reportText = (filename: string): PopupText => ({
  badge: 'REPORT DOWNLOADED',
  title: 'Your report is ready!',
  description: 'A sample report was generated and downloaded to your device.',
  back: 'Back to Reports',
  footnote: 'The downloaded report contains illustrative data only.',
  summary: (
    <Summary title="REPORT SUMMARY">
      <SummaryLine label="File" value={filename} />
      <SummaryLine label="Branch" value="Moratuwa Branch" />
    </Summary>
  ),
})

function popupText(popup: BranchPopup): PopupText {
  switch (popup.kind) {
    case 'request':
      return requestText(popup)
    case 'staff-offer':
      return offerText(popup.recipient)
    case 'staff-removal':
      return removalText(popup.recipient)
    case 'profile':
      return profileText(popup.name)
    case 'report':
      return reportText(popup.filename)
  }
}

function showTextInstead(event: SyntheticEvent<HTMLImageElement>) {
  event.currentTarget.style.display = 'none'
  event.currentTarget.nextElementSibling?.removeAttribute('hidden')
}

/** Shows the confirmation popups of the Demo pages. A page opens one with showBranchPopup(). */
export function BranchPopupHost() {
  const [popup, setPopup] = useState<BranchPopup | null>(null)
  const card = useRef<HTMLElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const open = (event: Event) => {
      previousFocus.current =
        document.activeElement instanceof HTMLElement ? document.activeElement : null
      setPopup((event as CustomEvent<BranchPopup>).detail)
    }
    window.addEventListener(POPUP_EVENT, open)
    return () => window.removeEventListener(POPUP_EVENT, open)
  }, [])

  useEffect(() => {
    if (!popup) return
    closeButton.current?.focus()
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPopup(null)
      keepFocusInside(event, card.current)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      previousFocus.current?.focus()
    }
  }, [popup])

  if (!popup) return null
  const close = () => setPopup(null)
  const text = popupText(popup)
  return (
    <div
      className="bm-popup-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <section
        ref={card}
        className="bm-popup-card"
        role="dialog"
        aria-modal="true"
        aria-label={text.title}
      >
        <button
          ref={closeButton}
          className="bm-popup-close"
          type="button"
          onClick={close}
          aria-label="Close dialog"
        >
          ×
        </button>
        <div className="bm-popup-halo" aria-hidden="true">
          <img src="/figma/branch/popups/success-check.svg" onError={showTextInstead} alt="" />
          <span hidden className="bm-popup-check-fallback">
            ✓
          </span>
        </div>
        <span className="bm-popup-badge">{text.badge}</span>
        <h2>{text.title}</h2>
        <p className="bm-popup-description">{text.description}</p>
        {text.summary}
        <button className="bm-popup-action" type="button" onClick={close}>
          ← &nbsp; {text.back}
        </button>
        <p className="bm-popup-footnote">{text.footnote}</p>
      </section>
    </div>
  )
}
