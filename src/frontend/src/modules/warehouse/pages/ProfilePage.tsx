import { useWarehouse } from '../data/warehouseStore'
import { ProfilePage as SharedProfilePage } from '../../shared'

const SRI_LANKA_PROVINCES = [
  'Western Province',
  'Central Province',
  'Southern Province',
  'North Western Province',
  'Sabaragamuwa Province',
  'Uva Province',
  'North Central Province',
  'Eastern Province',
  'Northern Province',
] as const

export function ProfilePage() {
  const { profile, updateProfile, isRealMode, username } = useWarehouse()
  const nameParts = profile.displayName.trim().split(/\s+/)
  const status = isRealMode
    ? profile.isActive === undefined
      ? ''
      : profile.isActive
      ? 'Active'
      : 'Inactive'
    : 'Demo active'
  const warehouseLabel =
    [profile.facility, profile.facilityCode].filter(Boolean).join(' · ') || 'Central Warehouse · WH_001'
  const isoJoinedDate = /^\d{4}-\d{2}-\d{2}$/.test(profile.joinedDate) ? profile.joinedDate : ''

  return (
    <SharedProfilePage
      adapter={{
        state: 'ready',
        account: {
          name: profile.displayName,
          username: isRealMode ? username : undefined,
          role: profile.role,
          status,
          avatar: profile.photo,
        },
        avatarEditable: true,
        onAvatarChange: async (nextPhoto) => {
          const safeName = profile.displayName.trim() || profile.name.trim() || username || 'Warehouse Manager'
          await updateProfile({
            ...profile,
            name: safeName,
            displayName: safeName,
            photo: nextPhoto,
          })
        },
        sections: [
          {
            id: 'personal',
            title: 'Personal information',
            fields: [
              { key: 'displayName', label: 'Display name', value: profile.displayName, required: true },
              { key: 'age', label: 'Age', value: profile.age ?? '', placeholder: 'e.g. 29' },
            ],
          },
          {
            id: 'contact',
            title: 'Contact & address',
            description: isRealMode ? 'Manage email verification in Settings → Email & Security.' : undefined,
            fields: [
              {
                key: 'email',
                label: 'Email address',
                value: profile.email,
                type: 'email',
                required: !isRealMode,
                readOnly: isRealMode,
              },
              { key: 'phone', label: 'Mobile number', value: profile.phone, type: 'tel' },
              { key: 'address', label: 'Address line', value: profile.address },
              { key: 'city', label: 'City', value: profile.city ?? '', placeholder: 'e.g. Colombo' },
              {
                key: 'province',
                label: 'Province',
                value: profile.province ?? '',
                suggestions: SRI_LANKA_PROVINCES,
                placeholder: 'Select or type province',
              },
            ],
          },
          {
            id: 'employment',
            title: 'Employment & account details',
            description: 'Employee ID is automatically assigned and locked per warehouse account.',
            fields: [
              { key: 'jobRole', label: 'Job role', value: profile.role, readOnly: true },
              { key: 'warehouse', label: 'Warehouse', value: warehouseLabel, readOnly: true },
              { key: 'joinedDate', label: 'Joined date', value: isoJoinedDate, type: 'date' },
              {
                key: 'employeeId',
                label: 'Employee ID',
                value: profile.employeeId || 'WHM-001',
                readOnly: true,
              },
              ...(profile.shiftHours
                ? [{ key: 'shiftHours', label: 'Shift', value: profile.shiftHours, readOnly: true }]
                : []),
              ...(status ? [{ key: 'accountStatus', label: 'Account status', value: status, readOnly: true }] : []),
            ],
          },
        ],
        onSave: async (values) => {
          const displayName = values.displayName?.trim() ?? ''
          const email = values.email?.trim() ?? ''
          if (!displayName || (!isRealMode && !email.includes('@'))) {
            throw new Error('Enter a display name and valid email address.')
          }
          const ageRaw = values.age?.trim() ?? ''
          if (ageRaw && (!/^\d+$/.test(ageRaw) || Number(ageRaw) < 16 || Number(ageRaw) > 100)) {
            throw new Error('Enter a valid age between 16 and 100.')
          }
          await updateProfile({
            ...profile,
            name: displayName,
            displayName,
            email,
            phone: values.phone ?? '',
            address: values.address ?? '',
            city: values.city ?? '',
            province: values.province ?? '',
            age: ageRaw,
            joinedDate: values.joinedDate ?? '',
            photo: values.avatar ?? '',
          })
        },
      }}
      description={`Manage the warehouse manager profile for ${nameParts.join(' ')}.`}
    />
  )
}
