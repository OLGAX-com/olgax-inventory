import type { ReactNode } from 'react'
import type { SaveBranchRecord, Workspace } from './branchApi'
import { SettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'

export function RealBranchSettings({
  data,
  manager,
  actorId,
  save,
  passwordPanel,
}: {
  data: Workspace
  manager: boolean
  actorId: string
  save: SaveBranchRecord
  passwordPanel?: ReactNode
}) {
  const account = data.members.find((member) => member.id === actorId)
  const displayName = data.member.fullName ?? account?.name ?? 'Unavailable'
  const role =
    account?.roles.map((value) => value.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', ') ||
    (manager ? 'Branch Manager' : 'Branch Staff')
  const theme = data.member.theme
  const setTheme = async (value: 'light' | 'dark') => {
    if (!(await save('settings', 'PUT', { theme: value })))
      throw new Error('Appearance could not be saved.')
  }
  const adapter: SharedSettingsAdapter = {
    account: [
      { key: 'name', label: 'Full name', value: displayName, required: true },
      {
        key: 'username',
        label: 'Username',
        value: account?.username ?? 'Not provided',
        readOnly: true,
      },
      { key: 'role', label: 'Account role', value: role, readOnly: true },
      {
        key: 'branch',
        label: 'Branch',
        value: `${data.member.name} · ${data.member.code}`,
        readOnly: true,
      },
    ],
    onSaveAccount: async ({ name }) => {
      if (!(await save('personal-details', 'PATCH', { displayName: name })))
        throw new Error('Your name could not be saved.')
    },
    theme: {
      value: theme,
      options: ['light', 'dark'],
      supported: true,
      onChange: (value) => setTheme(value as 'light' | 'dark'),
    },
    notifications: {
      items: [
        {
          key: 'branch-alerts',
          label: 'Branch alerts',
          description: 'Notification preferences are not available as account settings.',
          supported: false,
        },
      ],
    },
    extension: passwordPanel,
  }
  return (
    <div className="bm-pages">
      <SettingsPage
        adapter={adapter}
        description="Manage your account details, appearance and password security."
      />
    </div>
  )
}
