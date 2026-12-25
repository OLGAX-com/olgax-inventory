import type { Session } from '../../../services/auth'
import type { PurchasingRoute, ScreenId } from '../types/domain'
import { menuLabel, screenHeading, screenSubtitle } from '../utils/screenRules'

const screensWithDeliveryLink: readonly ScreenId[] = ['P05', 'P08']

export function PurchasingPageHeading({
  screen,
  mode,
  navigate,
}: {
  screen: ScreenId
  mode: Session['mode']
  navigate: (route: PurchasingRoute) => void
}) {
  return (
    <>
      <p className="p01-eyebrow">PURCHASING / {menuLabel(screen)}</p>
      <div className="p-page-heading">
        <div>
          <h1 tabIndex={-1}>{screenHeading(screen, mode)}</h1>
          <p className="p01-subtitle">{screenSubtitle(screen, mode)}</p>
        </div>
        {screensWithDeliveryLink.includes(screen) && (
          <button type="button" onClick={() => navigate({ screen: 'P11' })}>
            Track deliveries →
          </button>
        )}
      </div>
    </>
  )
}
