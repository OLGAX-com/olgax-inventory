import { useState, type FormEvent } from 'react'
import type { SharedSettingField, SharedSettingsAdapter } from './types'

export function AccountInformation({ adapter }: { adapter: SharedSettingsAdapter }) {
  const [draft, setDraft] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const fields = [...adapter.account, ...adapter.extraFields ?? []]
  const values = Object.fromEntries(fields.map(field =>
    [field.key, field.readOnly ? field.value : draft[field.key] ?? field.value]))

  function update(key: string, value: string) {
    setDraft({ ...draft, [key]: value })
    setError('')
    setFeedback('')
    adapter.onChangeAccount?.({ ...values, [key]: value })
  }

  function cancel() {
    setDraft({})
    setError('')
    setFeedback('')
    adapter.onCancel?.()
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (!adapter.onSaveAccount || adapter.saveDisabled || saving) return
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      await adapter.onSaveAccount(values)
      setDraft({})
      setFeedback('Changes saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Settings could not be saved.')
    } finally { setSaving(false) }
  }

  function control(field: SharedSettingField) {
    return <label key={field.key}>
      {field.label}
      {field.options
        ? <select value={values[field.key]} disabled={saving || field.readOnly}
            aria-invalid={Boolean(field.error)} onChange={event => update(field.key, event.target.value)}>
            {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        : <input type={field.type ?? 'text'} value={values[field.key]} readOnly={field.readOnly}
            maxLength={field.key === 'fullName' ? 120 : undefined}
            placeholder={field.readOnly && !field.value ? 'Not provided' : undefined}
            disabled={saving} required={field.required && !field.readOnly} aria-invalid={Boolean(field.error)}
            onChange={event => update(field.key, event.target.value)} />}
      {field.error && <small role="alert">{field.error}</small>}
    </label>
  }

  return <section className="sp-settings-section">
    <header>
      <h2>{adapter.accountTitle ?? 'Account information'}</h2>
      <p>{adapter.accountDescription ?? 'Your account details are managed by your organization.'}</p>
    </header>
    {adapter.accountState === 'loading' ? <p role="status">Loading your account…</p>
      : adapter.accountState === 'error' ? <div role="alert" className="sp-profile-error sp-account-error">
        <span>{adapter.accountError ?? 'Could not load your account. Please try again.'}</span>
        <button className="sp-button-secondary" type="button" onClick={adapter.onRetry}>Retry</button>
      </div> : <form onSubmit={event => void save(event)}>
        <div className="sp-settings-fields av-settings-profile-fields">{adapter.account.map(control)}</div>
        {adapter.extraFields?.length ? <details className="sp-settings-extra">
          <summary>Contact details</summary>
          <div className="sp-settings-fields">{adapter.extraFields.map(control)}</div>
        </details> : null}
        <div className="sp-settings-actions">
          {adapter.onCancel && <button className="sp-button-secondary" type="button" disabled={saving}
            onClick={cancel}>{adapter.cancelLabel ?? 'Cancel'}</button>}
          {adapter.onSaveAccount && <button className="sp-button-primary av-settings-save" type="submit"
            disabled={saving || adapter.saveDisabled}>{saving ? 'Saving…' : 'Save Changes'}</button>}
          {error && <span className="sp-profile-error" role="alert">{error}</span>}
          {feedback && <span className="sp-profile-feedback" role="status">{feedback}</span>}
        </div>
      </form>}
  </section>
}
