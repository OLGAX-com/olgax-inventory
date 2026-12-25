import type { ReactNode } from 'react'
import type { Workspace } from '../real/branchApi'
import type { Profile } from '../types/branchTypes'
import { useBranchDemo } from '../data/branchDemoStore'
import { Panel } from '../components/ui/BranchUI'
import { showBranchPopup } from '../components/branchPopupEvents'
import { ProfilePage as SharedProfilePage } from '../../shared'

export function ProfilePage() {
  const { profile, setProfile } = useBranchDemo()
  return (
    <ProfileView
      profile={profile}
      onSave={(value) => {
        setProfile(value)
        return true
      }}
    />
  )
}
export function ProfileView({
  profile,
  onSave,
  account,
  employmentSection,
  workspace,
}: {
  workspace?: Workspace
  employmentSection?: ReactNode
  profile: Profile
  onSave: (value: Profile) => boolean | Promise<boolean>
  account?: { username: string }
}) {
  const name = [profile.firstName, profile.middleName, profile.lastName].filter(Boolean).join(' ')
  const accountName = profile.displayName || name || 'Branch account'
  const sections = [
    {
      id: 'personal',
      title: 'Personal information',
      fields: [
        ['firstName', 'First name', 'text', true],
        ['middleName', 'Middle name', 'text', false],
        ['lastName', 'Last name', 'text', true],
        ['displayName', 'Display name', 'text', false],
        ['dob', 'Date of birth', 'date', false],
        ['nic', 'NIC / National ID', 'text', false],
        ['gender', 'Gender', 'text', false],
        ['hometown', 'Home town', 'text', false],
        ['age', 'Age', 'text', false],
      ],
    },
    {
      id: 'contact',
      title: 'Contact & address',
      fields: [
        ['email', 'Email address', 'email', true],
        ['phone', 'Mobile number', 'tel', true],
        ['address', 'Address line 1', 'text', false],
        ['city', 'City', 'text', false],
        ['province', 'Province', 'text', false],
      ],
    },
  ] as const
  const employment = account ? (
    employmentSection
  ) : (
    <Panel
      title="Employment & account details"
      subtitle="Current branch details shown for reference. HR-controlled fields may need approval."
    >
      <div className="bp-profile-grid bp-profile-grid--four">
        {[
          ['Job role', 'Branch Manager'],
          ['Branch', 'Moratuwa · BR_001'],
          ['Joined date', '15 March 2021'],
          ['Experience', '5 years, 7 months'],
          ['Employment type', 'Full time'],
          ['Employee ID', 'EMP-001'],
          ['Monthly salary', 'LKR 185,000'],
          ['Account status', 'Active'],
        ].map(([label, value]) => (
          <label key={label}>
            {label}
            <input readOnly value={value} />
          </label>
        ))}
      </div>
    </Panel>
  )
  return (
    <div className="bm-pages">
      <SharedProfilePage
        adapter={{
          state: 'ready',
          account: {
            name: accountName,
            username: account?.username,
            role: account ? 'Branch account' : 'Branch Manager',
            status: 'Active',
            avatar: profile.photo,
          },
          sections: [
            ...sections.map((section) => ({
              ...section,
              fields: section.fields.map(([key, label, type, required]) => ({
                key,
                label,
                value: profile[key as keyof Profile],
                type: type as 'text' | 'email' | 'tel' | 'date',
                required,
              })),
            })),
            ...(account
              ? []
              : [{ id: 'employment', title: 'Employment & account details', fields: [] }]),
          ],
          extension: employment,
          onSave: async (values) => {
            const updated = { ...profile, photo: values.avatar ?? '' }
            for (const section of sections)
              for (const [key] of section.fields) updated[key as keyof Profile] = values[key] ?? ''
            if (
              !updated.firstName.trim() ||
              !updated.lastName.trim() ||
              !updated.email.includes('@') ||
              !updated.phone.trim()
            )
              throw new Error('Fill the required name, email and phone fields.')
            if (!(await onSave(updated))) throw new Error('Profile could not be saved. Try again.')
            if (!account) showBranchPopup({ kind: 'profile', name: updated.displayName })
          },
        }}
      />
      {workspace && <span className="sp-profile-context">{workspace.member.name}</span>}
    </div>
  )
}
