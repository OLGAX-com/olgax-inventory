import type { ReactNode } from 'react'
import type { Workspace } from './branchApi'
import { SettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'
type Save = (path: string, method: string, body: unknown) => Promise<boolean>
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
  save: Save
  passwordPanel?: ReactNode
}) {
  const account = data.members.find((member) => member.id === actorId)
  const displayName = data.member.fullName ?? account?.name ?? 'Unavailable'
  const role =
    account?.roles.map((value) => value.replace(/([a-z])([A-Z])/g, '$1 $2')).join(', ') ||
    (manager ? 'Branch Manager' : 'Branch Staff')
  const theme = data.member.theme
  const setTheme = async (value: 'light' | 'dark') => {
    await save('settings', 'PUT', { theme: value })
  }
  const adapter: SharedSettingsAdapter = {
    account: [
      { key: 'name', label: 'Full name', value: displayName, readOnly: true },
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
