import { SettingsPage as SharedSettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'
import { branchManagerPasswordRules, branchManagerPasswordStrength } from '../../branch/real/passwordPolicy'
import { useWarehouseStaff } from '../data/warehouseStaffStore'

export function Settings({ theme, onThemeChange }: { theme: 'light' | 'dark'; onThemeChange: (theme: 'light' | 'dark') => void }) {
  const {
    profile,
    updateProfile,
    isRealMode,
    username,
    notificationsEnabled,
    updatePreferences,
    changePassword,
  } = useWarehouseStaff()

  const adapter: SharedSettingsAdapter = {
    account: [
      { key: 'name', label: 'Full name', value: profile.displayName, required: true },
      { key: 'username', label: 'Username', value: isRealMode ? username : 'demo.senuri', readOnly: true },
      { key: 'email', label: 'Email address', value: profile.email, type: 'email', required: true },
      { key: 'role', label: 'Account role', value: 'Warehouse Staff', readOnly: true },
    ],
    theme: {
      value: theme,
      options: ['light', 'dark'],
      supported: true,
      onChange: async value => {
        const nextTheme = value as 'light' | 'dark'
        onThemeChange(nextTheme)
        if (isRealMode) {
          await updatePreferences({ themePreference: nextTheme })
        }
      },
    },
    notifications: {
      items: isRealMode
        ? [{
            key: 'warehouse-staff-alerts',
            label: 'Warehouse notifications',
            description: 'Receive manager instructions, relocation tasks, and SOP alerts.',
            enabled: notificationsEnabled,
            supported: true,
          }]
        : [{
            key: 'warehouse-staff-alerts',
            label: 'Warehouse notifications',
            description: 'Notification preferences are not configured.',
            supported: false,
          }],
      onChange: isRealMode
        ? async (_key, enabled) => { await updatePreferences({ notificationsEnabled: enabled }) }
        : undefined,
    },
    password: isRealMode
      ? {
          supported: true,
          signsOut: true,
          rules: branchManagerPasswordRules,
          strength: branchManagerPasswordStrength,
          changePassword,
        }
      : {
          supported: false,
          unavailableMessage: 'Demo mode cannot change login credentials. No password was verified or changed.',
        },
    onSaveAccount: async values => {
      const displayName = values.name?.trim() ?? ''
      const email = values.email?.trim() ?? ''
      if (!displayName || !email.includes('@')) throw new Error('Enter a valid name and email address.')
      await updateProfile({ ...profile, displayName, email })
    },
  }
  return <SharedSettingsPage adapter={adapter} description="Manage your warehouse account preferences, appearance and password security."/>
}
