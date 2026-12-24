import { EmailVerificationPanel } from './EmailVerificationPanel'
import { EmailVerificationContext } from './emailVerificationContext'
import { useContext, useState } from 'react'
import { AccountInformation } from './AccountInformation'
import { AppearanceSettings } from './AppearanceSettings'
import { ChangePassword } from './ChangePassword'
import type { SharedSettingsAdapter } from './types'

export function SettingsPage({ adapter, title = 'Settings', description = 'Manage your account information, appearance and password security.' }: {
  adapter: SharedSettingsAdapter
  title?: string
  description?: string
}) {
  const emailVerification = useContext(EmailVerificationContext)
  const [notificationError, setNotificationError] = useState(false)
  const { notifications, preferences } = adapter
  async function notify(key: string, enabled: boolean) {
    setNotificationError(false)
    try { await notifications?.onChange?.(key, enabled) }
    catch { setNotificationError(true) }
  }

  return <section className="sp-settings-page" data-settings-theme={adapter.theme?.value}>
    <header className="sp-page-heading"><div><h1>{title}</h1><p>{description}</p></div></header>
    {adapter.state === 'loading' && <p className="sp-page-state" role="status">Loading settings…</p>}
    {adapter.state === 'error' && <div className="sp-page-state sp-page-error" role="alert">{adapter.message ?? 'Settings are unavailable.'}{adapter.onRetry && <button type="button" onClick={adapter.onRetry}>Retry</button>}</div>}
    {adapter.state === 'unavailable' && <p className="sp-page-state" role="status">{adapter.message ?? 'Settings are unavailable for this account.'}</p>}
    {adapter.state !== 'loading' && adapter.state !== 'error' && adapter.state !== 'unavailable' && <>
      {(adapter.account.length > 0 || adapter.accountState) && <AccountInformation adapter={adapter} />}
      {adapter.theme && <AppearanceSettings theme={adapter.theme} />}
      {emailVerification && <EmailVerificationPanel key={emailVerification.accountId}
        adapter={emailVerification} registeredEmail={adapter.registeredEmail} />}
      {adapter.password && <ChangePassword adapter={adapter.password}/>}
      {adapter.extension}
      {(notifications || preferences) && <details className="sp-settings-preferences">
        <summary>Workspace preferences</summary>
        {notifications && <div className="sp-notification-settings av-settings-notifications">
          {notifications.items.map(item => <label key={item.key} className={!item.supported ? 'is-unavailable' : ''}>
            <span><strong>{item.label}</strong>{item.description && <small>{item.description}</small>}</span>
            <input type="checkbox" role="switch" checked={Boolean(item.enabled)}
              disabled={!item.supported || !notifications.onChange}
              onChange={event => void notify(item.key, event.target.checked)} />
            {!item.supported && <small>Unavailable</small>}
          </label>)}
          {notificationError && <p role="alert" className="sp-profile-error">Could not save notification preferences.</p>}
        </div>}
        {preferences}
      </details>}
      {adapter.dirtyMessage && <p className="av-settings-dirty" role="status">{adapter.dirtyMessage}</p>}
    </>}
  </section>
}
