import { useEffect, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import { AuthServiceError } from '../../../services/auth'
import { passwordRules, passwordStrength } from '../../../shared/auth/passwordPolicy'
import type {
  AccountSettingsData,
  AdminSettingsService,
  AppearanceMode,
  SettingsDraft,
} from '../types/settingsTypes'
import { appearanceModes, notificationPreferences } from '../types/settingsTypes'
import {
  passwordUnavailableMessage,
  settingsDirty,
  SettingsValidationError,
  validatePassword,
  validateSettings,
} from '../utils/settings'
import { SettingsSaveConfirmation } from '../components/SettingsDialogs'
import { SettingsPage } from '../../shared'
import type { SharedSettingsAdapter } from '../../shared'
import '../styles/settings.css'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; saved: AccountSettingsData }

export function AdminAccountSettings({
  service,
  appearance,
  onAppearanceChange,
  draft,
  onDraftChange,
  onPasswordChanged,
  onAuthenticationFailure,
}: {
  service: AdminSettingsService
  theme: DashboardTheme
  appearance: AppearanceMode
  onAppearanceChange: (appearance: AppearanceMode) => void
  draft: SettingsDraft | null
  onDraftChange: (draft: SettingsDraft | null) => void
  onPasswordChanged?: () => void
  onAuthenticationFailure?: () => void
}) {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [confirmation, setConfirmation] = useState(false)
  useEffect(() => {
    let active = true
    service
      .getSettings()
      .then((saved) => {
        if (active) setState({ status: 'ready', saved })
      })
      .catch((error) => {
        if (error instanceof AuthServiceError && error.kind !== 'service') {
          onAuthenticationFailure?.()
          return
        }
        if (active)
          setState({
            status: 'error',
            message: error instanceof Error ? error.message : 'Account Settings are unavailable.',
          })
      })
    return () => {
      active = false
    }
  }, [service, attempt, onAuthenticationFailure])

  const saved = state.status === 'ready' ? state.saved : null
  const current: AccountSettingsData | null = saved ? { ...(draft ?? saved), appearance } : null
  const dirty = Boolean(
    saved &&
    current &&
    (service.mode === 'demo'
      ? settingsDirty(saved, current)
      : saved.profile.fullName !== current.profile.fullName ||
        saved.profile.phone !== current.profile.phone),
  )
  const changeNotification = (
    key: keyof AccountSettingsData['notifications'],
    enabled: boolean,
  ) => {
    if (!current) return
    onDraftChange({
      profile: { ...current.profile },
      notifications: { ...current.notifications, [key]: enabled },
    })
    setErrors({})
  }
  const adapter: SharedSettingsAdapter | null = current
    ? {
        account: [
          ...(current.profile.username
            ? [
                {
                  key: 'username',
                  label: 'Username',
                  value: current.profile.username,
                  readOnly: true,
                  required: true,
                },
              ]
            : []),
          {
            key: 'fullName',
            label: 'Full name',
            value: current.profile.fullName,
            required: true,
            error: errors.fullName,
          },
          {
            key: 'email',
            label: 'Work email',
            value: current.profile.email,
            type: 'email',
            readOnly: service.mode === 'real',
            required: true,
            error: errors.email,
          },
          {
            key: 'phone',
            label: 'Phone (optional)',
            value: current.profile.phone,
            type: 'tel',
            error: errors.phone,
          },
        ],
        theme: {
          value: appearance,
          options: [...appearanceModes],
          supported: true,
          onChange: (value) => onAppearanceChange(value as AppearanceMode),
        },
        notifications: {
          items: notificationPreferences.map((item) => ({
            key: item.key,
            label: item.label,
            description:
              service.mode === 'real'
                ? `${item.description} Not available in Real Mode; no preference is saved.`
                : item.description,
            enabled: current.notifications[item.key],
            supported: service.mode === 'demo',
          })),
          onChange: (key, enabled) =>
            changeNotification(key as keyof AccountSettingsData['notifications'], enabled),
        },
        extension: confirmation && (
          <SettingsSaveConfirmation onClose={() => setConfirmation(false)} />
        ),
        password: {
          supported: true,
          unavailableMessage: passwordUnavailableMessage,
          signsOut: service.mode === 'real',
          rules: passwordRules,
          strength: passwordStrength,
          validate: (currentPassword, newPassword, confirmPassword) =>
            Object.values(validatePassword({ currentPassword, newPassword, confirmPassword }))[0],
          changePassword: async (currentPassword, newPassword) => {
            try {
              await service.changePassword(currentPassword, newPassword)
              if (service.mode === 'real') onPasswordChanged?.()
            } catch (error) {
              if (error instanceof AuthServiceError && error.kind !== 'service')
                onAuthenticationFailure?.()
              throw error
            }
          },
        },
        onChangeAccount: (values) => {
          onDraftChange({
            profile: {
              ...current.profile,
              fullName: values.fullName ?? current.profile.fullName,
              email:
                service.mode === 'demo'
                  ? (values.email ?? current.profile.email)
                  : current.profile.email,
              phone: values.phone ?? current.profile.phone,
            },
            notifications: { ...current.notifications },
          })
          setErrors({})
        },
        dirtyMessage: dirty
          ? 'Unsaved changes · draft retained while navigating Admin.'
          : 'No unsaved changes.',
        onSaveAccount: async (values) => {
          const next: AccountSettingsData = {
            ...current,
            profile: {
              fullName: values.fullName ?? current.profile.fullName,
              email: values.email ?? current.profile.email,
              phone: values.phone ?? current.profile.phone,
            },
            appearance,
          }
          const invalid = validateSettings(next)
          if (Object.keys(invalid).length) {
            setErrors(invalid)
            throw new Error(Object.values(invalid).join(' '))
          }
          setSaving(true)
          setErrors({})
          try {
            const result = await service.saveSettings(next)
            setState({ status: 'ready', saved: result })
            onDraftChange(null)
            if (service.mode === 'demo') setConfirmation(true)
            else setErrors({})
          } catch (reason) {
            if (reason instanceof AuthServiceError && reason.kind !== 'service') {
              onAuthenticationFailure?.()
              throw reason
            }
            if (reason instanceof SettingsValidationError) setErrors(reason.fields)
            throw reason
          } finally {
            setSaving(false)
          }
        },
        onCancel: () => {
          onDraftChange(null)
          setErrors({})
          if (saved) onAppearanceChange(saved.appearance)
        },
        cancelLabel: 'Discard changes',
        saveDisabled: !dirty || saving,
      }
    : null

  if (state.status === 'loading')
    return (
      <main className="av-admin-content av-settings-content">
        <p className="av-admin-load-state" role="status">
          Loading Account Settings…
        </p>
      </main>
    )
  if (state.status === 'error')
    return (
      <main className="av-admin-content av-settings-content">
        <div className="av-admin-load-state" role="alert">
          <h2>Account Settings unavailable</h2>
          <p>{state.message}</p>
          <button
            type="button"
            onClick={() => {
              setState({ status: 'loading' })
              setAttempt((value) => value + 1)
            }}
          >
            Retry
          </button>
        </div>
      </main>
    )
  if (!adapter || !current) return null
  return (
    <main
      className="av-admin-content av-settings-content av-settings-profile-fields"
      id="admin-dashboard-content"
      tabIndex={-1}
    >
      <SettingsPage
        adapter={adapter}
        title="Account Settings"
        description={
          service.mode === 'demo'
            ? 'Manage your fictional profile and appearance. Changes stay in this Demo session.'
            : 'Manage your profile, security and appearance.'
        }
      />
      {Object.keys(errors).length > 0 && (
        <p className="sp-profile-error" role="alert">
          {Object.values(errors).join(' ')}
        </p>
      )}
    </main>
  )
}
