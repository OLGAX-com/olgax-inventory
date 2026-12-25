import { useState } from 'react'
import type { Theme } from '../types/types'
import { ageFromBirth, validateAccount, type DemoAccount } from './model'
import { ProfilePage, SettingsPage } from '../../shared'

export function AccountPages({
  page,
  account,
  theme,
  onThemeChange,
  onSave,
  onCancel,
  onDirty,
}: {
  page: 'profile' | 'settings'
  account: DemoAccount
  theme: Theme
  onThemeChange: (theme: Theme) => void
  onSave: (account: DemoAccount) => void
  onCancel: () => void
  onDirty: (dirty: boolean) => void
}) {
  const [draft, setDraft] = useState(account)
  const change = (key: keyof DemoAccount, value: string) => {
    setDraft((current) => ({ ...current, [key]: value }))
    onDirty(true)
  }
  const save = (next: DemoAccount) => {
    const candidate = {
      ...draft,
      ...next,
      displayName: next.displayName.trim() || `${next.firstName.trim()} ${next.lastName.trim()}`,
      theme,
    }
    const invalid = validateAccount(candidate, page)
    if (Object.keys(invalid).length)
      throw new Error(Object.values(invalid).filter(Boolean).join(' '))
    onSave(candidate)
    onDirty(false)
  }

  if (page === 'profile')
    return (
      <ProfilePage
        adapter={{
          state: 'ready',
          account: {
            name: draft.displayName,
            username: draft.username,
            role: 'Purchasing Manager',
            status: 'Demo',
            avatar: draft.photo,
          },
          sections: [
            {
              id: 'personal',
              title: 'Personal information',
              fields: [
                { key: 'firstName', label: 'First name *', value: draft.firstName, required: true },
                { key: 'middleName', label: 'Middle name', value: draft.middleName },
                { key: 'lastName', label: 'Last name *', value: draft.lastName, required: true },
                { key: 'displayName', label: 'Display name', value: draft.displayName },
                {
                  key: 'dateOfBirth',
                  label: 'Date of birth',
                  value: draft.dateOfBirth,
                  type: 'date',
                },
                { key: 'nationalId', label: 'NIC / National ID', value: draft.nationalId },
                {
                  key: 'gender',
                  label: 'Gender',
                  value: draft.gender,
                  options: ['', 'Female', 'Male', 'Non-binary', 'Prefer not to say'],
                },
                { key: 'homeTown', label: 'Home town', value: draft.homeTown },
                {
                  key: 'age',
                  label: 'Age',
                  value: ageFromBirth(draft.dateOfBirth) || '—',
                  readOnly: true,
                },
              ],
            },
            {
              id: 'contact',
              title: 'Contact & address',
              fields: [
                {
                  key: 'email',
                  label: 'Email address *',
                  value: draft.email,
                  type: 'email',
                  required: true,
                },
                {
                  key: 'mobile',
                  label: 'Mobile number *',
                  value: draft.mobile,
                  type: 'tel',
                  required: true,
                },
                { key: 'address', label: 'Address line 1', value: draft.address },
                { key: 'city', label: 'City', value: draft.city },
                {
                  key: 'province',
                  label: 'Province',
                  value: draft.province,
                  options: [
                    '',
                    'Central',
                    'Eastern',
                    'North Central',
                    'Northern',
                    'North Western',
                    'Sabaragamuwa',
                    'Southern',
                    'Uva',
                    'Western',
                  ],
                },
              ],
            },
            {
              id: 'employment',
              title: 'Employment & purchasing access',
              fields: [
                { key: 'jobRole', label: 'Job role', value: 'Purchasing Manager', readOnly: true },
                {
                  key: 'workplace',
                  label: 'Assigned workplace',
                  value: 'Colombo Purchasing Center',
                  readOnly: true,
                },
                {
                  key: 'joinedDate',
                  label: 'Joined date',
                  value: 'Managed by administrator',
                  readOnly: true,
                },
                { key: 'department', label: 'Department', value: 'Purchasing', readOnly: true },
                {
                  key: 'employmentType',
                  label: 'Employment type',
                  value: 'Internal employee',
                  readOnly: true,
                },
                {
                  key: 'employeeId',
                  label: 'Employee ID',
                  value: 'Managed by administrator',
                  readOnly: true,
                },
                {
                  key: 'approval',
                  label: 'Approval authority',
                  value: 'Assigned permissions only',
                  readOnly: true,
                },
                { key: 'status', label: 'Account status', value: 'Demo active', readOnly: true },
              ],
            },
          ],
          onChange: (values) => {
            for (const key of [
              'firstName',
              'middleName',
              'lastName',
              'displayName',
              'dateOfBirth',
              'nationalId',
              'gender',
              'homeTown',
              'email',
              'mobile',
              'address',
              'city',
              'province',
            ] as const)
              if (values[key] !== undefined) change(key, values[key])
          },
          onAvatarChange: (avatar) => change('photo', avatar),
          onSave: (values) => {
            const next = { ...draft }
            for (const key of [
              'firstName',
              'middleName',
              'lastName',
              'displayName',
              'dateOfBirth',
              'nationalId',
              'gender',
              'homeTown',
              'email',
              'mobile',
              'address',
              'city',
              'province',
            ] as const)
              if (values[key] !== undefined) next[key] = values[key]
            save({ ...next, photo: values.avatar ?? draft.photo })
          },
          onCancel,
        }}
        description="Manage your purchasing profile and assigned access details."
      />
    )

  const accountFields = [
    { key: 'displayName', label: 'Full name', value: draft.displayName, required: true },
    { key: 'username', label: 'Username', value: draft.username, required: true },
    {
      key: 'email',
      label: 'Email address',
      value: draft.email,
      type: 'email' as const,
      required: true,
    },
    { key: 'role', label: 'Account role', value: 'Purchasing Manager', readOnly: true },
  ]
  const adapter = {
    account: accountFields,
    theme: {
      value: theme,
      options: ['light', 'dark'],
      supported: true,
      onChange: (value: string) => {
        onThemeChange(value as Theme)
        change('theme', value as Theme)
      },
    },
    notifications: {
      items: [
        {
          key: 'purchasing-notifications',
          label: 'Purchasing notifications',
          description: 'Notification preferences are not configured in this Demo account.',
          supported: false,
        },
      ],
    },
    password: {
      supported: false,
      unavailableMessage: 'This Demo preview does not verify or change real login credentials.',
    },
    onChangeAccount: (values: Record<string, string>) => {
      if (values.displayName !== undefined) change('displayName', values.displayName)
      if (values.email !== undefined) change('email', values.email)
      if (values.username !== undefined) change('username', values.username)
    },
    onSaveAccount: (values: Record<string, string>) =>
      save({
        ...draft,
        displayName: values.displayName ?? draft.displayName,
        email: values.email ?? draft.email,
        username: values.username ?? draft.username,
      }),
    onCancel,
  }
  return (
    <SettingsPage
      adapter={adapter}
      description="Profile, contact information and appearance for this purchasing Demo account."
    />
  )
}
