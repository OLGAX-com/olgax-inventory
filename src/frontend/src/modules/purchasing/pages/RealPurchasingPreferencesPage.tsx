import { PreferencesForm } from '../account/PreferencesForm'
import { usePurchasingPreferences } from '../account/usePurchasingPreferences'
import type { PurchasingPreferences, PurchasingWorkspaceService } from '../types/domain'
import type { Theme } from '../types/types'
import { ProfilePage, SettingsPage } from '../../shared'
import { AuthServiceError, type RealSession } from '../../../services/auth'
import { createAccountSecurityService } from '../../../services/passwordRecoveryService'

const realAccountSecurity = createAccountSecurityService('real')

export function RealPurchasingProfilePage({ session }: { session: RealSession }) {
  return (
    <ProfilePage
      description="Your signed-in Purchasing account. Contact Administration to update your details."
      adapter={{
        state: 'ready',
        account: {
          name: session.user.username,
          username: session.user.username,
          role: 'Purchasing Manager',
        },
        sections: [
          {
            id: 'account',
            title: 'Account details',
            fields: [
              {
                key: 'username',
                label: 'Username',
                value: session.user.username,
                readOnly: true,
              },
              { key: 'role', label: 'Role', value: 'Purchasing Manager', readOnly: true },
            ],
          },
        ],
      }}
    />
  )
}

export function RealPurchasingPreferencesPage({
  onDirty,
  theme,
  onThemeChange,
  session,
  service,
  onPreferencesChange,
  onExpired,
  onPasswordChanged,
}: {
  onDirty: (dirty: boolean) => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  session: RealSession
  service: PurchasingWorkspaceService
  onPreferencesChange: (preferences: PurchasingPreferences) => void
  onExpired: () => void
  onPasswordChanged: () => void
}) {
  const preferences = usePurchasingPreferences(service, onPreferencesChange, onDirty)
  return (
    <SettingsPage
      adapter={{
        theme: {
          value: theme,
          options: ['light', 'dark'],
          supported: true,
          onChange: (value) => onThemeChange(value as Theme),
        },
        account: [
          { key: 'username', label: 'Username', value: session.user.username, readOnly: true },
          { key: 'role', label: 'Role', value: 'Purchasing Manager', readOnly: true },
        ],
        accountTitle: 'Your profile',
        accountDescription: 'Signed-in account. Identity changes are managed by Administration.',
        password: {
          supported: true,
          signsOut: true,
          changePassword: async (currentPassword, newPassword) => {
            try {
              await realAccountSecurity.changePassword(session, currentPassword, newPassword)
            } catch (reason) {
              if (reason instanceof AuthServiceError && reason.kind === 'authentication')
                onExpired()
              throw reason
            }
            onPasswordChanged()
          },
        },
        extension: <PreferencesForm preferences={preferences} />,
      }}
      title="Purchasing settings"
      description="Manage preferences for your authenticated Purchasing account."
    />
  )
}
