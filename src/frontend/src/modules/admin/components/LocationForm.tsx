import { useId, useState } from 'react'
import type { DashboardTheme } from '../../../layouts/DashboardLayout'
import type { AdminLocation, AdminLocationService, LocationInput } from '../types/locationTypes'
import {
  availableParents,
  emptyLocationInput,
  locationInput,
  LocationValidationError,
  validateLocation,
} from '../utils/locations'
import { AccessErrors, AccessField, AdminDialog } from './AccessUI'
import { AdminIcon } from './AdminIcon'

export function LocationForm({
  record,
  records,
  service,
  theme,
  parentOnly,
  onClose,
  onSaved,
}: {
  record?: AdminLocation
  records: AdminLocation[]
  service: AdminLocationService
  theme: DashboardTheme
  parentOnly?: boolean
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [input, setInput] = useState<LocationInput>(() =>
    record ? locationInput(record) : { ...emptyLocationInput },
  )
  const [errors, setErrors] = useState<Record<string, string>>({}),
    [saving, setSaving] = useState(false)
  const statusId = useId(),
    statusError = `${statusId}-error`
  const change = (field: keyof LocationInput) => (value: string) =>
    setInput((previous) => ({ ...previous, [field]: value }))
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (saving) return
    const invalid = validateLocation(input, records, record?.id)
    setErrors(invalid)
    if (Object.keys(invalid).length) return
    setSaving(true)
    try {
      if (record) await service.updateLocation(record.id, input)
      else await service.createLocation(input)
      await onSaved()
      onClose()
    } catch (error) {
      setErrors(
        error instanceof LocationValidationError
          ? error.fields
          : { form: error instanceof Error ? error.message : 'The demo location was not saved.' },
      )
    } finally {
      setSaving(false)
    }
  }
  return (
    <AdminDialog
      title={parentOnly ? 'Assign Parent Location' : record ? 'Edit Location' : 'Add New Location'}
      subtitle="Set up a branch, warehouse, or storage sub-location."
      onClose={onClose}
      className="av-location-form"
    >
      <form noValidate onSubmit={submit}>
        <AccessErrors errors={errors} />
        <div className="av-location-fields">
          <AccessField
            label="Location Name"
            value={input.name}
            onChange={change('name')}
            required
            maxLength={120}
            error={errors.name}
            autoFocus={!parentOnly}
            readOnly={parentOnly}
            placeholder="Enter location name"
          />
          <AccessField
            label="Location Type"
            value={input.type}
            onChange={change('type')}
            required
            error={errors.type}
            readOnly={parentOnly}
          >
            <option value="">Select Branch, Warehouse or Storage</option>
            <option>Branch</option>
            <option>Warehouse</option>
            <option>Storage</option>
          </AccessField>
          <AccessField
            label={input.type === 'Storage' ? 'Parent Branch' : 'Parent Location (optional)'}
            required={input.type === 'Storage'}
            value={input.parentId}
            onChange={change('parentId')}
            error={errors.parentId}
            autoFocus={parentOnly}
          >
            <option value="">Choose parent if applicable</option>
            {availableParents(records, input, record?.id).map((parent) => (
              <option key={parent.id} value={parent.id}>
                {parent.name}
              </option>
            ))}
          </AccessField>
          <AccessField
            label="Location Address"
            value={input.address}
            onChange={change('address')}
            maxLength={300}
            error={errors.address}
            readOnly={parentOnly}
            placeholder="Enter location address"
          />
        </div>
        <fieldset
          className="av-location-status"
          aria-describedby={errors.status ? statusError : `${statusId}-help`}
          disabled={parentOnly}
        >
          <legend>Status</legend>
          <div>
            {(['Planned', 'Active'] as const).map((status) => (
              <label key={status} className={input.status === status ? 'is-selected' : ''}>
                <input
                  type="radio"
                  name={statusId}
                  value={status}
                  checked={input.status === status}
                  disabled={record?.status === 'Active' && status === 'Planned'}
                  onChange={() => change('status')(status)}
                />
                <AdminIcon
                  name={input.status === status ? 'locationRadioSelected' : 'locationRadioEmpty'}
                  theme={theme}
                />
                {status}
              </label>
            ))}
          </div>
          <p id={`${statusId}-help`}>
            {record?.status === 'Active'
              ? 'Deactivation requires review; Edit cannot make an active location inactive.'
              : 'Planned locations are excluded from the active count.'}
          </p>
          {errors.status && (
            <p className="av-access-field-error" id={statusError}>
              {errors.status}
            </p>
          )}
        </fieldset>
        {service.mode === 'demo' && (
          <p className="av-dashboard-sr-only">
            Fictional demo only. Saved in memory, not to a backend.
          </p>
        )}
        <div className="av-access-dialog-actions">
          <button type="button" className="av-access-cancel" disabled={saving} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="av-access-primary" disabled={saving}>
            {saving
              ? service.mode === 'demo'
                ? 'Saving demo…'
                : 'Saving…'
              : record
                ? 'Save Changes'
                : 'Add Location'}
          </button>
        </div>
      </form>
    </AdminDialog>
  )
}
