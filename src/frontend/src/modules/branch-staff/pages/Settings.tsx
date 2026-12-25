import { useStaff } from '../data/staffStore'
import { SettingsPage as SharedSettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'

export function Settings({
  username,
  theme,
  onThemeChange,
}: {
  username: string
  theme: 'light' | 'dark'
  onThemeChange: (value: 'light' | 'dark') => void
}) {
  const { profile, setProfile } = useStaff()
  const adapter: SharedSettingsAdapter = {
    account: [
      { key: 'name', label: 'Full name', value: profile.displayName, required: true },
      { key: 'username', label: 'Username', value: username, readOnly: true },
      { key: 'email', label: 'Email address', value: profile.email, type: 'email', required: true },
      { key: 'role', label: 'Account role', value: 'Branch Staff', readOnly: true },
    ],
    theme: {
      value: theme,
      options: ['light', 'dark'],
      supported: true,
      onChange: (value) => onThemeChange(value as 'light' | 'dark'),
    },
    notifications: {
      items: [
        {
          key: 'branch-alerts',
          label: 'Branch notifications',
          description: 'Notification preferences are not configured for this role.',
          supported: false,
        },
      ],
    },
    password: {
      supported: false,
      unavailableMessage:
        'Demo mode cannot change login credentials. No password was verified or changed.',
    },
    onSaveAccount: (values) => {
      const name = values.name?.trim() ?? ''
      const email = values.email?.trim() ?? ''
      if (!name || !email.includes('@')) throw new Error('Enter a valid name and email address.')
      setProfile({ ...profile, displayName: name, email })
    },
  }
  return (
    <SharedSettingsPage
      adapter={adapter}
      description="Manage your account details, appearance and password security."
    />
  )
}
