import { useState } from 'react'
import { ChatPage, ProfilePage, SettingsPage } from '../../shared'
import { sampleContacts, sampleMessages } from '../data/demo/chat'

type SupplierAccount = { name: string; email: string; phone: string; company: string }
export function DemoChat() {
  const [chats, setChats] = useState([{ ...sampleContacts[0], messages: sampleMessages }])
  return (
    <ChatPage
      conversations={chats}
      contacts={sampleContacts}
      service={{
        sendMessage: async (id, text) => {
          setChats((current) =>
            current.map((chat) =>
              chat.id === id
                ? {
                    ...chat,
                    messages: [...chat.messages, { id: Date.now(), from: 'me', text, time: 'Now' }],
                  }
                : chat,
            ),
          )
          return true
        },
        addContact: (contact) =>
          setChats((current) =>
            current.some((chat) => chat.id === contact.id)
              ? current
              : [...current, { ...contact, messages: [] }],
          ),
      }}
    />
  )
}

export function DemoProfile({
  profile,
  onProfileChange,
}: {
  profile: SupplierAccount
  onProfileChange: (value: SupplierAccount) => void
}) {
  return (
    <ProfilePage
      adapter={{
        state: 'ready',
        avatarEditable: false,
        account: { name: profile.name, role: 'Supplier', status: 'Demo' },
        sections: [
          {
            id: 'personal',
            title: 'Personal information',
            fields: [{ key: 'name', label: 'Display name', value: profile.name, required: true }],
          },
          {
            id: 'contact',
            title: 'Contact & business details',
            fields: [
              {
                key: 'email',
                label: 'Email address',
                value: profile.email,
                type: 'email',
                required: true,
              },
              { key: 'phone', label: 'Mobile number', value: profile.phone, type: 'tel' },
              {
                key: 'company',
                label: 'Business / company',
                value: profile.company,
                readOnly: true,
              },
            ],
          },
          {
            id: 'employment',
            title: 'Supplier & account details',
            fields: [
              { key: 'role', label: 'Job role', value: 'Supplier', readOnly: true },
              {
                key: 'location',
                label: 'Assigned location',
                value: 'Not provided',
                readOnly: true,
              },
              { key: 'joined', label: 'Joined date', value: 'Not provided', readOnly: true },
              { key: 'experience', label: 'Experience', value: 'Not applicable', readOnly: true },
              { key: 'type', label: 'Employment type', value: 'Not applicable', readOnly: true },
              { key: 'employeeId', label: 'Employee ID', value: 'Not applicable', readOnly: true },
              { key: 'salary', label: 'Monthly salary', value: 'Not applicable', readOnly: true },
              { key: 'status', label: 'Account status', value: 'Demo active', readOnly: true },
            ],
          },
        ],
        onSave: (values) => {
          const name = values.name?.trim() ?? ''
          const email = values.email?.trim() ?? ''
          if (!name || !email.includes('@'))
            throw new Error('Enter a valid name and email address.')
          onProfileChange({
            ...profile,
            name,
            email,
            phone: values.phone ?? profile.phone,
            company: values.company ?? profile.company,
          })
        },
      }}
      description="Manage your supplier contact and business account details."
    />
  )
}

export function DemoSettings({
  profile,
  onProfileChange,
  theme,
  onThemeChange,
  username,
}: {
  profile: SupplierAccount
  onProfileChange: (value: SupplierAccount) => void
  theme: 'light' | 'dark'
  onThemeChange: (value: 'light' | 'dark') => void
  username: string
}) {
  return (
    <SettingsPage
      adapter={{
        account: [
          { key: 'name', label: 'Full name', value: profile.name, required: true },
          { key: 'username', label: 'Username', value: username, readOnly: true },
          {
            key: 'email',
            label: 'Email address',
            value: profile.email,
            type: 'email',
            required: true,
          },
          { key: 'company', label: 'Business / company', value: profile.company, readOnly: true },
        ],
        theme: {
          value: theme,
          options: ['light', 'dark'],
          supported: true,
          onChange: (value) => onThemeChange(value as 'light' | 'dark'),
        },
        notifications: {
          items: [
            {
              key: 'supplier-notifications',
              label: 'Supplier notifications',
              description: 'Preference persistence is not implemented.',
              supported: false,
            },
          ],
        },
        password: {
          supported: false,
          unavailableMessage:
            'Supplier Demo has no authenticated password service. No credential changes are performed.',
        },
        onSaveAccount: (values) => {
          const name = values.name?.trim() ?? ''
          const email = values.email?.trim() ?? ''
          if (!name || !email.includes('@'))
            throw new Error('Enter a valid name and email address.')
          onProfileChange({ ...profile, name, email })
        },
      }}
      description="Manage supplier account information, appearance and security options."
    />
  )
}
