import { useState } from 'react'
import { useBranchDemo } from '../data/branchDemoStore'
import { SettingsPage as SharedSettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'
import { showBranchPopup } from '../components/branchPopupEvents'

type Theme = 'light' | 'dark'

export function SettingsPage({
  theme,
  onThemeChange,
}: {
  theme: Theme
  onThemeChange: (theme: Theme) => void
}) {
  const { profile, setProfile } = useBranchDemo()
  const [name, setName] = useState(profile.displayName)
  const [email, setEmail] = useState(profile.email)
  const [username] = useState('sandeepa.dilmina')
  const adapter: SharedSettingsAdapter = {
    account: [
      { key: 'name', label: 'Full name', value: name, required: true },
      { key: 'username', label: 'Username', value: username, readOnly: true },
      { key: 'email', label: 'Email address', value: email, type: 'email', required: true },
      { key: 'role', label: 'Account role', value: 'Branch Manager', readOnly: true },
    ],
    theme: {
      value: theme,
      options: ['light', 'dark'],
      supported: true,
      onChange: (value) => onThemeChange(value as Theme),
    },
    notifications: {
      items: [
        {
          key: 'branch-alerts',
          label: 'Branch alerts',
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
      const nextName = values.name?.trim() ?? ''
      const nextEmail = values.email?.trim() ?? ''
      if (!nextName || !nextEmail.includes('@'))
        throw new Error('Complete the required name and valid email fields.')
      setName(nextName)
      setEmail(nextEmail)
      setProfile((current) => ({ ...current, displayName: nextName, email: nextEmail }))
      showBranchPopup({ kind: 'profile', name: nextName })
    },
  }
  adapter.account[0].value = name
  adapter.account[2].value = email
  return (
    <div className="bm-pages">
      <SharedSettingsPage
        adapter={adapter}
        description="Manage your account details, appearance and password security."
      />
    </div>
  )
}
