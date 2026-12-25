import { useMemo } from 'react'
import type { RealSession } from '../../../services/auth'
import { createRealPurchasingService } from '../services/realPurchasingService'
import { PurchasingModule } from '../PurchasingModule'
import type { Theme } from '../types/types'

export function RealPurchasingPilot({
  session,
  theme,
  onThemeChange,
  onLogout,
  onExpired,
  onPasswordChanged,
}: {
  session: RealSession
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  onExpired: () => void
  onPasswordChanged: () => void
}) {
  const service = useMemo(
    () => createRealPurchasingService(session.accessToken),
    [session.accessToken],
  )
  return (
    <PurchasingModule
      session={session}
      theme={theme}
      onThemeChange={onThemeChange}
      onLogout={onLogout}
      onExpired={onExpired}
      onPasswordChanged={onPasswordChanged}
      service={service}
      pilotOnly
    />
  )
}
