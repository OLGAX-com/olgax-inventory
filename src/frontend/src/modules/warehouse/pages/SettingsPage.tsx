import { SettingsPage as SharedSettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'
import { useWarehouse } from '../data/warehouseStore'

export function SettingsPage({ theme, onThemeChange }: { theme: 'light' | 'dark'; onThemeChange: (theme: 'light' | 'dark') => void }) {
  const { profile, updateProfile } = useWarehouse()
  const adapter: SharedSettingsAdapter = {
    account: [
      { key: 'name', label: 'Full name', value: profile.displayName, required: true },
      { key: 'username', label: 'Username', value: 'sahiru.sheyan', readOnly: true },
      { key: 'email', label: 'Email address', value: profile.email, type: 'email', required: true },
      { key: 'role', label: 'Account role', value: profile.role, readOnly: true },
    ],
    theme: { value: theme, options: ['light', 'dark'], supported: true, onChange: value => onThemeChange(value as 'light' | 'dark') },
    notifications: { items: [{ key: 'warehouse-alerts', label: 'Warehouse notifications', description: 'Notification preference storage is not implemented.', supported: false }] },
    password: { supported: false, unavailableMessage: 'This Demo portal has no authenticated password service. No password was changed.' },
    onSaveAccount: values => {
      const displayName = values.name?.trim() ?? ''
      const email = values.email?.trim() ?? ''
      if (!displayName || !email.includes('@')) throw new Error('Enter a valid name and email address.')
      updateProfile({ ...profile, displayName, email })
    },
  }
  adapter.account[0].value = profile.displayName
  adapter.account[2].value = profile.email
  return <SharedSettingsPage adapter={adapter} description="Manage your warehouse account preferences and appearance."/>
}