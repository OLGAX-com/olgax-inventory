import { useStaff } from '../data/staffStore'
import type { StaffProfile } from '../types/staffTypes'
import { ProfilePage as SharedProfilePage } from '../../shared'
import type { SharedProfileField, SharedProfileSection } from '../../shared'

const fieldGroups = [
  {
    id: 'personal',
    title: 'Personal information',
    fields: [
      ['firstName', 'First name', 'text', true],
      ['middleName', 'Middle name', 'text', false],
      ['lastName', 'Last name', 'text', true],
      ['displayName', 'Display name', 'text', false],
      ['birth', 'Date of birth', 'date', false],
      ['nic', 'NIC / National ID', 'text', false],
      ['gender', 'Gender', 'text', false],
      ['homeTown', 'Home town', 'text', false],
      ['age', 'Age', 'text', false],
    ],
  },
  {
    id: 'contact',
    title: 'Contact & address',
    fields: [
      ['email', 'Email address', 'email', true],
      ['mobile', 'Mobile number', 'tel', false],
      ['address', 'Address line 1', 'text', false],
      ['city', 'City', 'text', false],
      ['province', 'Province', 'text', false],
    ],
  },
] as const

export function Profile({ username }: { username: string }) {
  const { profile, setProfile } = useStaff()
  return (
    <StaffProfileView
      profile={profile}
      demoUsername={username}
      onSave={(value) => {
        setProfile(value)
        return true
      }}
    />
  )
}

export function StaffProfileView({
  profile,
  onSave,
  account,
  demoUsername,
}: {
  profile: StaffProfile
  onSave: (profile: StaffProfile) => Promise<boolean> | boolean
  account?: { branch: string; username: string }
  demoUsername?: string
}) {
  const sections: SharedProfileSection[] = fieldGroups.map(({ id, title, fields }) => ({
    id,
    title,
    fields: fields.map(([key, label, type, required]) => ({
      key,
      label,
      type,
      required,
      value: profile[key],
    })),
  }))
  const employment: SharedProfileField[] = [
    { key: 'jobRole', label: 'Job role', value: 'Branch Staff', readOnly: true },
    {
      key: 'branch',
      label: 'Branch',
      value: account?.branch ?? 'Moratuwa · BR_001',
      readOnly: true,
    },
    // Only the existing Demo store provides fictional HR information. Real Staff
    // must not call the manager-only employment API or display manager data.
    ...(!account
      ? [
          { key: 'joined', label: 'Joined date', value: '15 March 2021', readOnly: true },
          { key: 'experience', label: 'Experience', value: '5 years, 7 months', readOnly: true },
          { key: 'type', label: 'Employment type', value: 'Full time', readOnly: true },
          { key: 'employeeId', label: 'Employee ID', value: 'EMP-014', readOnly: true },
          { key: 'salary', label: 'Monthly salary', value: 'LKR 75,000', readOnly: true },
        ]
      : []),
    { key: 'status', label: 'Account status', value: 'Active', readOnly: true },
  ]
  return (
    <SharedProfilePage
      adapter={{
        state: 'ready',
        account: {
          name: profile.displayName || `${profile.firstName} ${profile.lastName}`.trim(),
          username: account?.username ?? demoUsername,
          role: 'Branch Staff',
          status: 'Active',
          avatar: profile.photo,
        },
        sections: [
          ...sections,
          {
            id: 'employment',
            title: 'Employment & Account Details',
            description: account
              ? 'Current branch assignment is shown for reference. HR-controlled details are not available for this account.'
              : 'Fictional Demo employment details shown for reference.',
            fields: employment,
          },
        ],
        onSave: async (values) => {
          const updated = { ...profile, photo: values.avatar ?? '' }
          for (const group of fieldGroups)
            for (const [key] of group.fields) updated[key] = values[key] ?? ''
          if (!updated.firstName.trim() || !updated.lastName.trim() || !updated.email.includes('@'))
            throw new Error('First name, last name and valid email are required.')
          if (!(await onSave(updated))) throw new Error('Profile could not be saved. Try again.')
        },
      }}
    />
  )
}
