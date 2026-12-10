import { useState } from 'react'
import { PageFrame, Panel } from '../pages/Shared'
import type { Workspace } from './branchApi'
type Save = (path: string, method: string, body: unknown) => Promise<boolean>
export function RealBranchSettings({ data, manager, actorId, save }: { data: Workspace; manager: boolean; actorId: string; save: Save }) {
  const [feedback, setFeedback] = useState('')
  const displayName = data.member.fullName ?? 'Unavailable'
  const username = data.members.find((member) => member.id === actorId)?.username ?? 'Account username is managed by Identity'
  const role = manager ? 'Branch Manager' : 'Branch Staff'
  const theme = data.member.theme
  const setTheme = async (value: 'light' | 'dark') => {
    if (await save('settings', 'PUT', { theme: value })) setFeedback(`The ${value} theme preference was saved to your branch membership.`)
  }
  return <PageFrame title="Settings" subtitle="Manage your account details, appearance and password security." tag="Account settings">
    <Panel title="Account information" subtitle="Identity account fields are displayed without changing login credentials."><div className="bp-account-header"><span className="bp-avatar bp-avatar-large">{displayName.split(' ').map((word) => word[0]).slice(0, 2).join('') || '—'}</span><div><b>{displayName}</b><small>{role} · {data.member.code}</small></div><span className="bp-status bp-status--approved">Active</span></div><div className="bp-profile-grid bp-profile-grid--two"><label>Full name<input readOnly value={displayName}/></label><label>Username<input readOnly value={username}/></label><label>Email address<input readOnly value="Unavailable"/></label><label>Account role<input readOnly value={role}/></label></div><p className="bp-muted">Profile editing is available from My Profile. Identity username and email changes are not managed here.</p></Panel>
    <Panel title="Appearance & theme" subtitle="Choose how AUREVIX looks on this account. Theme changes are persisted by the branch API."><div className="bp-theme-options">{(['light', 'dark'] as const).map((value) => <button key={value} type="button" className={`bp-theme-option ${theme === value ? 'is-selected' : ''}`} onClick={() => void setTheme(value)}><div className={`bp-theme-preview bp-theme-preview--${value}`}><div/><span/><span/></div><div><b>{value === 'light' ? 'Light' : 'Dark'}</b><span className="bp-radio">{theme === value ? '●' : '○'}</span></div><small>{value === 'light' ? 'Bright, clean interface' : 'Easy on the eyes at night'}</small></button>)}</div></Panel>
    {feedback && <p className="bp-feedback" role="status">{feedback}</p>}
    <div className="bp-savebar"><p><b>Preferences</b><small>Theme changes are saved immediately. Password updates require current credentials.</small></p><span className="bp-muted">Theme: {theme}</span></div>
  </PageFrame>
}
