import { useMemo } from 'react'
import type { RealSession } from '../../services/auth'
import { createRealPurchasingService } from './services/realPurchasingService'
import { PurchasingModule } from './PurchasingModule'
import { usePersistedTheme } from '../shared'
import type { Theme } from './types/types'

/** Starts the Purchasing screens with the real API service, using the token of the signed-in user. */
export function RealPurchasingModule({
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
  const saved = usePersistedTheme(
    'aurevix:purchasing:appearance:real:' + encodeURIComponent(session.user.id),
    theme,
    onThemeChange,
  )
  const service = useMemo(
    () => createRealPurchasingService(session.accessToken),
    [session.accessToken],
  )
  return (
    <PurchasingModule
      session={session}
      theme={saved.theme}
      onThemeChange={saved.changeTheme}
      onLogout={onLogout}
      onExpired={onExpired}
      onPasswordChanged={onPasswordChanged}
      service={service}
    />
  )
}
