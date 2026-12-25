import { errorText } from '../../../utils/errorText'
import { useRef, useState, type FormEvent } from 'react'
import type { SharedProfileAdapter, SharedProfileField, SharedProfileSection } from './types'

const maxPhotoBytes = 5 * 1024 * 1024
const photoTypes = ['image/jpeg', 'image/png']

function initials(name: string) {
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

function savedValues(sections: SharedProfileSection[]): Record<string, string> {
  return Object.fromEntries(
    sections.flatMap((section) => section.fields.map((field) => [field.key, field.value])),
  )
}

function ProfileOverview({
  account,
  avatar,
  editable,
  onUpload,
  onRemove,
}: {
  account: SharedProfileAdapter['account']
  avatar: string
  editable: boolean
  onUpload: (file?: File) => void
  onRemove: () => void
}) {
  const file = useRef<HTMLInputElement>(null)
  return (
    <section className="sp-profile-card sp-profile-overview">
      <div className="sp-profile-avatar" aria-label={`${account.name} avatar`}>
        {avatar ? <img src={avatar} alt="Profile" /> : initials(account.name)}
      </div>
      <div>
        <h2>{account.name || 'Account profile'}</h2>
        <p>
          {account.role}
          {account.status ? ` · ${account.status}` : ''}
        </p>
      </div>
      {editable && (
        <div className="sp-profile-photo-actions">
          <input
            ref={file}
            type="file"
            accept="image/png,image/jpeg"
            hidden
            onChange={(event) => {
              onUpload(event.target.files?.[0])
              event.currentTarget.value = ''
            }}
          />
          <button
            type="button"
            className="sp-button-secondary"
            onClick={() => file.current?.click()}
          >
            Upload photo
          </button>
          <button type="button" className="sp-button-quiet" disabled={!avatar} onClick={onRemove}>
            Remove
          </button>
        </div>
      )}
    </section>
  )
}

function ProfileSection({
  section,
  values,
  canEdit,
  onChange,
}: {
  section: SharedProfileSection
  values: Record<string, string>
  canEdit: boolean
  onChange: (field: SharedProfileField, value: string) => void
}) {
  return (
    <section className="sp-profile-card">
      <header>
        <h2>{section.title}</h2>
        {section.description && <p>{section.description}</p>}
      </header>
      <div
        className={`sp-profile-fields sp-profile-fields--${section.id === 'employment' ? 'four' : 'three'}`}
      >
        {section.fields.map((field) => (
          <label key={field.key}>
            {field.label}
            {field.options ? (
              <select
                value={values[field.key] ?? ''}
                disabled={field.readOnly || !canEdit}
                onChange={(event) => onChange(field, event.target.value)}
              >
                <option value="">Select…</option>
                {field.options.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            ) : (
              <input
                type={field.type}
                value={values[field.key] ?? ''}
                readOnly={field.readOnly || !canEdit}
                required={field.required}
                onChange={(event) => onChange(field, event.target.value)}
              />
            )}
          </label>
        ))}
      </div>
    </section>
  )
}

/** Profile screen of every role. The adapter decides which fields are shown and can be saved. */
export function ProfilePage({
  adapter,
  title = 'My Profile',
  description = 'Manage your personal information and account details.',
}: {
  adapter: SharedProfileAdapter
  title?: string
  description?: string
}) {
  const [values, setValues] = useState(() => savedValues(adapter.sections))
  const [avatar, setAvatar] = useState(adapter.account.avatar ?? '')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [saving, setSaving] = useState(false)
  const signature = JSON.stringify([
    adapter.account.avatar ?? '',
    adapter.sections.map((section) => section.fields.map((field) => [field.key, field.value])),
  ])
  const [previousSignature, setPreviousSignature] = useState(signature)
  if (previousSignature !== signature) {
    setPreviousSignature(signature)
    setValues(savedValues(adapter.sections))
    // Keep a locally selected photo when a controlled text field updates.
  }
  const incomingAvatar = adapter.account.avatar ?? ''
  const [previousAvatar, setPreviousAvatar] = useState(incomingAvatar)
  if (previousAvatar !== incomingAvatar) {
    setPreviousAvatar(incomingAvatar)
    setAvatar(incomingAvatar)
  }
  const canEditAvatar = Boolean(adapter.onSave && adapter.avatarEditable !== false)

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (!adapter.onSave || saving) return
    const invalid = adapter.sections
      .flatMap((section) => section.fields)
      .find((field) => field.required && !field.readOnly && !values[field.key]?.trim())
    if (invalid) {
      setError(`${invalid.label.replace(/\s*\*$/, '')} is required.`)
      return
    }
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      await adapter.onSave({ ...values, avatar })
      setFeedback('Profile saved.')
    } catch (reason) {
      setError(errorText(reason, 'Profile could not be saved. Your changes are still available.'))
    } finally {
      setSaving(false)
    }
  }

  const update = (field: SharedProfileField, value: string) => {
    const next = { ...values, [field.key]: value }
    setValues(next)
    adapter.onChange?.(next)
    setError('')
    setFeedback('')
  }

  const changeAvatar = (next: string) => {
    setAvatar(next)
    adapter.onAvatarChange?.(next)
  }

  const upload = (fileValue?: File) => {
    if (!fileValue) return
    if (!photoTypes.includes(fileValue.type) || fileValue.size > maxPhotoBytes) {
      setError('Choose a JPG or PNG image no larger than 5 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        changeAvatar(reader.result)
      }
    }
    reader.onerror = () => setError('This image could not be read. Choose another JPG or PNG.')
    reader.readAsDataURL(fileValue)
  }

  return (
    <section className="sp-profile-page">
      <header className="sp-page-heading">
        <div>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        <span className="sp-account-tag">{adapter.account.username ?? adapter.account.role}</span>
      </header>
      {adapter.state === 'loading' && (
        <p className="sp-page-state" role="status">
          Loading profile…
        </p>
      )}
      {adapter.state === 'error' && (
        <div className="sp-page-state sp-page-error" role="alert">
          {adapter.message ?? 'Profile could not be loaded.'}
          {adapter.onRetry && (
            <button type="button" onClick={adapter.onRetry}>
              Retry
            </button>
          )}
        </div>
      )}
      {adapter.state === 'unavailable' && (
        <p className="sp-page-state" role="status">
          {adapter.message ?? 'Profile is unavailable for this account.'}
        </p>
      )}
      {adapter.state === 'ready' && (
        <form className="sp-profile-form" onSubmit={(event) => void save(event)}>
          <ProfileOverview
            account={adapter.account}
            avatar={avatar}
            editable={canEditAvatar}
            onUpload={upload}
            onRemove={() => changeAvatar('')}
          />
          {adapter.sections
            .filter((section) => section.fields.length > 0)
            .map((section) => (
              <ProfileSection
                key={section.id}
                section={section}
                values={values}
                canEdit={Boolean(adapter.onSave)}
                onChange={update}
              />
            ))}
          {adapter.extension}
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
          {adapter.onSave && (
            <footer className="sp-profile-actions">
              <div>
                <strong>Profile changes</strong>
                <small>Review your updates before saving to this account.</small>
              </div>
              {adapter.onCancel && (
                <button className="sp-button-secondary" type="button" onClick={adapter.onCancel}>
                  Cancel
                </button>
              )}
              <button className="sp-button-primary" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save Changes'}
              </button>
            </footer>
          )}
        </form>
      )}
    </section>
  )
}
