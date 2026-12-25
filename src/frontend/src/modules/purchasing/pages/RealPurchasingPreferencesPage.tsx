import { useCallback, useEffect, useState } from 'react'
import type { Theme } from '../types/types'
import type { FormEvent } from 'react'
import type {
  PurchasingPreferences,
  PurchasingPreferencesDraft,
  PurchasingWorkspaceService,
} from '../types/domain'
import { ActionBar, Information, Panel } from '../components/WorkspaceUI'
import { ProfilePage, SettingsPage } from '../../shared'
import { PurchasingApiError } from '../services/realPurchasingService'
import type { RealSession } from '../../../services/auth'
import { AuthServiceError } from '../../../services/auth'
import { createAccountSecurityService } from '../../../services/passwordRecoveryService'

type LoadState = 'loading' | 'ready' | 'error'

const screenOptions: { value: PurchasingPreferences['defaultScreen']; label: string }[] = [
  { value: 'P01', label: 'Purchase Order Dashboard' },
  { value: 'P03', label: 'Purchasing Reports' },
  { value: 'P06', label: 'Supplier Comparison' },
  { value: 'P08', label: 'Purchase History' },
]
const reportPeriods: PurchasingPreferences['defaultReportPeriodDays'][] = [30, 90, 180, 365]
const defaults: PurchasingPreferencesDraft = {
  defaultScreen: 'P01',
  displayDensity: 'comfortable',
  defaultSearchText: '',
  defaultReportPeriodDays: 90,
  notifyOnSupplierResponses: false,
  notifyOnDeliveryUpdates: false,
  notifyOnInvoiceUpdates: false,
  revision: 0,
}
const realAccountSecurity = createAccountSecurityService('real')

export function RealPurchasingPreferencesPage({
  onDirty,
  theme,
  onThemeChange,
  profile,
  session,
  service,
  onPreferencesChange,
  onExpired,
  onPasswordChanged,
}: {
  onDirty: (dirty: boolean) => void
  theme: Theme
  onThemeChange: (theme: Theme) => void
  profile?: boolean
  session: RealSession
  service: PurchasingWorkspaceService
  onPreferencesChange: (preferences: PurchasingPreferences) => void
  onExpired: () => void
  onPasswordChanged: () => void
}) {
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [saved, setSaved] = useState<PurchasingPreferences | null>(null)
  const [draft, setDraft] = useState<PurchasingPreferencesDraft>(defaults)
  const [confirmed, setConfirmed] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({})

  const load = useCallback(async () => {
    setLoadState('loading')
    setError('')
    setFieldErrors({})
    try {
      if (!service.getPurchasingPreferences)
        throw new Error('Purchasing preferences API is unavailable.')
      const result = await service.getPurchasingPreferences()
      setSaved(result)
      setDraft({
        defaultScreen: result.defaultScreen,
        displayDensity: result.displayDensity,
        defaultSearchText: result.defaultSearchText,
        defaultReportPeriodDays: result.defaultReportPeriodDays,
        notifyOnSupplierResponses: result.notifyOnSupplierResponses,
        notifyOnDeliveryUpdates: result.notifyOnDeliveryUpdates,
        notifyOnInvoiceUpdates: result.notifyOnInvoiceUpdates,
        revision: result.revision,
      })
      onPreferencesChange(result)
      setLoadState('ready')
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Purchasing preferences could not be loaded.',
      )
      setLoadState('error')
    }
  }, [service, onPreferencesChange])

  useEffect(() => {
    if (!profile) void Promise.resolve().then(load)
  }, [load, profile])

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving || !service.savePurchasingPreferences || !saved) return
    setConfirmed(false)
    setSaving(true)
    setError('')
    setFieldErrors({})
    try {
      const result = await service.savePurchasingPreferences({ ...draft, revision: saved.revision })
      setSaved(result)
      setDraft({
        defaultScreen: result.defaultScreen,
        displayDensity: result.displayDensity,
        defaultSearchText: result.defaultSearchText,
        defaultReportPeriodDays: result.defaultReportPeriodDays,
        notifyOnSupplierResponses: result.notifyOnSupplierResponses,
        notifyOnDeliveryUpdates: result.notifyOnDeliveryUpdates,
        notifyOnInvoiceUpdates: result.notifyOnInvoiceUpdates,
        revision: result.revision,
      })
      onPreferencesChange(result)
      onDirty(false)
      setConfirmed(true)
    } catch (reason) {
      if (reason instanceof PurchasingApiError && Object.keys(reason.errors).length)
        setFieldErrors(reason.errors)
      else
        setError(
          reason instanceof Error ? reason.message : 'Purchasing preferences could not be saved.',
        )
    } finally {
      setSaving(false)
    }
  }

  const update = <K extends keyof PurchasingPreferencesDraft>(
    key: K,
    value: PurchasingPreferencesDraft[K],
  ) => {
    onDirty(true)
    setConfirmed(false)
    setDraft((current) => ({ ...current, [key]: value }))
  }
  const checkbox = (
    key: 'notifyOnSupplierResponses' | 'notifyOnDeliveryUpdates' | 'notifyOnInvoiceUpdates',
    label: string,
  ) => (
    <label className="p-pref-check">
      <input
        type="checkbox"
        checked={draft[key]}
        onChange={(event) => update(key, event.target.checked)}
      />
      {label}
    </label>
  )

  if (profile)
    return (
      <ProfilePage
        description="Your signed-in Purchasing account. Contact Administration to update your details."
        adapter={{
          state: 'ready',
          account: {
            name: session.user.username,
            username: session.user.username,
            role: 'Purchasing Manager',
          },
          sections: [
            {
              id: 'account',
              title: 'Account details',
              fields: [
                {
                  key: 'username',
                  label: 'Username',
                  value: session.user.username,
                  readOnly: true,
                },
                { key: 'role', label: 'Role', value: 'Purchasing Manager', readOnly: true },
              ],
            },
          ],
        }}
      />
    )

  const preferences = (
    <>
      {loadState === 'loading' && (
        <Panel title="Purchasing preferences">
          <p role="status">Loading preferences from your authenticated account…</p>
        </Panel>
      )}
      {loadState === 'error' && (
        <Panel title="Purchasing preferences unavailable">
          <p role="alert">{error}</p>
          <button type="button" onClick={() => void load()}>
            Retry
          </button>
        </Panel>
      )}
      {loadState === 'ready' && saved && (
        <form className="p-pref-form" onSubmit={(event) => void save(event)}>
          {confirmed && <p role="status">Purchasing preferences saved.</p>}
          {error && <p role="alert">{error}</p>}
          <fieldset className="p-preference-fields" disabled={saving}>
            <Panel
              title="Purchasing workspace"
              subtitle="Choose how your purchasing workspace opens and displays records."
            >
              <div className="p-quotation-fields">
                <label className="p-form-label" htmlFor="purchasing-default-screen">
                  Preferred Purchasing screen
                  <select
                    id="purchasing-default-screen"
                    value={draft.defaultScreen}
                    onChange={(event) =>
                      update(
                        'defaultScreen',
                        event.target.value as PurchasingPreferences['defaultScreen'],
                      )
                    }
                  >
                    {screenOptions.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="p-form-label" htmlFor="purchasing-display-density">
                  Display density
                  <select
                    id="purchasing-display-density"
                    value={draft.displayDensity}
                    onChange={(event) =>
                      update(
                        'displayDensity',
                        event.target.value as PurchasingPreferences['displayDensity'],
                      )
                    }
                  >
                    <option value="comfortable">Comfortable</option>
                    <option value="compact">Compact</option>
                  </select>
                </label>
                <label className="p-form-label" htmlFor="purchasing-report-period">
                  Preferred report period
                  <select
                    id="purchasing-report-period"
                    value={draft.defaultReportPeriodDays}
                    onChange={(event) =>
                      update(
                        'defaultReportPeriodDays',
                        Number(
                          event.target.value,
                        ) as PurchasingPreferences['defaultReportPeriodDays'],
                      )
                    }
                  >
                    {reportPeriods.map((days) => (
                      <option key={days} value={days}>
                        {days} days
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="p-form-label" htmlFor="purchasing-default-search">
                Default Purchasing search text
                <input
                  id="purchasing-default-search"
                  maxLength={128}
                  value={draft.defaultSearchText}
                  onChange={(event) => update('defaultSearchText', event.target.value)}
                  aria-invalid={Boolean(fieldErrors.defaultSearchText)}
                  aria-describedby={
                    fieldErrors.defaultSearchText ? 'purchasing-default-search-error' : undefined
                  }
                />
                {fieldErrors.defaultSearchText && (
                  <span id="purchasing-default-search-error" className="p-field-error">
                    {fieldErrors.defaultSearchText.join(' ')}
                  </span>
                )}
              </label>
              <p className="p-pref-note">
                Saved choices are preferences only; they do not change orders, report definitions,
                stock, or approval rules.
              </p>
            </Panel>
            <Panel
              title="Notification preferences"
              subtitle="Choose which Purchasing events you would want notifications for."
            >
              <div className="p-pref-checks">
                {checkbox('notifyOnSupplierResponses', 'Supplier response updates')}
                {checkbox('notifyOnDeliveryUpdates', 'Delivery updates')}
                {checkbox('notifyOnInvoiceUpdates', 'Invoice updates')}
              </div>
              <Information title="Email notifications">
                <p>
                  Save your preferences to receive selected updates at your verified email address
                  when email delivery is enabled.
                </p>
              </Information>
            </Panel>
          </fieldset>
          <ActionBar
            title="Your Purchasing preferences"
            note={`Saved for your authenticated account${saved.updatedAtUtc ? ` · updated ${new Date(saved.updatedAtUtc).toLocaleString()}` : ' · defaults not yet saved'} · revision ${saved.revision}`}
          >
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                onDirty(true)
                setConfirmed(false)
                setDraft({ ...defaults, revision: saved.revision })
              }}
            >
              Restore defaults
            </button>
            <button type="submit" className="p01-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save preferences'}
            </button>
          </ActionBar>
        </form>
      )}
    </>
  )
  return (
    <SettingsPage
      adapter={{
        theme: {
          value: theme,
          options: ['light', 'dark'],
          supported: true,
          onChange: (value) => onThemeChange(value as Theme),
        },
        account: [
          { key: 'username', label: 'Username', value: session.user.username, readOnly: true },
          { key: 'role', label: 'Role', value: 'Purchasing Manager', readOnly: true },
        ],
        accountTitle: 'Your profile',
        accountDescription: 'Signed-in account. Identity changes are managed by Administration.',
        password: {
          supported: true,
          signsOut: true,
          changePassword: async (currentPassword, newPassword) => {
            try {
              await realAccountSecurity.changePassword(session, currentPassword, newPassword)
            } catch (reason) {
              if (reason instanceof AuthServiceError && reason.kind === 'authentication')
                onExpired()
              throw reason
            }
            onPasswordChanged()
          },
        },
        extension: preferences,
      }}
      title="Purchasing settings"
      description="Manage preferences for your authenticated Purchasing account."
    />
  )
}
