import { SettingsPage as DemoSettings, SharedSettingsPage } from '../../shared'
import type { PersistedTheme } from '../../shared'
import { useWarehouse } from '../data/warehouseStore'

export function SettingsPage({ theme, onThemeChange }: {
  theme: PersistedTheme; onThemeChange: (theme: PersistedTheme) => void
}) {
  const { profile, username, updateProfile, isRealMode, notificationsEnabled, updatePreferences, changePassword } = useWarehouse()

  if (isRealMode) return <SharedSettingsPage
    theme={theme}
    onThemeChange={themePreference => updatePreferences({ themePreference })}
    saveName={async displayName => { await updateProfile({ ...profile, name: displayName, displayName }) }}
    changePassword={changePassword}
    notifications={{
      items: [{ key: 'alerts', label: 'Warehouse notifications', supported: true, enabled: notificationsEnabled }],
      onChange: (_, enabled) => updatePreferences({ notificationsEnabled: enabled }),
    }}
  />

  return <DemoSettings adapter={{
    account: [
      { key: 'name', label: 'Full name', value: profile.displayName, required: true },
      { key: 'username', label: 'Username', value: username, readOnly: true },
      { key: 'email', label: 'Email address', value: profile.email, type: 'email', required: true },
      { key: 'role', label: 'Account role', value: 'Warehouse Manager', readOnly: true },
    ],
    theme: { value: theme, options: ['light', 'dark'], supported: true,
      onChange: value => onThemeChange(value as PersistedTheme) },
    password: { supported: false, unavailableMessage: 'Demo mode cannot change login credentials.' },
    onSaveAccount: async values => {
      const displayName = values.name.trim()
      const email = values.email.trim()
      if (!displayName || !email.includes('@')) throw new Error('Enter a valid name and email address.')
      await updateProfile({ ...profile, name: displayName, displayName, email })
    },
  }} />
}
