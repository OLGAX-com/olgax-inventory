import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { PurchasingApiError } from '../services/realPurchasingService'
import type {
  PurchasingPreferences,
  PurchasingPreferencesDraft,
  PurchasingWorkspaceService,
} from '../types/domain'
import { DEFAULT_REPORT_PERIOD_DAYS } from '../utils/reportPeriods'

const defaults: PurchasingPreferencesDraft = {
  defaultScreen: 'P01',
  displayDensity: 'comfortable',
  defaultSearchText: '',
  defaultReportPeriodDays: DEFAULT_REPORT_PERIOD_DAYS,
  notifyOnSupplierResponses: false,
  notifyOnDeliveryUpdates: false,
  notifyOnInvoiceUpdates: false,
  revision: 0,
}
// The form edits a copy, so the saved values stay available until the server accepts the change.
function toEditableDraft(preferences: PurchasingPreferences): PurchasingPreferencesDraft {
  return {
    defaultScreen: preferences.defaultScreen,
    displayDensity: preferences.displayDensity,
    defaultSearchText: preferences.defaultSearchText,
    defaultReportPeriodDays: preferences.defaultReportPeriodDays,
    notifyOnSupplierResponses: preferences.notifyOnSupplierResponses,
    notifyOnDeliveryUpdates: preferences.notifyOnDeliveryUpdates,
    notifyOnInvoiceUpdates: preferences.notifyOnInvoiceUpdates,
    revision: preferences.revision,
  }
}
/** Loads and saves the purchasing preferences of the signed-in user. */
export function usePurchasingPreferences(
  service: PurchasingWorkspaceService,
  onPreferencesChange: (preferences: PurchasingPreferences) => void,
  onDirty: (dirty: boolean) => void,
) {
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading')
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
      setDraft(toEditableDraft(result))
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
    void Promise.resolve().then(load)
  }, [load])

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
      setDraft(toEditableDraft(result))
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
  const restoreDefaults = () => {
    if (!saved) return
    onDirty(true)
    setConfirmed(false)
    setDraft({ ...defaults, revision: saved.revision })
  }

  return {
    loadState,
    saved,
    draft,
    confirmed,
    saving,
    error,
    fieldErrors,
    load,
    save,
    update,
    restoreDefaults,
  }
}
