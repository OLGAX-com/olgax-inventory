import { useEffect, useState, type FormEvent } from 'react'
import type { DashboardTheme } from '../../layouts/DashboardLayout'
import type { AccountSettingsData, AdminSettingsService, AppearanceMode, SettingsDraft, SettingsProfile } from './settingsTypes'
import { appearanceModes, notificationPreferences } from './settingsTypes'
import { settingsDirty, SettingsValidationError, validateSettings } from './utils/settings'
import { AdminIcon } from './components/AdminIcon'
import { AuthServiceError } from '../../services/auth'
import { AccessErrors, AccessField } from './components/AccessUI'
import { SettingsPasswordPanel, SettingsSaveConfirmation } from './components/SettingsDialogs'
import './settings.css'

type State = { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; saved: AccountSettingsData }
export function AdminAccountSettings({ service, theme, appearance, onAppearanceChange, draft, onDraftChange, onPasswordChanged, onAuthenticationFailure }: {
  service: AdminSettingsService; theme: DashboardTheme; appearance: AppearanceMode; onAppearanceChange: (appearance: AppearanceMode) => void
  draft: SettingsDraft | null; onDraftChange: (draft: SettingsDraft | null) => void; onPasswordChanged?: () => void; onAuthenticationFailure?: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' }), [attempt, setAttempt] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({}), [saving, setSaving] = useState(false)
  const [passwordOpen, setPasswordOpen] = useState(false), [confirmation, setConfirmation] = useState(false), [realSaveComplete, setRealSaveComplete] = useState(false)
  useEffect(() => {
    let active = true
    service.getSettings().then(saved => { if (active) setState({ status: 'ready', saved }) }).catch(error => {
      if (error instanceof AuthServiceError && error.kind !== 'service') { onAuthenticationFailure?.(); return }
      if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Account Settings are unavailable. Nothing was saved.' })
    })
    return () => { active = false }
  }, [service, attempt, onAuthenticationFailure])
  const saved = state.status === 'ready' ? state.saved : null
  const current: AccountSettingsData | null = saved ? { ...(draft ?? saved), appearance } : null
  const profileDirty = !!(saved && current && (saved.profile.fullName !== current.profile.fullName || saved.profile.phone !== current.profile.phone))
  const dirty = !!(saved && current && (service.mode === 'demo' ? settingsDirty(saved, current) : profileDirty))
  const closeConfirmation = () => {
    setConfirmation(false)
    // Save becomes disabled after committing; provide a focus target if it cannot regain focus.
    requestAnimationFrame(() => { if (document.activeElement === document.body) document.querySelector<HTMLInputElement>('#admin-settings-form input')?.focus() })
  }
  const changeProfile = (key: keyof SettingsProfile, value: string) => {
    if (!current) return
    onDraftChange({ profile: { ...current.profile, [key]: value }, notifications: { ...current.notifications } }); setErrors({}); setRealSaveComplete(false)
  }
  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!current || !dirty || saving) return
    const invalid = validateSettings(current)
    if (Object.keys(invalid).length) { setErrors(invalid); return }
    setSaving(true); setErrors({}); setRealSaveComplete(false)
    try {
      const next = await service.saveSettings(current)
      setState({ status: 'ready', saved: next }); onDraftChange(null)
      if (service.mode === 'demo') setConfirmation(true)
      else setRealSaveComplete(true)
    }
    catch (error) {
      if (error instanceof AuthServiceError && error.kind !== 'service') { onAuthenticationFailure?.(); return }
      setErrors(error instanceof SettingsValidationError ? error.fields : { form: error instanceof Error ? error.message : 'Settings were not saved. Retry.' })
    }
    finally { setSaving(false) }
  }
  return <main className="av-admin-content av-settings-content" id="admin-dashboard-content" tabIndex={-1}>
    <div className="av-access-eyebrow-row"><p className="av-admin-eyebrow">ADMINISTRATION / A04</p><span className="av-access-demo-label">{service.mode === 'demo' ? current ? 'DEMO · Fictional profile · Changes stay in memory' : 'ACCOUNT SETTINGS' : 'REAL MODE · Current account'}</span></div>
    <div className="av-access-title-row"><div><h1>Account Settings</h1><p>Manage your profile, security and appearance</p></div><div className="av-access-heading-actions">
      {current && <button type="submit" form="admin-settings-form" className="av-access-primary av-settings-save" disabled={!dirty || saving} title={dirty ? service.mode === 'demo' ? 'Save fictional profile and preferences in memory' : 'Save your profile to your account' : 'No changes to save'}>{saving ? 'Saving…' : 'Save Changes'}<AdminIcon name="forwardArrow" theme={theme} /></button>}
    </div></div>
    {state.status === 'loading' && <p className="av-admin-load-state" role="status">Loading Account Settings…</p>}
    {state.status === 'error' && <div className="av-admin-load-state" role="alert"><h2>Account Settings unavailable</h2><p>{state.message}</p><button type="button" onClick={() => { setState({ status: 'loading' }); setAttempt(value => value + 1) }}>Retry</button></div>}
    {current && <>
      <form id="admin-settings-form" className="av-settings-panels" noValidate onSubmit={submit}>
        <section className="av-settings-profile av-settings-panel" aria-labelledby="admin-settings-profile-title"><h2 id="admin-settings-profile-title">Personal profile</h2><div className="av-settings-profile-fields">
          <AccessField label="Full name" required autoComplete="name" value={current.profile.fullName} maxLength={120} error={errors.fullName} onChange={value => changeProfile('fullName', value)} />
          <AccessField label="Work email" required type="email" autoComplete="email" value={current.profile.email} maxLength={254} readOnly={service.mode === 'real'} error={errors.email} onChange={value => changeProfile('email', value)} />
          <AccessField label="Phone (optional)" type="tel" autoComplete="tel" value={current.profile.phone} maxLength={30} placeholder="Enter phone number" error={errors.phone} onChange={value => changeProfile('phone', value)} />
        </div></section>
        <section className="av-settings-security av-settings-panel" aria-labelledby="admin-settings-security-title"><h2 id="admin-settings-security-title">Appearance &amp; security</h2><p className="av-settings-appearance-help">Choose your visual experience</p>
          <div className="av-settings-appearance" role="group" aria-label="Appearance">{appearanceModes.map(mode => <button type="button" key={mode} aria-pressed={appearance === mode} onClick={() => onAppearanceChange(mode)}><AdminIcon name={mode === 'light' ? 'appearanceLight' : mode === 'dark' ? 'appearanceDark' : 'appearanceSystem'} theme={theme} />{mode[0].toUpperCase() + mode.slice(1)}</button>)}</div>
          <button type="button" className="av-settings-password-toggle" aria-expanded={passwordOpen} aria-haspopup="dialog" onClick={event => { event.currentTarget.focus(); setPasswordOpen(true) }}>Change password<AdminIcon name="passwordPlus" theme={theme} /></button>
          {service.mode === 'demo' ? (
            <>
              <h3>Notification preferences</h3><p className="av-settings-notification-help">Choose which updates you want to receive.</p>
              <div className="av-settings-notifications">
                {notificationPreferences.map(({ key, label, description }) => (
                  <div className="av-settings-notification" key={key}>
                    <div><p id={`admin-settings-${key}-label`}>{label}</p><small id={`admin-settings-${key}-help`}>{description}</small></div>
                    <button type="button" role="switch" aria-checked={current.notifications[key]} aria-labelledby={`admin-settings-${key}-label`} aria-describedby={`admin-settings-${key}-help`} onClick={() => { onDraftChange({ profile: { ...current.profile }, notifications: { ...current.notifications, [key]: !current.notifications[key] } }); setErrors({}) }}><AdminIcon name={current.notifications[key] ? 'settingsSwitchOn' : 'settingsSwitchOff'} theme={theme} /></button>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <><h3>Notification preferences</h3><p className="av-settings-notification-help">Notification preferences are not available for Real Mode yet.</p></>
          )}
        </section>
      </form>
      <AccessErrors errors={errors} title={service.mode === 'demo' ? undefined : 'Review Account Settings'} />
      {realSaveComplete && <p className="av-admin-load-state" role="status">Profile updated.</p>}
      <div className="av-settings-dirty"><p role="status">{dirty ? 'Unsaved changes · draft retained while navigating Admin.' : service.mode === 'demo' ? 'No unsaved changes · fictional settings for this session only.' : 'Profile matches your saved account settings.'}</p>{dirty && <button type="button" onClick={() => { onDraftChange(null); setErrors({}); if (service.mode === 'demo' && saved) onAppearanceChange(saved.appearance) }}>Discard changes</button>}</div>
    </>}
    {passwordOpen && <SettingsPasswordPanel service={service} onClose={() => setPasswordOpen(false)} onPasswordChanged={onPasswordChanged ?? (() => {})} onAuthenticationFailure={onAuthenticationFailure ?? (() => {})} />}
    {confirmation && <SettingsSaveConfirmation onClose={closeConfirmation} />}
  </main>
}
