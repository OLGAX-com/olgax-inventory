import { EmailVerificationPanel } from './EmailVerificationPanel'
import { EmailVerificationContext } from './emailVerificationContext'
import { useContext, useState, type ReactNode } from 'react'
import { AppearanceOptions } from './AppearanceOptions'
import { ChangePassword } from './ChangePassword'
import { settingsFields, useSettingsAccount } from './useSettingsAccount'
import type { SharedSettingField, SharedSettingsAdapter } from './types'
import './settings.css'

export function SettingsPage({
  adapter,
  title = 'Settings',
  description = 'Manage account preferences and security.',
  tag,
  tabs,
  accountSummary,
  saveBar,
}: {
  adapter: SharedSettingsAdapter
  title?: string
  description?: string
  /** Text beside the page title. */
  tag?: string
  /** Links to the other settings pages, shown below the page title. */
  tabs?: ReactNode
  /** Shown above the account fields. */
  accountSummary?: ReactNode
  /** Moves Cancel and Save into a bar with this text at the end of the page. */
  saveBar?: { title: string; note: string }
}) {
  const emailVerification = useContext(EmailVerificationContext)
  const profile = useSettingsAccount()
  const fields = profile.account ? settingsFields(adapter, profile.account) : adapter.account
  const accountHelp = profile.real
    ? adapter.onSaveAccount
      ? 'You can update your full name here. Manage your email in Email & Security.'
      : 'Contact Administration to update your name. Manage your email in Email & Security.'
    : (adapter.accountDescription ??
      "Identity fields are managed by this account's authorized service.")
  const [edits, setEdits] = useState<Record<string, string>>({})
  const values = Object.fromEntries(
    fields.map((field) => [
      field.key,
      !field.readOnly ? (edits[field.key] ?? field.value) : field.value,
    ]),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [preference, setPreference] = useState('')
  const [preferenceError, setPreferenceError] = useState('')
  const changePreference = async (key: string, change: () => void | Promise<void>) => {
    if (preference) return
    setPreference(key)
    setPreferenceError('')
    try {
      await change()
    } catch {
      setPreferenceError(key)
    } finally {
      setPreference('')
    }
  }
  const update = (key: string, value: string) => {
    const next = { ...values, [key]: value }
    if (!adapter.onChangeAccount) setEdits({ ...edits, [key]: value })
    setError('')
    setFeedback('')
    adapter.onChangeAccount?.(next)
  }
  const cancel = () => {
    setEdits({})
    setError('')
    setFeedback('')
    adapter.onCancel?.()
  }
  const save = async () => {
    if (!adapter.onSaveAccount || saving) return
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      const writable = fields.filter((field) => !field.readOnly)
      const changes = Object.fromEntries(writable.map((field) => [field.key, values[field.key]]))
      const nameField = writable.find((field) => field.key === 'name' || field.key === 'fullName')
      if (profile.real && nameField) {
        const name = changes[nameField.key].trim()
        if (!name || name.length > 120)
          throw new Error('Enter a full name of up to 120 characters.')
        changes[nameField.key] = name
      }
      await adapter.onSaveAccount(profile.real ? changes : values)
      if (profile.real && nameField) profile.update({ fullName: changes[nameField.key] })
      setEdits({})
      setFeedback('Settings saved.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Settings could not be saved.')
    } finally {
      setSaving(false)
    }
  }

  const saveActions = (
    <>
      {adapter.onCancel && (
        <button className="sp-button-secondary" type="button" onClick={cancel}>
          {adapter.cancelLabel ?? 'Cancel'}
        </button>
      )}
      {adapter.onSaveAccount && (
        <button
          className="sp-button-primary av-settings-save"
          type="button"
          disabled={saving || profile.loading || profile.failed || adapter.saveDisabled}
          onClick={() => void save()}
        >
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      )}
    </>
  )

  const renderFields = (items: SharedSettingField[]) => (
    <div className="sp-settings-fields av-settings-profile-fields">
      {items.map((field) => (
        <label key={field.key}>
          {field.label}
          {field.options ? (
            <select
              value={values[field.key] ?? ''}
              disabled={saving || field.readOnly}
              aria-invalid={Boolean(field.error)}
              onChange={(event) => update(field.key, event.target.value)}
            >
              {field.options.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          ) : (
            <input
              type={field.type ?? 'text'}
              value={values[field.key] ?? ''}
              readOnly={field.readOnly}
              disabled={saving}
              required={field.required}
              aria-invalid={Boolean(field.error)}
              onChange={(event) => update(field.key, event.target.value)}
            />
          )}
          {field.error && <small role="alert">{field.error}</small>}
        </label>
      ))}
    </div>
  )
  const feedbackMessage = (
    <>
      {error && (
        <p className="sp-profile-error" role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className="sp-profile-feedback" role="status">
          {feedback}
        </p>
      )}
    </>
  )

  return (
    <section
      className="sp-settings-page"
      data-settings-theme={profile.real ? adapter.theme?.value : undefined}
    >
      <header className="sp-page-heading">
        <div>
          <h1>{profile.real ? 'Settings' : title}</h1>
          <p>
            {profile.real
              ? 'Manage your account information, appearance and password security.'
              : description}
          </p>
        </div>
        {tag && <span className="sp-account-tag">{tag}</span>}
      </header>
      {tabs}
      {adapter.state === 'loading' && (
        <p className="sp-page-state" role="status">
          Loading settings…
        </p>
      )}
      {adapter.state === 'error' && (
        <div className="sp-page-state sp-page-error" role="alert">
          {adapter.message ?? 'Settings are unavailable.'}
          {adapter.onRetry && (
            <button type="button" onClick={adapter.onRetry}>
              Retry
            </button>
          )}
        </div>
      )}
      {adapter.state === 'unavailable' && (
        <p className="sp-page-state" role="status">
          {adapter.message ?? 'Settings are unavailable for this account.'}
        </p>
      )}
      {adapter.state !== 'loading' &&
        adapter.state !== 'error' &&
        adapter.state !== 'unavailable' && (
          <>
            {(profile.real || adapter.account.length > 0) && (
              <section className="sp-settings-section">
                <header>
                  <h2>
                    {profile.real
                      ? 'Account information'
                      : (adapter.accountTitle ?? 'Account information')}
                  </h2>
                  <p>{accountHelp}</p>
                </header>
                {accountSummary}
                {profile.loading ? (
                  <p role="status">Loading your account…</p>
                ) : profile.failed ? (
                  <div className="sp-profile-error" role="alert">
                    Could not load your account.{' '}
                    <button className="sp-button-secondary" type="button" onClick={profile.retry}>
                      Retry
                    </button>
                  </div>
                ) : (
                  <>
                    {renderFields(profile.real ? fields.slice(0, 4) : fields)}
                    {profile.real && fields.length > 4 && (
                      <details
                        className="sp-settings-extra"
                        open={fields.slice(4).some((field) => !!field.error) || undefined}
                      >
                        <summary>
                          {fields.slice(4).every((field) => field.readOnly)
                            ? 'Assignment details'
                            : 'Contact details'}
                        </summary>
                        {renderFields(fields.slice(4))}
                      </details>
                    )}
                    {!saveBar && <div className="sp-settings-actions">{saveActions}</div>}
                    {!saveBar && feedbackMessage}
                  </>
                )}
              </section>
            )}
            {adapter.theme && (
              <section className="sp-settings-section">
                <header>
                  <h2>Appearance &amp; theme</h2>
                  <p>Choose how AUREVIX looks on this account.</p>
                </header>
                {adapter.theme.supported && adapter.theme.onChange ? (
                  <AppearanceOptions
                    value={adapter.theme.value}
                    options={adapter.theme.options}
                    disabled={!!preference}
                    onChange={(value) =>
                      changePreference('theme', () => adapter.theme?.onChange?.(value))
                    }
                    className="sp-settings-themes sp-appearance-settings av-settings-appearance"
                  />
                ) : (
                  <p className="sp-capability-note">
                    Appearance settings are unavailable for this account.
                  </p>
                )}
                {preferenceError === 'theme' && (
                  <p role="alert" className="sp-profile-error">
                    Appearance could not be saved.
                  </p>
                )}
              </section>
            )}
            {emailVerification && (
              <EmailVerificationPanel
                key={emailVerification.accountId}
                adapter={emailVerification}
                registeredEmail={profile.account?.email}
                onVerified={(email) => profile.update({ email })}
              />
            )}
            {adapter.password && <ChangePassword adapter={adapter.password} />}
            {adapter.extension}
            {adapter.notifications && (
              <details
                className="sp-settings-section sp-settings-extra"
                open={!profile.real || undefined}
              >
                <summary>Workspace preferences</summary>
                <header>
                  <h2>Notification preferences</h2>
                  <p className="av-settings-notification-help">Choose which updates to receive.</p>
                </header>
                <div className="sp-notification-settings av-settings-notifications">
                  {adapter.notifications.items.map((item) => (
                    <label key={item.key} className={!item.supported ? 'is-unavailable' : ''}>
                      <span>
                        <strong>{item.label}</strong>
                        {item.description && <small>{item.description}</small>}
                      </span>
                      <input
                        type="checkbox"
                        role="switch"
                        checked={Boolean(item.enabled)}
                        disabled={
                          !!preference || !item.supported || !adapter.notifications?.onChange
                        }
                        onChange={(event) => {
                          const enabled = event.target.checked
                          void changePreference('notifications', () =>
                            adapter.notifications?.onChange?.(item.key, enabled),
                          )
                        }}
                      />
                      {!item.supported && <small>Unavailable</small>}
                    </label>
                  ))}
                </div>
                {preferenceError === 'notifications' && (
                  <p role="alert" className="sp-profile-error">
                    Notification settings could not be saved.
                  </p>
                )}
              </details>
            )}
            {adapter.dirtyMessage && (
              <p className="av-settings-dirty" role="status">
                {adapter.dirtyMessage}
              </p>
            )}
            {saveBar && feedbackMessage}
            {saveBar && (
              <footer className="sp-profile-actions">
                <div>
                  <strong>{saveBar.title}</strong>
                  <small>{saveBar.note}</small>
                </div>
                {saveActions}
              </footer>
            )}
          </>
        )}
    </section>
  )
}
