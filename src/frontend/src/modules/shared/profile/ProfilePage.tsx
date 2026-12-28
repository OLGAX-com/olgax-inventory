import { errorText } from '../../../utils/errorText'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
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

type PhotoCard = { title: string; description: string; note: string }

function ProfileOverview({
  account,
  avatar,
  editable,
  busy = false,
  photoCard,
  onUpload,
  onRemove,
}: {
  account: SharedProfileAdapter['account']
  avatar: string
  editable: boolean
  busy?: boolean
  photoCard?: PhotoCard
  onUpload: (file?: File) => void
  onRemove: () => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const picture = (
    <div className="sp-profile-avatar" aria-label={`${account.name} avatar`}>
      {avatar ? <img src={avatar} alt="Profile" /> : initials(account.name)}
    </div>
  )
  const photoActions = editable && (
    <div className="sp-profile-photo-actions">
      <input
        ref={file}
        type="file"
        accept="image/png,image/jpeg"
        hidden
        disabled={busy}
        onChange={(event) => {
          onUpload(event.target.files?.[0])
          event.currentTarget.value = ''
        }}
      />
      <button
        type="button"
        className={photoCard ? 'sp-button-primary' : 'sp-button-secondary'}
        disabled={busy}
        onClick={() => file.current?.click()}
      >
        {busy ? 'Saving…' : 'Upload photo'}
      </button>
      <button
        type="button"
        className={photoCard ? 'sp-button-secondary' : 'sp-button-quiet'}
        disabled={!avatar || busy}
        onClick={onRemove}
      >
        {photoCard ? 'Remove photo' : 'Remove'}
      </button>
    </div>
  )
  if (photoCard)
    return (
      <section className="sp-profile-card">
        <header>
          <h2>{photoCard.title}</h2>
          <p>{photoCard.description}</p>
        </header>
        <div className="sp-profile-photo-card">
          {picture}
          <div>
            {photoActions}
            <small>{photoCard.note}</small>
          </div>
        </div>
      </section>
    )
  return (
    <section className="sp-profile-card sp-profile-overview">
      {picture}
      <div>
        <h2>{account.name || 'Account profile'}</h2>
        <p>
          {account.role}
          {account.status ? ` · ${account.status}` : ''}
        </p>
      </div>
      {photoActions}
    </section>
  )
}

function SuggestionCombobox({
  field,
  value,
  readOnly,
  onChange,
}: {
  field: SharedProfileField
  value: string
  readOnly: boolean
  onChange: (value: string) => void
}) {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const options = field.suggestions ?? []
  const query = value.trim().toLowerCase()
  const visible =
    query && !options.some((opt) => opt.toLowerCase() === query)
      ? options.filter((opt) => opt.toLowerCase().includes(query))
      : options
  const listItems = visible.length > 0 ? visible : options

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  return (
    <div className="sp-combobox" ref={containerRef}>
      <div className="sp-combobox-control">
        <input
          type="text"
          value={value}
          readOnly={readOnly}
          required={field.required}
          placeholder={field.placeholder}
          aria-autocomplete="list"
          aria-expanded={open}
          onFocus={() => !readOnly && setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
          }}
          onChange={(event) => {
            onChange(event.target.value)
            if (!readOnly) setOpen(true)
          }}
        />
        {!readOnly && (
          <button
            type="button"
            className="sp-combobox-toggle"
            aria-label={`Toggle ${field.label} list`}
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
          >
            ▾
          </button>
        )}
      </div>
      {open && !readOnly && listItems.length > 0 && (
        <div className="sp-combobox-menu" role="listbox" aria-label={field.label}>
          {listItems.map((opt) => (
            <button
              key={opt}
              type="button"
              role="option"
              aria-selected={opt.toLowerCase() === query}
              className={`sp-combobox-option ${opt.toLowerCase() === query ? 'is-selected' : ''}`}
              onMouseDown={(e) => {
                e.preventDefault()
                onChange(opt)
                setOpen(false)
              }}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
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
    <section className="sp-profile-card" data-section={section.id}>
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
            ) : field.suggestions ? (
              <SuggestionCombobox
                field={field}
                value={values[field.key] ?? ''}
                readOnly={Boolean(field.readOnly || !canEdit)}
                onChange={(nextValue) => onChange(field, nextValue)}
              />
            ) : (
              <input
                type={field.type}
                value={values[field.key] ?? ''}
                readOnly={field.readOnly || !canEdit}
                required={field.required}
                placeholder={field.placeholder}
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
  tag,
  tabs,
  photoCard,
  saveHint = {
    title: 'Profile changes',
    note: 'Review your updates before saving to this account.',
  },
}: {
  adapter: SharedProfileAdapter
  title?: string
  description?: string
  /** Text beside the page title. The username is shown without it. */
  tag?: string
  /** Links to the other settings pages, shown below the page title. */
  tabs?: ReactNode
  /** Shows the photo in its own card with this text. */
  photoCard?: PhotoCard
  saveHint?: { title: string; note: string }
}) {
  const [values, setValues] = useState(() => savedValues(adapter.sections))
  const [avatar, setAvatar] = useState(adapter.account.avatar ?? '')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [saving, setSaving] = useState(false)
  const signature = JSON.stringify(
    adapter.sections.map((section) => section.fields.map((field) => [field.key, field.value])),
  )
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

  const changeAvatar = async (next: string) => {
    const rollback = avatar
    setError('')
    setFeedback('')
    setAvatar(next)
    const result = adapter.onAvatarChange?.(next)
    if (result && typeof (result as Promise<unknown>).then === 'function') {
      setSaving(true)
      try {
        await result
        setFeedback(next ? 'Profile photo updated.' : 'Profile photo removed.')
      } catch (reason) {
        setAvatar(rollback)
        setError(errorText(reason, 'Profile photo could not be saved.'))
      } finally {
        setSaving(false)
      }
    }
  }

  const upload = (fileValue?: File) => {
    if (!fileValue) return
    setError('')
    setFeedback('')
    if (!photoTypes.includes(fileValue.type) || fileValue.size > maxPhotoBytes) {
      setError('Choose a JPG or PNG image no larger than 5 MB.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        void changeAvatar(reader.result)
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
        <span className="sp-account-tag">
          {tag ?? adapter.account.username ?? adapter.account.role}
        </span>
      </header>
      {tabs}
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
            busy={saving}
            photoCard={photoCard}
            onUpload={upload}
            onRemove={() => void changeAvatar('')}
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
                <strong>{saveHint.title}</strong>
                <small>{saveHint.note}</small>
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
