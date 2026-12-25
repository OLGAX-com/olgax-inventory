import { useWarehouse } from '../data/warehouseStore'
import { ProfilePage as SharedProfilePage, ReadOnlyDetailsGrid } from '../../shared'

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
  const employment = [
    { label: 'Job role', value: profile.role },
    {
      label: 'Warehouse',
      value: [profile.facility, profile.facilityCode].filter(Boolean).join(' · '),
    },
    { label: 'Joined date', value: profile.joinedDate },
    { label: 'Shift', value: profile.shiftHours },
    { label: 'Employee ID', value: profile.employeeId },
    { label: 'Account status', value: status },
  ].filter((item) => item.value)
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
        sections: [
          {
            id: 'personal',
            title: 'Personal information',
            fields: [
              {
                key: 'displayName',
                label: 'Display name',
                value: profile.displayName,
                required: true,
              },
            ],
          },
          {
            id: 'contact',
            title: 'Contact & address',
            description: isRealMode
              ? 'Manage email verification in Settings → Email & Security.'
              : undefined,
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
              { key: 'address', label: 'Address line 1', value: profile.address },
            ],
          },
        ],
        extension: (
          <section className="sp-settings-section">
            <h2>Employment &amp; account details</h2>
            <ReadOnlyDetailsGrid fields={employment} columns={3} />
          </section>
        ),
        onSave: async (values) => {
          const displayName = values.displayName?.trim() ?? ''
          const email = values.email?.trim() ?? ''
          if (!displayName || (!isRealMode && !email.includes('@')))
            throw new Error('Enter a display name and valid email address.')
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
      }}
      description={`Manage the warehouse manager profile for ${nameParts.join(' ')}.`}
    />
  )
}
