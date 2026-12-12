import { SettingsPage as SharedSettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'
import { useWarehouseStaff } from '../data/warehouseStaffStore'

export function Settings({ theme, onThemeChange }: { theme: 'light' | 'dark'; onThemeChange: (theme: 'light' | 'dark') => void }) {
  const { profile, updateProfile } = useWarehouseStaff()
  const adapter: SharedSettingsAdapter = {
    account: [
      { key: 'name', label: 'Full name', value: profile.displayName, required: true },
      { key: 'username', label: 'Username', value: 'demo.senuri', readOnly: true },
      { key: 'email', label: 'Email address', value: profile.email, type: 'email', required: true },
      { key: 'role', label: 'Account role', value: 'Warehouse Staff', readOnly: true },
    ],
    theme: { value: theme, options: ['light', 'dark'], supported: true, onChange: value => onThemeChange(value as 'light' | 'dark') },
    notifications: { items: [{ key: 'warehouse-staff-alerts', label: 'Warehouse notifications', description: 'Notification preferences are not configured.', supported: false }] },
    password: { supported: false, unavailableMessage: 'Demo mode cannot change login credentials. No password was verified or changed.' },
    onSaveAccount: values => {
      const displayName = values.name?.trim() ?? ''
      const email = values.email?.trim() ?? ''
      if (!displayName || !email.includes('@')) throw new Error('Enter a valid name and email address.')
      updateProfile({ ...profile, displayName, email })
    },
  }
  adapter.account[0].value = profile.displayName
  adapter.account[2].value = profile.email
  return <SharedSettingsPage adapter={adapter} description="Manage your warehouse account preferences, appearance and password security."/>
}