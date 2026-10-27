import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { DialogContent } from '../components/FeedbackDialog'
import type { Theme } from '../types'
import { ageFromBirth, genders, passwordPreviewErrors, provinces, validateAccount, type AccountErrors, type DemoAccount } from './model'
import { validPhoto } from './service'
import './account.css'

export function AccountAvatar({ account }: { account: DemoAccount }) {
  return <span className="p10-avatar">{account.photo ? <img src={account.photo} alt="Demo profile" /> : `${account.firstName[0] ?? ''}${account.lastName[0] ?? ''}`}</span>
}
function Section({ title, description, children, className = '' }: { title: string; description: ReactNode; children: ReactNode; className?: string }) {
  return <section className={`p10-panel ${className}`}><h2>{title}</h2><p className="p10-description">{description}</p>{children}</section>
}
export function AccountPages({ page, account, theme, onThemeChange, onSave, onCancel, onDirty, notify }: {
  page: 'profile' | 'settings'; account: DemoAccount; theme: Theme; onThemeChange: (theme: Theme) => void
  onSave: (account: DemoAccount) => void; onCancel: () => void; onDirty: (dirty: boolean) => void; notify: (dialog: DialogContent) => void
}) {
  const [draft, setDraft] = useState(account), [errors, setErrors] = useState<AccountErrors>({}), [photoError, setPhotoError] = useState('')
  const file = useRef<HTMLInputElement>(null), form = useRef<HTMLFormElement>(null), photoRequest = useRef(0)
  const [photoLoading, setPhotoLoading] = useState(false)
  useEffect(() => () => { photoRequest.current++; onDirty(false) }, [onDirty])
  const change = (key: keyof DemoAccount, value: string) => { setDraft(previous => ({ ...previous, [key]: value })); onDirty(true); setErrors(previous => ({ ...previous, [key]: undefined })) }
  const upload = async (selected?: File) => {
    if (!selected) return
    const request = ++photoRequest.current
    setPhotoError('')
    if (!['image/png', 'image/jpeg'].includes(selected.type) || selected.size > 5 * 1024 * 1024) { setPhotoLoading(false); setPhotoError('Choose a JPG or PNG image no larger than 5 MB.'); return }
    setPhotoLoading(true)
    try {
      const result = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Read failed')); reader.readAsDataURL(selected) })
      if (!validPhoto(result)) throw new Error('Invalid image')
      const image = new Image(); image.src = result; await image.decode()
      if (request === photoRequest.current) change('photo', result)
    } catch { if (request === photoRequest.current) setPhotoError('This image could not be read. Choose another JPG or PNG.') }
    finally { if (request === photoRequest.current) setPhotoLoading(false) }
  }
  const field = (key: keyof DemoAccount, label: string, options: { type?: string; placeholder?: string; choices?: string[]; readOnly?: boolean; value?: string; required?: boolean } = {}) => {
    const id = `p10-${options.readOnly ? "readonly-" : ""}${key}`
    return <label className="p10-field" htmlFor={id}>{label}{options.required ? ' *' : ''}{options.choices ? <select id={id} value={draft[key]} onChange={event => change(key, event.target.value)}><option value="">{options.placeholder ?? 'Choose an option'}</option>{options.choices.map(item => <option key={item}>{item}</option>)}</select> : <input id={id} type={options.type ?? 'text'} value={options.value ?? draft[key]} placeholder={options.placeholder} readOnly={options.readOnly} required={options.required} maxLength={300} max={options.type === 'date' ? new Date().toISOString().slice(0, 10) : undefined} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${id}-error` : undefined} onChange={event => change(key, event.target.value)} />}{errors[key] && <span className="p10-error" id={`${id}-error`}>{errors[key]}</span>}</label>
  }
  return <div className="p10-desktop"><form ref={form} className={`p10-account p10-${page}`} noValidate onSubmit={event => {
    event.preventDefault(); const issues = validateAccount(draft, page); setErrors(issues)
    if (Object.keys(issues).length) { requestAnimationFrame(() => form.current?.querySelector<HTMLInputElement>('[aria-invalid="true"]')?.focus()); return }
    onSave({ ...draft, displayName: draft.displayName.trim() || `${draft.firstName.trim()} ${draft.lastName.trim()}`, theme })
  }}>
    {page === 'profile' ? <>
      <Section title="Profile picture" description="Upload or update the image shown on your profile." className="p10-photo">
        <div className="p10-photo-row"><AccountAvatar account={draft} /><div><div className="p10-buttons"><button className="p01-primary" type="button" disabled={photoLoading} onClick={() => file.current?.click()}>{photoLoading ? 'Reading photo…' : 'Upload photo'}</button><button type="button" disabled={!draft.photo || photoLoading} onClick={() => change('photo', '')}>Remove photo</button></div><p>JPG or PNG · Max 5 MB · Recommended 400 × 400 px</p></div></div>
        <input ref={file} type="file" accept="image/png,image/jpeg" aria-label="Upload demo profile photo" className="p01-sr-only" onChange={event => { void upload(event.target.files?.[0]); event.target.value = '' }} />{photoError && <p className="p10-error" role="alert">{photoError}</p>}
      </Section>
      <Section title="Personal information" description="Edit the name and personal details on your profile."><div className="p10-grid p10-three">
        {field('firstName', 'First name', { required: true })}{field('middleName', 'Middle name')}{field('lastName', 'Last name', { required: true })}
        {field('displayName', 'Display name')}{field('dateOfBirth', 'Date of birth', { type: 'date' })}{field('nationalId', 'NIC / National ID', { placeholder: 'Fictional ID only' })}
        {field('gender', 'Gender', { choices: genders, placeholder: 'Choose gender' })}{field('homeTown', 'Home town', { placeholder: 'Enter home town' })}{field('dateOfBirth', 'Age', { readOnly: true, value: ageFromBirth(draft.dateOfBirth) || '—' })}
      </div></Section>
      <Section title="Contact & address" description="Update your preferred contact methods and address." className="p10-contact"><div className="p10-grid p10-two">
        {field('email', 'Email address', { type: 'email', required: true })}{field('mobile', 'Mobile number', { type: 'tel', required: true, placeholder: 'Add mobile number' })}
        {field('address', 'Address line 1', { placeholder: 'Enter home address' })}<div className="p10-grid p10-two">{field('city', 'City', { placeholder: 'Enter city' })}{field('province', 'Province', { choices: provinces, placeholder: 'Choose province' })}</div>
      </div></Section>
      <Section title="Employment & purchasing access" description="Workplace and role permissions are assigned by an administrator."><div className="p10-grid p10-four">{[['Job role', 'Purchasing Manager'], ['Assigned workplace', 'Colombo Purchasing Center'], ['Joined date', 'Managed by administrator'], ['Department', 'Purchasing'], ['Employment type', 'Internal employee'], ['Employee ID', 'Managed by administrator'], ['Approval authority', 'Assigned permissions only'], ['Account status', 'Active']].map(([label, value]) => <label className="p10-field" key={label}>{label}<input value={value} readOnly /></label>)}</div></Section>
    </> : <>
      <Section title="Account information" description="Review account details and sign-in preferences."><div className="p10-account-summary"><AccountAvatar account={account} /><div><strong>{account.displayName}</strong><p>Purchasing Manager · Colombo Purchasing Center</p></div><span>Active</span></div><div className="p10-grid p10-two">{field('displayName', 'Full name', { required: true })}{field('username', 'Username', { required: true })}{field('email', 'Email address', { type: 'email', required: true })}<label className="p10-field">Account role<input readOnly value="Purchasing Manager" /></label></div><p className="p10-note">Demo account details only. Your shared login username and password do not change.</p></Section>
      <Section title="Appearance & theme" description={<>Choose how <strong>AUREVIX</strong> looks on your device.</>}><fieldset className="p10-themes"><legend className="p01-sr-only">Appearance theme</legend>{(['light', 'dark'] as const).map(option => <label key={option} className={`p10-theme-option ${theme === option ? 'p10-selected' : ''}`}><span className={`p10-mini p10-mini-${option}`} aria-hidden="true"><i /><b /><em /><em /></span><span className="p10-theme-title">{option === 'light' ? 'Light' : 'Dark'}<input type="radio" name="p10-theme" value={option} checked={theme === option} onChange={() => { onThemeChange(option); onDirty(true) }} /></span><span>{option === 'light' ? 'Bright, clean interface' : 'Easy on the eyes at night'}</span></label>)}</fieldset></Section>
      <PasswordPreview notify={notify} />
    </>}
    <section className="p10-panel p10-actions"><div><strong>{page === 'profile' ? 'Review your purchasing profile before saving' : 'Preferences'}</strong><p>Demo only · Saved in this browser. Use fictional information; browser data is not shared.</p></div><div className="p10-buttons"><button type="button" onClick={onCancel}>Cancel</button><button type="submit" className="p01-primary" disabled={photoLoading}>Save Changes</button></div></section>
  </form></div>
}
function PasswordPreview({ notify }: { notify: (dialog: DialogContent) => void }) {
  const [values, setValues] = useState(['', '', '']), [visible, setVisible] = useState([false, false, false]), [errors, setErrors] = useState<string[]>([])
  return <Section title="Change password" description="Preview a password update using fictional values only. No password is verified, saved or changed."><div className="p10-grid p10-two">{['Current password', 'New password', 'Confirm new password'].map((label, index) => <label className="p10-field" key={label} htmlFor={`p10-password-${index}`}>{label}<span className="p10-password"><input id={`p10-password-${index}`} type={visible[index] ? 'text' : 'password'} autoComplete="off" maxLength={200} value={values[index]} placeholder={['Enter current password', 'Create a new password', 'Re-enter new password'][index]} onChange={event => setValues(previous => previous.map((value, i) => i === index ? event.target.value : value))} /><button type="button" aria-label={`${visible[index] ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-pressed={visible[index]} onClick={() => setVisible(previous => previous.map((value, i) => i === index ? !value : value))}>{visible[index] ? 'Hide' : 'Show'}</button></span></label>)}<div className="p10-password-help"><strong>Password requirements</strong><p>At least 8 characters · uppercase & lowercase</p><p>Include a number and a special character</p></div></div>{errors.length > 0 && <ul className="p10-error" role="alert">{errors.map(error => <li key={error}>{error}</li>)}</ul>}<div className="p10-password-actions"><p>For your security, we never display your existing password.</p><button type="button" className="p01-primary" onClick={() => { const issues = passwordPreviewErrors(values[0], values[1], values[2]); setErrors(issues); if (!issues.length) { setValues(['', '', '']); setVisible([false, false, false]); notify({ title: 'Password update preview', label: 'PASSWORD UPDATE', message: 'Preview validation passed. No current password was verified, no password was stored or changed, and your demo login is unchanged.' }) } }}>Update Password</button></div></Section>
}
