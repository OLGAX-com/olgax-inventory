import { useWarehouse } from '../data/warehouseStore'
import { ProfilePage as SharedProfilePage } from '../../shared'

export function ProfilePage() {
  const { profile, updateProfile, isRealMode, username } = useWarehouse()
  const nameParts = profile.displayName.trim().split(/\s+/)
  return <SharedProfilePage adapter={{
    state: 'ready',
    account: {
      name: profile.displayName,
      username: isRealMode ? username : undefined,
      role: profile.role,
      status: isRealMode ? 'Active' : 'Demo',
      avatar: profile.photo,
    },
    avatarEditable: true,
    sections: [
      { id: 'personal', title: 'Personal information', fields: [{ key: 'displayName', label: 'Display name', value: profile.displayName, required: true }] },
      { id: 'contact', title: 'Contact & address', fields: [
        { key: 'email', label: 'Email address', value: profile.email, type: 'email', required: true },
        { key: 'phone', label: 'Mobile number', value: profile.phone, type: 'tel' },
        { key: 'address', label: 'Address line 1', value: profile.address },
      ] },
      { id: 'employment', title: 'Employment & account details', fields: [
        { key: 'role', label: 'Job role', value: profile.role, readOnly: true },
        { key: 'facility', label: 'Warehouse', value: `${profile.facility} · ${profile.facilityCode}`, readOnly: true },
        { key: 'joinedDate', label: 'Joined date', value: profile.joinedDate, readOnly: true },
        { key: 'shift', label: 'Shift', value: profile.shiftHours, readOnly: true },
        { key: 'employeeId', label: 'Employee ID', value: profile.employeeId, readOnly: true },
        { key: 'status', label: 'Account status', value: isRealMode ? 'Active' : 'Demo active', readOnly: true },
      ] },
    ],
    onSave: async values => {
      const displayName = values.displayName?.trim() ?? ''
      const email = values.email?.trim() ?? ''
      if (!displayName || !email.includes('@')) throw new Error('Enter a display name and valid email address.')
      await updateProfile({
        ...profile,
        name: displayName,
        displayName,
        email,
        phone: values.phone ?? '',
        address: values.address ?? '',
        photo: values.avatar ?? '',
      })
    },
  }} description={`Manage the warehouse manager profile for ${nameParts.join(' ')}.`}/>
}
