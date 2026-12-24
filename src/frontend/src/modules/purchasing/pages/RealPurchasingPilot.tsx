import { useMemo } from 'react'
import { usePersistedTheme } from '../../shared/settings/usePersistedTheme'
import type { RealSession } from '../../../services/auth'
import { createRealPurchasingService } from '../services/realPurchasingService'
import { PurchasingModule } from '../PurchasingModule'
import type { Theme } from '../types/types'

export function RealPurchasingPilot({ session, theme, onThemeChange, onLogout, onExpired, onPasswordChanged }: {
  session: RealSession
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onLogout: () => void
  onExpired: () => void
  onPasswordChanged: () => void
}) {
  const service = useMemo(() => createRealPurchasingService(session.accessToken), [session.accessToken])
  // PurchasingPreferences has no theme column. Keep this device preference scoped to the account.
  const saved = usePersistedTheme(`aurevix:purchasing:appearance:real:${encodeURIComponent(session.user.id)}`, theme, onThemeChange)
  return <PurchasingModule session={session} theme={saved.theme} onThemeChange={saved.changeTheme}
    onLogout={onLogout} onExpired={onExpired} onPasswordChanged={onPasswordChanged} service={service} pilotOnly />
}
