import { ProfilePage as SharedProfilePage, ReadOnlyDetailsGrid } from '../../shared'
import { useWarehouseStaff } from '../data/warehouseStaffStore'
import type { WarehouseStaffProfile } from '../types/warehouseStaffTypes'

const personalFields = [
  ['firstName', 'First name', 'text', true],
  ['middleName', 'Middle name', 'text', false],
  ['lastName', 'Last name', 'text', true],
  ['displayName', 'Display name', 'text', false],
  ['birth', 'Date of birth', 'date', false],
  ['nic', 'NIC / National ID', 'text', false],
  ['gender', 'Gender', 'text', false],
  ['homeTown', 'Home town', 'text', false],
  ['age', 'Age', 'text', false],
] as const
const contactFields = [
  ['email', 'Email address', 'email', true],
  ['mobile', 'Mobile number', 'tel', false],
  ['address', 'Address line 1', 'text', false],
  ['city', 'City', 'text', false],
  ['province', 'Province', 'text', false],
] as const

export function Profile() {
  const { profile, updateProfile, isRealMode, username, accountActive } = useWarehouseStaff()
  const status = isRealMode
    ? accountActive === undefined
      ? ''
      : accountActive
        ? 'Active'
        : 'Inactive'
    : 'Demo'
  const employment = [
    { label: 'Job role', value: 'Warehouse Staff' },
    { label: 'Warehouse', value: profile.facility },
    { label: 'Joined date', value: profile.joinedDate },
    { label: 'Shift', value: profile.shift },
    { label: 'Employee ID', value: profile.employeeId },
    { label: 'Assigned zones', value: profile.assignedZones },
    { label: 'Account status', value: status },
  ].filter((item) => item.value)
  const mapFields = (
    fields: readonly (readonly [
      keyof WarehouseStaffProfile,
      string,
      'text' | 'email' | 'tel' | 'date',
      boolean,
    ])[],
  ) =>
    fields.map(([key, label, type, mandatory]) => {
      const required = isRealMode ? key === 'displayName' : mandatory
      return {
        key,
        label: label + (required ? ' *' : ''),
        value: profile[key],
        type,
        required,
        readOnly: isRealMode && key === 'email',
      }
    })
  return (
    <SharedProfilePage
      adapter={{
        state: 'ready',
        account: {
          name: profile.displayName,
          username: isRealMode ? username : undefined,
          role: 'Warehouse Staff',
          status,
          avatar: profile.photo,
        },
        avatarEditable: true,
        sections: [
          { id: 'personal', title: 'Personal information', fields: mapFields(personalFields) },
          { id: 'contact', title: 'Contact & address', fields: mapFields(contactFields) },
        ],
        extension: (
          <section className="sp-settings-section">
            <h2>Employment &amp; warehouse details</h2>
            <ReadOnlyDetailsGrid fields={employment} columns={3} />
          </section>
        ),
        onSave: async (values) => {
          const next = { ...profile, photo: values.avatar ?? '' }
          for (const field of [...mapFields(personalFields), ...mapFields(contactFields)]) {
            if (!field.readOnly) next[field.key] = values[field.key] ?? ''
          }
          if (isRealMode && !next.displayName.trim()) throw new Error('Enter a display name.')
          if (
            !isRealMode &&
            (!next.firstName.trim() || !next.lastName.trim() || !next.email.includes('@'))
          )
            throw new Error('First name, last name and valid email are required.')
          if (!next.displayName.trim())
            next.displayName = `${next.firstName.trim()} ${next.lastName.trim()}`
          await updateProfile(next)
        },
      }}
      description="Manage your personal information, contact details and warehouse staff identity."
    />
  )
}
