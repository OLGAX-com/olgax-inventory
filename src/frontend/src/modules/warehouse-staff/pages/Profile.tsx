import { ProfilePage as SharedProfilePage } from '../../shared'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseStaffProfile } from '../data/warehouseStaffStore'

const personalFields = [
  ['firstName', 'First name', 'text', true], ['middleName', 'Middle name', 'text', false], ['lastName', 'Last name', 'text', true],
  ['displayName', 'Display name', 'text', false], ['birth', 'Date of birth', 'date', false], ['nic', 'NIC / National ID', 'text', false],
  ['gender', 'Gender', 'text', false], ['homeTown', 'Home town', 'text', false], ['age', 'Age', 'text', false],
] as const
const contactFields = [
  ['email', 'Email address', 'email', true], ['mobile', 'Mobile number', 'tel', false], ['address', 'Address line 1', 'text', false],
  ['city', 'City', 'text', false], ['province', 'Province', 'text', false],
] as const

export function Profile() {
  const { profile, updateProfile, isRealMode, username } = useWarehouseStaff()
  const mapFields = (fields: readonly (readonly [keyof WarehouseStaffProfile, string, 'text' | 'email' | 'tel' | 'date', boolean])[]) =>
    fields.map(([key, label, type, required]) => ({ key, label: `${label}${required ? ' *' : ''}`, value: profile[key], type, required }))
  return <SharedProfilePage adapter={{
    state: 'ready',
    account: {
      name: profile.displayName,
      username: isRealMode ? username : undefined,
      role: 'Warehouse Staff',
      status: isRealMode ? 'Active' : 'Demo',
      avatar: profile.photo,
    },
    avatarEditable: true,
    sections: [
      { id: 'personal', title: 'Personal information', fields: mapFields(personalFields) },
      { id: 'contact', title: 'Contact & address', fields: mapFields(contactFields) },
      { id: 'employment', title: 'Employment & warehouse details', fields: [
        { key: 'jobRole', label: 'Job role', value: 'Warehouse Staff', readOnly: true },
        { key: 'facility', label: 'Warehouse', value: profile.facility, readOnly: true },
        { key: 'joinedDate', label: 'Joined date', value: profile.joinedDate, readOnly: true },
        { key: 'shift', label: 'Shift', value: profile.shift, readOnly: true },
        { key: 'employeeId', label: 'Employee ID', value: profile.employeeId, readOnly: true },
        { key: 'zones', label: 'Assigned zones', value: profile.assignedZones, readOnly: true },
        { key: 'status', label: 'Account status', value: isRealMode ? 'Active' : 'Demo active', readOnly: true },
      ] },
    ],
    onSave: async values => {
      const next = { ...profile, photo: values.avatar ?? '' }
      for (const field of [...mapFields(personalFields), ...mapFields(contactFields)]) next[field.key as keyof WarehouseStaffProfile] = values[field.key] ?? ''
      if (!next.firstName.trim() || !next.lastName.trim() || !next.email.includes('@')) throw new Error('First name, last name and valid email are required.')
      if (!next.displayName.trim()) next.displayName = `${next.firstName.trim()} ${next.lastName.trim()}`
      await updateProfile(next)
    },
  }} description="Manage your personal information, contact details and warehouse staff identity."/>
}
