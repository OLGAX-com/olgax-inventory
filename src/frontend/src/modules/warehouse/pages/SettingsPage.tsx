import { SettingsPage as SharedSettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'
import { passwordRules, passwordStrength } from '../../../shared/auth/passwordPolicy'
import { useWarehouse } from '../data/warehouseStore'

export function SettingsPage({
  theme,
  onThemeChange,
}: {
  theme: 'light' | 'dark'
  onThemeChange: (theme: 'light' | 'dark') => void
}) {
  const {
    profile,
    updateProfile,
    isRealMode,
    username,
    notificationsEnabled,
    updatePreferences,
    changePassword,
  } = useWarehouse()

  const adapter: SharedSettingsAdapter = {
    accountDescription: isRealMode
      ? 'Use Email & Security to verify your registered address or register your first email.'
      : undefined,
    account: [
      { key: 'name', label: 'Full name', value: profile.displayName, required: true },
      {
        key: 'username',
        label: 'Username',
        value: isRealMode ? username : 'sahiru.sheyan',
        readOnly: true,
      },
      {
        key: 'email',
        label: 'Email address',
        value: profile.email,
        type: 'email',
        required: !isRealMode,
        readOnly: isRealMode,
      },
      { key: 'role', label: 'Account role', value: profile.role, readOnly: true },
    ],
    theme: {
      value: theme,
      options: ['light', 'dark'],
      supported: true,
      onChange: async (value) => {
        const nextTheme = value as 'light' | 'dark'
        if (!isRealMode) return onThemeChange(nextTheme)
        await updatePreferences({ themePreference: nextTheme }).catch(() => {
          /* Provider shows the error. */
        })
      },
    },
    notifications: {
      items: isRealMode
        ? [
            {
              key: 'warehouse-alerts',
              label: 'Warehouse notifications',
              description: 'Receive stock, request, exception, and SOP audit alerts.',
              enabled: notificationsEnabled,
              supported: true,
            },
          ]
        : [
            {
              key: 'warehouse-alerts',
              label: 'Warehouse notifications',
              description: 'Notification preference storage is not implemented.',
              supported: false,
            },
          ],
      onChange: isRealMode
        ? async (_key, enabled) => {
            await updatePreferences({ notificationsEnabled: enabled }).catch(() => {
              /* Provider shows the error. */
            })
          }
        : undefined,
    },
    password: isRealMode
      ? {
          supported: true,
          signsOut: true,
          rules: passwordRules,
          strength: passwordStrength,
          changePassword,
        }
      : {
          supported: false,
          unavailableMessage:
            'This Demo portal has no authenticated password service. No password was changed.',
        },
    onSaveAccount: async (values) => {
      const displayName = values.name?.trim() ?? ''
      const email = values.email?.trim() ?? ''
      if (!displayName || (!isRealMode && !email.includes('@')))
        throw new Error('Enter a valid name and email address.')
      await updateProfile({ ...profile, name: displayName, displayName, email })
    },
  }
  return (
    <SharedSettingsPage
      adapter={adapter}
      description="Manage your warehouse account preferences and appearance."
    />
  )
}
