import { useCallback, useState } from 'react'
import { AuthServiceError } from '../../../services/auth'
import { passwordRules, passwordStrength } from '../../../shared/auth/passwordPolicy'
import { SettingsPage, type SharedSettingsAdapter } from '../../shared'
import { LoadingMessage, LoadProblem } from '../components/AdminPageParts'
import { SettingsSaveConfirmation } from '../components/SettingsDialogs'
import { useAdminData } from '../hooks/useAdminData'
import {
  appearanceModes,
  notificationPreferences,
  type AccountSettingsData,
  type AdminSettingsService,
  type AppearanceMode,
  type NotificationKey,
  type SettingsDraft,
  type SettingsProfile,
} from '../types/settingsTypes'
import {
  FieldValidationError,
  hasErrors,
  throwIfInvalid,
  type FieldErrors,
} from '../utils/fieldErrors'
import {
  passwordUnavailableMessage,
  settingsDirty,
  validatePassword,
  validateSettings,
  validateRealProfile,
} from '../utils/settings'
import '../styles/settings.css'

type AccountField = SharedSettingsAdapter['account'][number]

/** Connects the Admin account to the settings page that all roles share. */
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
  appearance: AppearanceMode
  onAppearanceChange: (appearance: AppearanceMode) => void
  draft: SettingsDraft | null
  onDraftChange: (draft: SettingsDraft | null) => void
  onPasswordChanged?: () => void
  onAuthenticationFailure?: () => void
}) {
  /** The API refused the user, so the page cannot continue with this session. */
  const endRejectedSession = useCallback(
    (error: unknown) => {
      if (error instanceof AuthServiceError && error.kind !== 'service') onAuthenticationFailure?.()
    },
    [onAuthenticationFailure],
  )
  const load = useCallback(async () => {
    try {
      return await service.getSettings()
    } catch (error) {
      endRejectedSession(error)
      throw error
    }
  }, [service, endRejectedSession])
  const {
    state,
    data: saved,
    retry,
    setData,
  } = useAdminData(load, 'Account Settings are unavailable.')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [saving, setSaving] = useState(false)
  const [confirmation, setConfirmation] = useState(false)
  const real = service.mode === 'real'

  if (state.status === 'loading')
    return (
      <main className="av-admin-content av-settings-content">
        <LoadingMessage>Loading Account Settings…</LoadingMessage>
      </main>
    )
  if (state.status === 'error' || !saved)
    return (
      <main className="av-admin-content av-settings-content">
        <LoadProblem
          title="Account Settings unavailable"
          message={state.status === 'error' ? state.message : ''}
          onRetry={retry}
        />
      </main>
    )

  const current: AccountSettingsData = { ...(draft ?? saved), appearance }
  const dirty = settingsDirty(saved, current, { savesOnlyProfile: real })
  const changeDraft = (changes: Partial<SettingsDraft>) => {
    onDraftChange({ profile: current.profile, notifications: current.notifications, ...changes })
    setErrors({})
  }

  async function saveAccount(profile: SettingsProfile) {
    const next = { ...current, profile }
    setSaving(true)
    setErrors({})
    try {
      throwIfInvalid(real ? validateRealProfile(next.profile) : validateSettings(next))
      setData(await service.saveSettings(next))
      onDraftChange(null)
      if (!real) setConfirmation(true)
    } catch (error) {
      endRejectedSession(error)
      if (error instanceof FieldValidationError) setErrors(error.fields)
      throw error
    } finally {
      setSaving(false)
    }
  }

  const adapter: SharedSettingsAdapter = {
    account: accountFields(current.profile, errors, real),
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
        description: real
          ? `${item.description} Not available in Real Mode; no preference is saved.`
          : item.description,
        enabled: current.notifications[item.key],
        supported: service.mode === 'demo',
      })),
      onChange: (key, enabled) =>
        changeDraft({
          notifications: { ...current.notifications, [key as NotificationKey]: enabled },
        }),
    },
    extension: confirmation && <SettingsSaveConfirmation onClose={() => setConfirmation(false)} />,
    password: {
      supported: true,
      unavailableMessage: passwordUnavailableMessage,
      signsOut: real,
      rules: passwordRules,
      strength: passwordStrength,
      validate: (currentPassword, newPassword, confirmPassword) =>
        Object.values(validatePassword({ currentPassword, newPassword, confirmPassword }))[0],
      changePassword: async (currentPassword, newPassword) => {
        try {
          await service.changePassword(currentPassword, newPassword)
          if (service.mode === 'real') onPasswordChanged?.()
        } catch (error) {
          endRejectedSession(error)
          throw error
        }
      },
    },
    onChangeAccount: (values) =>
      changeDraft({ profile: changedProfile(current.profile, values, real) }),
    onSaveAccount: (values) => saveAccount(changedProfile(current.profile, values, real)),
    dirtyMessage: dirty
      ? 'Unsaved changes · draft retained while navigating Admin.'
      : 'No unsaved changes.',
    onCancel: () => {
      onDraftChange(null)
      setErrors({})
      onAppearanceChange(saved.appearance)
    },
    cancelLabel: 'Discard changes',
    saveDisabled: !dirty || saving,
  }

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
          real
            ? 'Manage your profile, security and appearance.'
            : 'Manage your fictional profile and appearance. Changes stay in this Demo session.'
        }
      />
      {hasErrors(errors) && (
        <p className="sp-profile-error" role="alert">
          {Object.values(errors).join(' ')}
        </p>
      )}
    </main>
  )
}

function accountFields(
  profile: SettingsProfile,
  errors: FieldErrors,
  real: boolean,
): AccountField[] {
  const fields: AccountField[] = [
    {
      key: 'fullName',
      label: 'Full name',
      value: profile.fullName,
      required: true,
      error: errors.fullName,
    },
    {
      key: 'email',
      label: 'Work email',
      value: profile.email,
      type: 'email',
      // Another Admin changes the work email, because the new address must be verified.
      readOnly: real,
      required: true,
      error: errors.email,
    },
    {
      key: 'phone',
      label: 'Phone (optional)',
      value: profile.phone,
      type: 'tel',
      error: errors.phone,
    },
  ]
  if (!profile.username) return fields
  return [
    {
      key: 'username',
      label: 'Username',
      value: profile.username,
      readOnly: true,
      required: true,
    },
    ...fields,
  ]
}

function changedProfile(
  profile: SettingsProfile,
  values: Record<string, string>,
  real: boolean,
): SettingsProfile {
  return {
    ...profile,
    fullName: values.fullName ?? profile.fullName,
    email: real ? profile.email : (values.email ?? profile.email),
    phone: values.phone ?? profile.phone,
  }
}
