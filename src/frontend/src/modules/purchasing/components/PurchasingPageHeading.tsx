import type { Session } from '../../../services/auth'
import type { PurchasingRoute, ScreenId } from '../types/domain'
import { menuLabel, screenHeading } from '../utils/screenRules'

const subtitles: Record<Session['mode'], Partial<Record<ScreenId, string>>> = {
  real: {
    P01: 'Monitor draft, outstanding, and received purchase orders',
    P08: 'Review saved drafts, suppliers and quotation revisions.',
    P11: 'Follow supplier shipments, invoices and warehouse receipts.',
  },
  demo: {
    P01: 'Monitor draft, outstanding, and received purchase orders',
    P08: 'Review historical orders and supplier reliability.',
    P11: 'Monitor supplier dispatches, delivery progress, warehouse receipts and invoices.',
  },
}

export function PurchasingPageHeading({
  screen,
  mode,
  navigate,
}: {
  screen: ScreenId
  mode: Session['mode']
  navigate: (route: PurchasingRoute) => void
}) {
  const subtitle = subtitles[mode][screen]
  const subtitleText = subtitle && <p className="p01-subtitle">{subtitle}</p>
  return (
    <>
      <p className="p01-eyebrow">PURCHASING / {menuLabel(screen)}</p>
      <h1 tabIndex={-1}>{screenHeading(screen, mode)}</h1>
      {screen === 'P08' ? (
        <div className="p-history-heading">
          {subtitleText}
          <button type="button" onClick={() => navigate({ screen: 'P11' })}>
            Track deliveries →
          </button>
        </div>
      ) : (
        subtitleText
      )}
    </>
  )
}
