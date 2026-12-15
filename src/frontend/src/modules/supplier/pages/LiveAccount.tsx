import { ChatPage, ProfilePage, SettingsPage } from '../../shared'
import type { Portal } from '../types/portal'

export function PortalChat({
  portal,
  search = '',
  buyer = false,
}: {
  portal: Portal
  search?: string
  buyer?: boolean
}) {
  const contacts = portal.data.contacts.map((c) => ({
    ...c,
    role: buyer ? 'Supplier' : 'Purchasing Manager',
    initials: c.name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .slice(0, 2)
      .toUpperCase(),
  }))
  const conversations = contacts.map((c) => {
    const thread = portal.data.events.filter((e) => e.kind === 'Chat' && e.contactId === c.id).reverse()
    return {
      ...c,
      unread: thread.filter((e) => e.incoming && !e.read).length,
      messages: thread.map((e) => ({
        id: e.id,
        from: e.incoming ? ('them' as const) : ('me' as const),
        text: e.text,
        time: new Date(e.at).toLocaleString(),
      })),
    }
  })
  return (
    <ChatPage
      conversations={conversations}
      contacts={contacts}
      deliveryMode="live"
      initialSearch={search}
      service={{
        sendMessage: (contactId, text) => portal.save('messages', { contactId, text }),
        selectConversation: async (id) => {
          if (!buyer && conversations.some((c) => c.id === id && c.unread))
            await portal.save('messages/' + id + '/read', {})
        },
      }}
    />
  )
}

export function LiveAccount({ portal, page }: { portal: Portal; page: 'profile' | 'settings' }) {
  const p = portal.data.profile
  const name = { key: 'name', label: 'Display name', value: p.name, required: true }
  const phone = { key: 'phone', label: 'Mobile number', value: p.phone, type: 'tel' as const }
  const company = { key: 'company', label: 'Business / company', value: p.company }
  const email = { key: 'email', label: 'Registered email', value: p.email || 'Not provided', readOnly: true }
  const username = { key: 'username', label: 'Username', value: p.username, readOnly: true }
  const save = (v: Record<string, string>) =>
    portal.profile({ name: v.name, phone: v.phone, company: v.company })
  if (page === 'profile')
    return (
      <ProfilePage
        adapter={{
          state: 'ready',
          avatarEditable: false,
          account: { name: p.name, username: p.username, role: 'Supplier', status: 'Active' },
          sections: [
            { id: 'personal', title: 'Personal information', fields: [name, username] },
            { id: 'contact', title: 'Contact & business details', fields: [email, phone, company] },
            {
              id: 'employment',
              title: 'Supplier & account details',
              fields: [
                { key: 'role', label: 'Job role', value: 'Supplier', readOnly: true },
                { key: 'status', label: 'Account status', value: 'Active', readOnly: true },
              ],
            },
          ],
          onSave: save,
        }}
        description="Manage your supplier contact and business account details."
      />
    )
  return (
    <SettingsPage
      adapter={{
        account: [name, username, email, company, phone],
        onSaveAccount: save,
        theme: {
          value: p.theme,
          options: ['light', 'dark'],
          supported: true,
          onChange: (value) =>
            portal.profile({ theme: value === 'dark' ? 'dark' : 'light' }).catch(() => undefined),
        },
        notifications: {
          items: [
            {
              key: 'supplier-notifications',
              label: 'Supplier notifications',
              description: 'Show incoming updates in the notification menu.',
              supported: true,
              enabled: p.notifications,
            },
          ],
          onChange: (_, enabled) => portal.profile({ notifications: enabled }).catch(() => undefined),
        },
        password: { supported: true, changePassword: portal.password, signsOut: true },
      }}
      description="Manage supplier account information, appearance and security options."
    />
  )
}
