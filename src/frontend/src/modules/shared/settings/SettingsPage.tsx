import { EmailVerificationPanel } from './EmailVerificationPanel'
import { EmailVerificationContext } from './emailVerificationContext'
import { useContext, useState, type ReactNode } from 'react'
import { AppearanceOptions } from './AppearanceOptions'
import { ChangePassword } from './ChangePassword'
import type { SharedSettingsAdapter } from './types'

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
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(adapter.account.map((field) => [field.key, field.value])),
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const signature = JSON.stringify(adapter.account.map((field) => [field.key, field.value]))
  const [previousSignature, setPreviousSignature] = useState(signature)
  if (previousSignature !== signature) {
    setPreviousSignature(signature)
    setValues(Object.fromEntries(adapter.account.map((field) => [field.key, field.value])))
  }
  const update = (key: string, value: string) => {
    const next = { ...values, [key]: value }
    setValues(next)
    setError('')
    setFeedback('')
    adapter.onChangeAccount?.(next)
  }
  const cancel = () => {
    setValues(Object.fromEntries(adapter.account.map((field) => [field.key, field.value])))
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
      await adapter.onSaveAccount(values)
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
          disabled={saving || adapter.saveDisabled}
          onClick={() => void save()}
        >
          {saving ? 'Saving…' : 'Save Changes'}
        </button>
      )}
    </>
  )

  return (
    <section className="sp-settings-page">
      <header className="sp-page-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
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
            {adapter.account.length > 0 && (
              <section className="sp-settings-section">
                <header>
                  <h2>{adapter.accountTitle ?? 'Account information'}</h2>
                  <p>
                    {adapter.accountDescription ??
                      "Identity fields are managed by this account's authorized service."}
                  </p>
                </header>
                {accountSummary}
                <div className="sp-settings-fields av-settings-profile-fields">
                  {adapter.account.map((field) => (
                    <label key={field.key}>
                      {field.label}
                      {field.options ? (
                        <select
                          value={values[field.key] ?? ''}
                          disabled={field.readOnly}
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
                          required={field.required}
                          aria-invalid={Boolean(field.error)}
                          onChange={(event) => update(field.key, event.target.value)}
                        />
                      )}
                      {field.error && <small role="alert">{field.error}</small>}
                    </label>
                  ))}
                </div>
                {!saveBar && <div className="sp-settings-actions">{saveActions}</div>}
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
                    onChange={adapter.theme.onChange}
                    className="sp-settings-themes sp-appearance-settings av-settings-appearance"
                  />
                ) : (
                  <p className="sp-capability-note">
                    Appearance settings are unavailable for this account.
                  </p>
                )}
              </section>
            )}
            {adapter.notifications && (
              <section className="sp-settings-section">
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
                        disabled={!item.supported || !adapter.notifications?.onChange}
                        onChange={(event) =>
                          void adapter.notifications?.onChange?.(item.key, event.target.checked)
                        }
                      />
                      {!item.supported && <small>Unavailable</small>}
                    </label>
                  ))}
                </div>
              </section>
            )}
            {emailVerification && (
              <EmailVerificationPanel
                key={emailVerification.accountId}
                adapter={emailVerification}
              />
            )}
            {adapter.extension}
            {adapter.password && <ChangePassword adapter={adapter.password} />}
            {adapter.dirtyMessage && (
              <p className="av-settings-dirty" role="status">
                {adapter.dirtyMessage}
              </p>
            )}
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
