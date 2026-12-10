import { useState } from 'react'
import { StaffTitle, StaffPanel } from '../../branchStaff/components/StaffChrome'
import type { Workspace } from './branchApi'
type Save = (path: string, method: string, body: unknown) => Promise<boolean>
export function RealStaffSettings({ data, actorId, save }: { data: Workspace; actorId: string; save: Save }) {
  const [feedback, setFeedback] = useState('')
  const member = data.members.find((item) => item.id === actorId)
  const theme = data.member.theme
  const changeTheme = async (value: 'light' | 'dark') => {
    if (await save('settings', 'PUT', { theme: value })) setFeedback(`The ${value} theme was saved to your branch membership.`)
  }
  return <>
    <StaffTitle title="Settings" description="Manage your account details, appearance and password security."><span className="bs-small-tag">Account settings</span></StaffTitle>
    <StaffPanel title="Account information" description="Your branch account identity is managed by the authentication service.">
      <div className="bs-account-summary"><span className="bs-photo-avatar">{(data.member.fullName ?? member?.name ?? '—').split(' ').map((word) => word[0]).slice(0, 2).join('')}</span><div><strong>{data.member.fullName ?? member?.name ?? 'Unavailable'}</strong><small>Branch Staff · {data.member.code}</small></div><span className="bs-pill bs-pill--green">Active</span></div>
      <div className="bs-form-grid"><label>Full name<input readOnly value={data.member.fullName ?? member?.name ?? 'Unavailable'}/></label><label>Username<input readOnly value={member?.username ?? 'Unavailable'}/></label><label>Email address<input readOnly value="Unavailable"/></label><label>Account role<input readOnly value="Branch Staff"/></label></div>
    </StaffPanel>
    <StaffPanel title="Appearance & theme" description="Choose Light or Dark. Your theme changes instantly and is saved to your account.">
      <div className="bs-theme-options">{(['light', 'dark'] as const).map((value) => <button type="button" className={theme === value ? 'chosen' : ''} key={value} onClick={() => void changeTheme(value)}><div className={`bs-theme-mini bs-theme-mini--${value}`}><span/><span/></div><div className="bs-theme-label"><strong>{value === 'light' ? 'Light' : 'Dark'}</strong><i>{theme === value ? '◉' : '○'}</i></div><small>{value === 'light' ? 'Bright, clean interface' : 'Easy on the eyes at night'}</small></button>)}</div>
    </StaffPanel>
    {feedback && <p className="bs-info" role="status">{feedback}</p>}
    <div className="bs-bottom-bar"><div><strong>Preferences</strong><p>Theme changes are persisted immediately. Use My Profile for personal contact details.</p></div><span className="bs-muted">Current theme: {theme}</span></div>
  </>
}